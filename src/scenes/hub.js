// Home screen: your pets. Number keys jump straight into a game.
import { grid, put, center } from "../screen.js";
import { dirOf, digitOf } from "../keys.js";
import { clamp } from "../util.js";
import { PETS } from "../config.js";
import { decay, feed, adopt, sprite } from "../pets.js";

const SLOT_W = 11;
const MSG_TICKS = 6;
const SAVE_EVERY = 20;

// takeToast(): a pending message from outside (agent coins), or "".
export function createHub({ store, games, play, openMenu, openStats, quit, takeToast = () => "" }) {
  const { state } = store;
  let sel = 0;
  let tick = 0;
  let msg = "";
  let msgT = 0;
  const say = (m) => ((msg = m), (msgT = MSG_TICKS), store.save());

  const actions = {
    q: quit,
    g: openMenu,
    t: () => openStats(),
    f: () => say(feed(state, sel)),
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
      put(g, "~ POCKET BOX ~", 0, 0);
      const coins = `coins ${state.coins}`;
      put(g, coins, g[0].length - coins.length, 0);
      for (let i = 0; i < PETS.max; i++) {
        const x0 = i * SLOT_W;
        const p = state.pets[i];
        if (!p) {
          center(g, "(empty)", 3, x0, SLOT_W);
          continue;
        }
        sprite(p, tick % 6 === 0).forEach((ln, r) => center(g, ln, 2 + r, x0, SLOT_W));
        center(g, p.name, 6, x0, SLOT_W);
        const n = Math.round((p.full / 100) * 8);
        center(g, `[${"#".repeat(n)}${"-".repeat(8 - n)}]`, 7, x0, SLOT_W);
        if (i === sel) center(g, "▲", 8, x0, SLOT_W);
      }
      if (msg) center(g, msg, 9);
      return g;
    },
    footer: () => [`1-${games.length} play g games t stats q quit`, `f feed(${PETS.feedCost}c)  n adopt(${PETS.adoptCost}c)  </> pet`],
  };
}
