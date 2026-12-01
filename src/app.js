// Composition root: wires store, engine, scenes and the terminal together.
import { createStore } from "./store.js";
import { newPet, decay } from "./pets.js";
import { createAgentWatcher, alertActions } from "./agent.js";
import { newAccrual, accrue, agentToast } from "./rewards.js";
import { createEngine } from "./engine.js";
import { createSession } from "./session.js";
import { createHub } from "./scenes/hub.js";
import { createMenu } from "./scenes/menu.js";
import { createStats } from "./scenes/stats.js";
import { parseKeys, CTRL_C } from "./keys.js";
import { GAMES } from "./games/index.js";
import { runningPid, claim, release } from "./instance.js";

const BELL = "\x07";

export function startApp({ stdin = process.stdin, stdout = process.stdout } = {}) {
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("pocket-box needs an interactive terminal.");
    process.exit(1);
  }
  const other = runningPid();
  if (other) {
    console.error(`pocket-box is already running (pid ${other}). Quit that one first.`);
    process.exit(1);
  }
  claim();

  const store = createStore();
  if (!store.state.pets.length) store.state.pets.push(newPet([]));
  decay(store.state.pets);
  store.save();

  const agent = createAgentWatcher();
  const engine = createEngine({ write: (s) => stdout.write(s), statusLines: () => agent.lines(), theme: () => store.state.settings.theme });

  // Agent coins pile up here until the pet screen shows them.
  let accrual = newAccrual(Date.now());
  let unseen = { coins: 0, agent: "" };
  const takeToast = () => {
    if (!unseen.coins) return "";
    const msg = agentToast(unseen.coins, unseen.agent);
    unseen = { coins: 0, agent: "" };
    return msg;
  };

  const quit = () => {
    engine.stop();
    store.save();
    release();
    stdout.write("\x1b[?25h\x1b[?1049l");
    stdin.setRawMode(false);
    process.exit(0);
  };
  const toHub = () => engine.go(createHub({ store, games: GAMES, play, openMenu, openStats, quit, takeToast }));
  const openMenu = () => engine.go(createMenu({ store, games: GAMES, play, back: toHub, openStats: () => openStats(openMenu) }));
  const openStats = (back = toHub) => engine.go(createStats({ store, games: GAMES, back }));
  function play(def) {
    engine.go(createSession(def, { store, onExit: toHub, onRestart: () => play(def), agentBusy: () => agent.working() !== null }));
  }

  stdout.write("\x1b[?1049h\x1b[?25l\x1b[2J");
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  stdin.on("data", (chunk) => {
    for (const k of parseKeys(chunk)) {
      if (k === CTRL_C) return quit();
      engine.key(k);
    }
  });
  process.on("SIGTERM", quit);
  process.on("SIGHUP", () => (store.save(), release(), process.exit(0))); // pane closed: keep the coins

  setInterval(() => {
    const act = alertActions(agent.poll(), store.state.settings);
    if (act.bell) stdout.write(BELL);
    if (act.pause) engine.pause(); // never auto-unpause: the player does that

    const who = agent.working();
    const r = accrue(accrual, who !== null, Date.now());
    accrual = r.acc;
    if (r.coins) {
      store.earnAgent(r.coins);
      unseen = { coins: unseen.coins + r.coins, agent: who };
    }
    engine.draw();
  }, 1000);

  toHub();
}
