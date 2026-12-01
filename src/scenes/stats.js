// Stats per game and in total, plus settings (auto-pause, bell, theme).
import { grid, put, nextTheme } from "../screen.js";
import { dirOf, isBack } from "../keys.js";
import { clamp, fmtDur } from "../util.js";
import { IW } from "../config.js";

const LIST_Y = 4; // first game row
const LIST_ROWS = 4;
const SETTINGS = { a: "autoPause", b: "bell" };
const onOff = (v) => (v ? "on" : "off");
const row = (cells) => cells[0].slice(0, 9).padEnd(9) + cells.slice(1).map((c, i) => String(c).padStart(i ? 6 : 5)).join("");

export function createStats({ store, games, back }) {
  const { state } = store;
  let top = 0;
  return {
    ms: 1000,
    tick() {},
    key(k) {
      if (isBack(k)) return back();
      if (SETTINGS[k]) return store.toggle(SETTINGS[k]);
      if (k === "c") return store.set("theme", nextTheme(state.settings.theme));
      const v = dirOf(k);
      if (v && v[1]) top = clamp(top + v[1], 0, Math.max(0, games.length - LIST_ROWS));
    },
    render() {
      const g = grid();
      const t = state.stats.totals;
      put(g, "STATS", 0, 0);
      put(g, `coins ${state.coins}`.padStart(IW - 6), 6, 0);
      put(g, `played ${fmtDur(t.playMs)}, ${fmtDur(t.agentPlayMs)} w/ agent`, 0, 1);
      put(g, `earned ${t.gameCoins} games + ${t.agentCoins} agent`, 0, 2);
      put(g, row(["game", "plays", "time", "best", "coins"]), 0, 3);
      games.slice(top, top + LIST_ROWS).forEach((def, i) => {
        const s = store.gameStats(def.id);
        put(g, row([def.name, s.plays, fmtDur(s.ms), store.high(def.id), s.coins]), 0, LIST_Y + i);
      });
      const { autoPause, bell, theme } = state.settings;
      put(g, `a auto-pause ${onOff(autoPause)}  b bell ${onOff(bell)}`, 0, LIST_Y + LIST_ROWS);
      put(g, `c theme ${theme}`, 0, LIST_Y + LIST_ROWS + 1);
      return g;
    },
    footer: () => ["up/down scroll  a b c settings", "q back"],
  };
}
