// Game picker built from the registry, with high scores.
import { grid, put } from "../screen.js";
import { dirOf, digitOf, isBack, isConfirm } from "../keys.js";
import { clamp } from "../util.js";
import { IW } from "../config.js";

export function createMenu({ store, games, play, back, openStats }) {
  let sel = 0;
  return {
    ms: 1000,
    tick() {},
    key(k) {
      if (isBack(k)) return back();
      if (k === "t") return openStats();
      const i = digitOf(k);
      if (games[i]) return play(games[i]);
      if (isConfirm(k)) return play(games[sel]);
      const v = dirOf(k);
      if (v && v[1]) sel = clamp(sel + v[1], 0, games.length - 1);
    },
    render() {
      const g = grid();
      put(g, "GAMES", 0, 0);
      put(g, `coins ${store.state.coins}`.padStart(IW - 6), 6, 0);
      games.forEach((def, i) => {
        const hi = `HI ${store.high(def.id)}`;
        const label = `${i === sel ? ">" : " "}${i + 1} ${def.name}`;
        put(g, label.padEnd(IW - hi.length) + hi, 0, i + 1);
      });
      return g;
    },
    footer: () => ["up/down pick  enter play", "1-9 play  t stats  q back"],
  };
}
