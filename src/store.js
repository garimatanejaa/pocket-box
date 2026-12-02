// Persistent save data: coins, high scores, pets, stats, settings. Knows nothing about games.
import fs from "node:fs";
import { SAVE_FILE, PETS } from "./config.js";

// v1 (<= 0.2.x): { coins, high, pets }. v2 adds stats + settings.
export const SCHEMA = 2;

const defaults = () => ({
  v: SCHEMA,
  coins: PETS.startCoins,
  high: {},
  pets: [],
  stats: { games: {}, totals: { playMs: 0, agentPlayMs: 0, gameCoins: 0, agentCoins: 0 } },
  settings: { autoPause: true, bell: true, theme: "nokia", waterMins: 0, eyeMins: 0 },
  care: { day: "", glasses: 0, breaks: 0, streak: 0, streakDay: "" },
});
const dayOf = (t) => new Date(t).toLocaleDateString("en-CA"); // local YYYY-MM-DD
const yesterdayOf = (t) => {
  const d = new Date(t);
  return dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
};
const newGameStats = () => ({ plays: 0, ms: 0, coins: 0 });

// Any older (or partly broken) save -> current schema. Unknown fields are kept.
export function migrate(s) {
  const d = defaults();
  if (!s || typeof s !== "object") return d;
  return {
    ...d,
    ...s,
    v: SCHEMA,
    high: { ...(s.high || {}) },
    pets: Array.isArray(s.pets) ? s.pets : [],
    stats: { games: { ...(s.stats?.games || {}) }, totals: { ...d.stats.totals, ...(s.stats?.totals || {}) } },
    settings: { ...d.settings, ...(s.settings || {}) },
    care: { ...d.care, ...(s.care || {}) },
  };
}

export function createStore(file = SAVE_FILE) {
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {}
  const state = migrate(raw);
  const { totals } = state.stats;

  return {
    state,
    save() {
      try {
        fs.writeFileSync(file, JSON.stringify(state));
      } catch {}
    },
    high: (id) => state.high[id] || 0,
    gameStats: (id) => ({ ...newGameStats(), ...state.stats.games[id] }),
    // Pay out a finished (or abandoned) game and record its stats.
    bank(id, score, coins, { ms = 0, agentMs = 0 } = {}) {
      const paid = Math.max(0, coins);
      state.coins += paid;
      if (score > (state.high[id] || 0)) state.high[id] = score;
      const g = (state.stats.games[id] = this.gameStats(id));
      g.plays++;
      g.ms += ms;
      g.coins += paid;
      totals.playMs += ms;
      totals.agentPlayMs += agentMs;
      totals.gameCoins += paid;
      this.save();
    },
    // Coins earned while an agent worked.
    earnAgent(coins) {
      state.coins += coins;
      totals.agentCoins += coins;
      this.save();
    },
    // A finished water / eye-break reminder: pays coins, counts toward today and the streak.
    care(kind, coins, now = Date.now()) {
      const c = state.care;
      const today = dayOf(now);
      if (c.day !== today) Object.assign(c, { day: today, glasses: 0, breaks: 0 });
      if (kind === "water") {
        c.glasses++;
        if (c.streakDay !== today) (c.streak = c.streakDay === yesterdayOf(now) ? c.streak + 1 : 1), (c.streakDay = today);
      } else c.breaks++;
      state.coins += coins;
      this.save();
    },
    careToday(now = Date.now()) {
      const c = state.care;
      const today = dayOf(now);
      const live = c.streakDay === today || c.streakDay === yesterdayOf(now);
      return { glasses: c.day === today ? c.glasses : 0, breaks: c.day === today ? c.breaks : 0, streak: live ? c.streak : 0 };
    },
    toggle(setting) {
      state.settings[setting] = !state.settings[setting];
      this.save();
    },
    set(setting, value) {
      state.settings[setting] = value;
      this.save();
    },
  };
}
