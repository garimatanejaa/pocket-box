// Persistent save data: coins, high scores, pets. Knows nothing about games.
import fs from "node:fs";
import { SAVE_FILE, PETS } from "./config.js";

const defaults = () => ({ coins: PETS.startCoins, high: {}, pets: [] });

export function createStore(file = SAVE_FILE) {
  let state = defaults();
  try {
    const s = JSON.parse(fs.readFileSync(file, "utf8"));
    state = { ...state, ...s, high: { ...(s.high || {}) }, pets: Array.isArray(s.pets) ? s.pets : [] };
  } catch {}

  return {
    state,
    save() {
      try {
        fs.writeFileSync(file, JSON.stringify(state));
      } catch {}
    },
    high: (id) => state.high[id] || 0,
    // Pay out a finished (or abandoned) game.
    bank(id, score, coins) {
      state.coins += Math.max(0, coins);
      if (score > (state.high[id] || 0)) state.high[id] = score;
      this.save();
    },
  };
}
