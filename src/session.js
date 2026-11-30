// Wraps one game instance as a scene: pause, game-over banner, restart, payout.
// Games stay tiny because none of that lives in them.
//
// Game definition (see src/games/*):
//   { id, name, hint, pauseKeys?, create() }
// Game instance returned by create():
//   score, over          required state
//   ms                   tick interval in ms
//   coins?               payout; defaults to score
//   title?               game-over banner text
//   tick?()              advance time (omit for turn-based games)
//   key(k), render(g), status()
import { IW } from "./config.js";
import { grid, center } from "./screen.js";
import { isBack } from "./keys.js";

const DEFAULT_PAUSE_KEYS = ["p", " "];

export function createSession(def, { store, onExit, onRestart }) {
  const game = def.create();
  const pauseKeys = def.pauseKeys ?? DEFAULT_PAUSE_KEYS;
  let paused = false;
  let banked = false;

  const payout = () => game.coins ?? game.score;
  const bankOnce = () => {
    if (banked) return;
    banked = true;
    store.bank(def.id, game.score, payout());
  };
  // Pay as soon as the game ends, whether it ended on a tick or a key.
  const settle = () => game.over && bankOnce();

  return {
    get ms() {
      return game.ms ?? 100;
    },
    tick() {
      if (!game.over && !paused) game.tick?.();
      settle();
    },
    key(k) {
      if (isBack(k)) {
        bankOnce();
        return onExit();
      }
      if (game.over) return k === "r" && onRestart();
      if (pauseKeys.includes(k)) paused = !paused;
      else if (!paused) game.key(k);
      settle();
    },
    render() {
      const g = grid();
      game.render(g);
      if (paused) center(g, " PAUSED ", 4);
      if (game.over) {
        center(g, ` ${game.title || "GAME OVER"} `, 3);
        center(g, ` +${payout()} coins `, 5);
      }
      return g;
    },
    footer() {
      const hi = `HI ${store.high(def.id)}`;
      const left = game.over ? "r again   q back" : game.status();
      return [left.slice(0, IW - hi.length - 1).padEnd(IW - hi.length) + hi, def.hint];
    },
  };
}
