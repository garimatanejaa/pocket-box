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
import { REMINDERS, EYE_BREAK_S, due, snoozed, careLines, agentLines } from "./alerts.js";
import { runningPid, claim, release } from "./instance.js";

const BELL = "\x07";
const title = (t) => `\x1b]0;${t}\x07`;
const notify = (t) => `\x1b]9;${t}\x07`; // desktop notification in terminals that support it (iTerm2, kitty, WezTerm...)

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
  // Attention alerts: the agent needs you (wins), else a care reminder (water, eye break).
  const lastDone = { water: Date.now(), eyes: Date.now() };
  let reminder = null; // { kind, since }
  let ackedNeeds = false;
  let careMsg = "";
  const carePet = () => [...store.state.pets].sort((a, b) => a.full - b.full)[0];
  const eyeLeft = () => Math.max(0, EYE_BREAK_S - Math.floor((Date.now() - reminder.since) / 1000));
  const overlay = () => {
    const who = agent.needs();
    if (!who) ackedNeeds = false;
    else if (!ackedNeeds && store.state.settings.autoPause)
      return { title: `${who} needs you!`, flash: true, lines: () => agentLines(who), key: () => (ackedNeeds = true) };
    if (!reminder) return null;
    const { kind } = reminder;
    const R = REMINDERS[kind];
    return {
      title: kind === "water" ? "Drink water!" : "Rest your eyes!",
      flash: false,
      lines: (n) => careLines(kind, carePet(), n, { left: kind === "eyes" ? eyeLeft() : 0 }),
      key(k) {
        const now = Date.now();
        if (k === "s") lastDone[kind] = snoozed(now, store.state.settings[R.setting]);
        else if (k === "d" && (kind === "water" || eyeLeft() === 0)) {
          store.care(kind, R.coins, now);
          const p = carePet();
          if (p && R.full) p.full = Math.min(100, p.full + R.full);
          lastDone[kind] = now;
          careMsg = kind === "water" ? `+${R.coins} coins, good sip!` : `+${R.coins} coin, eyes happy`;
        } else return;
        reminder = null;
      },
    };
  };
  const engine = createEngine({ write: (s) => stdout.write(s), statusLines: () => agent.lines(), theme: () => store.state.settings.theme, overlay });

  // Agent coins pile up here until the pet screen shows them.
  let accrual = newAccrual(Date.now());
  let unseen = { coins: 0, agent: "" };
  const takeToast = () => {
    if (careMsg) return ((m) => ((careMsg = ""), m))(careMsg);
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
  const toHub = () => engine.go(createHub({ store, games: GAMES, play, openMenu, openStats, quit, takeToast, reaction: () => agent.mood() }));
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
      // demo: POCKET_BOX_DEMO=1 box, then W = water alert, E = eye-break alert
      if (process.env.POCKET_BOX_DEMO && (k === "W" || k === "E") && !reminder) {
        reminder = { kind: k === "W" ? "water" : "eyes", since: Date.now() };
        engine.pause();
        continue;
      }
      engine.key(k);
    }
  });
  process.on("SIGTERM", quit);
  process.on("SIGHUP", () => (store.save(), release(), process.exit(0))); // pane closed: keep the coins

  let ticks = 0;
  let lastOverlay = null;
  setInterval(() => overlay() && engine.draw(), 400); // blink faster than the 1s poll
  setInterval(() => {
    const act = alertActions(agent.poll(), store.state.settings);
    if (act.bell) stdout.write(BELL);
    if (act.pause) engine.pause(); // never auto-unpause: the player does that

    const { bell } = store.state.settings;
    const now = Date.now();
    for (const [kind, R] of Object.entries(REMINDERS)) {
      const mins = store.state.settings[R.setting];
      if (mins === 0) lastDone[kind] = now; // turning it on starts a fresh countdown
      else if (!reminder && due(lastDone[kind], now, mins)) {
        reminder = { kind, since: now };
        engine.pause();
        if (bell) stdout.write(BELL);
      }
    }
    const o = overlay();
    ticks++;
    if (o && bell && ticks % 5 === 0) stdout.write(BELL); // keep nagging until dismissed
    stdout.write(title(o ? o.title : "pocket-box"));
    if (o && o.title !== lastOverlay) stdout.write(notify(o.title));
    lastOverlay = o && o.title;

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
