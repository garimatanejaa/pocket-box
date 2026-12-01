// Wraps one game instance as a scene: pause, game-over banner, restart, payout, play time.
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
const MAX_STEP_MS = 2000; // a longer gap (process stopped, laptop asleep) isn't play time

// clock: injected time source. agentBusy(): is an agent working right now?
export function createSession(def, { store, onExit, onRestart, clock = Date.now, agentBusy = () => false }) {
  const game = def.create();
  const pauseKeys = def.pauseKeys ?? DEFAULT_PAUSE_KEYS;
  let paused = false;
  let banked = false;
  let last = clock();
  let ms = 0;
  let agentMs = 0;

  // Count time since the last call, but only time spent actually playing.
  const track = () => {
    const now = clock();
    const dt = Math.min(Math.max(0, now - last), MAX_STEP_MS);
    last = now;
    if (paused || game.over || banked) return;
    ms += dt;
    if (agentBusy()) agentMs += dt;
  };

  const payout = () => game.coins ?? game.score;
  const bankOnce = () => {
    if (banked) return;
    track();
    banked = true;
    store.bank(def.id, game.score, payout(), { ms, agentMs });
  };
  // Pay as soon as the game ends, whether it ended on a tick or a key.
  const settle = () => game.over && bankOnce();

  return {
    get ms() {
      return game.ms ?? 100;
    },
    get paused() {
      return paused;
    },
    tick() {
      track();
      if (!game.over && !paused) game.tick?.();
      settle();
    },
    key(k) {
      track();
      if (isBack(k)) {
        bankOnce();
        return onExit();
      }
      if (game.over) return k === "r" && onRestart();
      if (pauseKeys.includes(k)) paused = !paused;
      else if (!paused) game.key(k);
      settle();
    },
    // Pause from outside (agent needs you). Games without pause keys are turn-based: nothing to pause.
    pause() {
      if (!pauseKeys.length || game.over) return false;
      track();
      paused = true;
      return true;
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
