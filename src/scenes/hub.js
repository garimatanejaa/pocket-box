// Home screen: your pets. Number keys jump straight into a game.
import { grid, put, center } from "../screen.js";
import { dirOf, digitOf } from "../keys.js";
import { clamp } from "../util.js";
import { PETS, IW } from "../config.js";
import { decay, feed, adopt, spriteRows } from "../pets.js";

const MSG_TICKS = 6;
const SAVE_EVERY = 20;
const EAT_TICKS = 3;
const LABELS = "f FEED  g PLAY  t STATS  n ADOPT"; // the keys; exactly one LCD row wide

// takeToast(): a pending message from outside (agent coins), or "".
export function createHub({ store, games, play, openMenu, openStats, quit, takeToast = () => "", reaction = () => null }) {
  const { state } = store;
  let sel = 0;
  let tick = 0;
  let msg = "";
  let msgT = 0;
  let eatT = 0; // ticks left of the eating animation
  const say = (m) => ((msg = m), (msgT = MSG_TICKS), store.save());

  const actions = {
    q: quit,
    g: openMenu,
    t: () => openStats(),
    f: () => {
      const before = state.pets[sel].full;
      say(feed(state, sel));
      if (state.pets[sel].full > before) eatT = EAT_TICKS;
    },
    n: () => {
      const before = state.pets.length;
      say(adopt(state));
      if (state.pets.length > before) sel = state.pets.length - 1;
    },
  };

  return {
    ms: 500,
    tick() {
      tick++;
      if (eatT > 0) eatT--;
      decay(state.pets);
      if (msgT > 0 && --msgT === 0) msg = "";
      const toast = takeToast();
      if (toast) say(toast);
      if (tick % SAVE_EVERY === 0) store.save();
    },
    key(k) {
      const i = digitOf(k);
      if (games[i]) return play(games[i]);
      if (actions[k]) return actions[k]();
      const v = dirOf(k);
      if (v && v[0]) sel = clamp(sel + v[0], 0, state.pets.length - 1);
    },
    render() {
      const g = grid();
      put(g, LABELS, 0, 0); // button row, like a real LCD pet
      const p = state.pets[sel];
      if (p) {
        const re = reaction(); // agent done: pet cheers; needs you: pet panics
        const st = eatT > 0 ? "eat" : re === "done" ? (tick % 2 ? "happy" : "idle") : re === "needs" ? (tick % 2 ? "sad" : "idle") : undefined;
        spriteRows(p, tick, st).forEach((ln, r) => center(g, ln, 2 + r));
        if (re === "needs") put(g, tick % 2 ? "!" : " ", 25, 3);
        if (sel > 0) put(g, "<", 0, 5);
        if (sel < state.pets.length - 1) put(g, ">", IW - 1, 5);
        const n = Math.round((p.full / 100) * 6);
        put(g, `${p.name} ${"█".repeat(n)}${"░".repeat(6 - n)}`, 0, 8);
        const coins = `${state.coins}c`;
        put(g, coins, IW - coins.length, 8);
      }
      if (msg) center(g, msg, 9);
      else if (state.pets.length > 1) center(g, state.pets.map((_, i) => (i === sel ? "(o)" : " o ")).join(""), 9);
      return g;
    },
    footer: () => [`1-${games.length} play g games t stats q quit`, `f feed(${PETS.feedCost}c)  n adopt(${PETS.adoptCost}c)  </> pet`],
  };
}
