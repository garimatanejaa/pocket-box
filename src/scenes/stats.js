// Stats per game and in total, plus settings (auto-pause, bell, theme).
import { grid, put, nextTheme } from "../screen.js";
import { dirOf, isBack } from "../keys.js";
import { clamp, fmtDur } from "../util.js";
import { IW } from "../config.js";
import { nextChoice, label } from "../alerts.js";

const LIST_Y = 4; // first game row
const LIST_ROWS = 3;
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
      if (k === "w") return store.set("waterMins", nextChoice("water", state.settings.waterMins));
      if (k === "e") return store.set("eyeMins", nextChoice("eyes", state.settings.eyeMins));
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
      const { autoPause, bell, theme, waterMins, eyeMins } = state.settings;
      const care = store.careToday();
      put(g, `water ${care.glasses} today  streak ${care.streak}d  eyes ${care.breaks}`, 0, LIST_Y + LIST_ROWS);
      put(g, `a auto-pause ${onOff(autoPause)}  b bell ${onOff(bell)}`, 0, LIST_Y + LIST_ROWS + 1);
      put(g, `c ${theme} w water ${label(waterMins)} e eye ${label(eyeMins)}`, 0, LIST_Y + LIST_ROWS + 2);
      return g;
    },
    footer: () => ["up/down scroll  a b c w e set", "q back"],
  };
}
