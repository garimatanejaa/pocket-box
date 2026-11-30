// Composition root: wires store, engine, scenes and the terminal together.
import { createStore } from "./store.js";
import { newPet, decay } from "./pets.js";
import { createAgentWatcher } from "./agent.js";
import { createEngine } from "./engine.js";
import { createSession } from "./session.js";
import { createHub } from "./scenes/hub.js";
import { createMenu } from "./scenes/menu.js";
import { parseKeys, CTRL_C } from "./keys.js";
import { GAMES } from "./games/index.js";

export function startApp({ stdin = process.stdin, stdout = process.stdout } = {}) {
  if (!stdin.isTTY || !stdout.isTTY) {
    console.error("pocket-box needs an interactive terminal.");
    process.exit(1);
  }

  const store = createStore();
  if (!store.state.pets.length) store.state.pets.push(newPet([]));
  decay(store.state.pets);
  store.save();

  const agent = createAgentWatcher();
  const engine = createEngine({ write: (s) => stdout.write(s), statusLine: () => agent.line() });

  const quit = () => {
    engine.stop();
    store.save();
    stdout.write("\x1b[?25h\x1b[?1049l");
    stdin.setRawMode(false);
    process.exit(0);
  };
  const toHub = () => engine.go(createHub({ store, games: GAMES, play, openMenu, quit }));
  const openMenu = () => engine.go(createMenu({ store, games: GAMES, play, back: toHub }));
  function play(def) {
    engine.go(createSession(def, { store, onExit: toHub, onRestart: () => play(def) }));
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

  setInterval(() => {
    if (agent.poll()) stdout.write("\x07"); // bell when the agent finishes
    engine.draw();
  }, 1000);

  toHub();
}
