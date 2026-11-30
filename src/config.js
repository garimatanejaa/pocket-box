// Single source of truth for sizes, file locations and economy numbers.
import os from "node:os";
import path from "node:path";

export const IW = 32; // LCD inner width (chars)
export const IH = 10; // LCD inner height (rows)

export const SAVE_FILE = path.join(os.homedir(), ".pocket-box.json");
export const AGENT_FILE = path.join(os.homedir(), ".pocket-box-agent.json");

// Coins paid out by games with a win/draw/loss outcome.
export const REWARD = { win: 10, draw: 3, loss: 1 };

export const PETS = {
  types: ["cat", "blob", "bird", "frog"],
  names: ["Mochi", "Pixel", "Bean", "Nugget", "Pip", "Waffle", "Tofu", "Bit"],
  decayMinutes: 6, // minutes per -1 fullness
  max: 3,
  feedCost: 1,
  feedAmount: 25,
  adoptCost: 15,
  startCoins: 3,
};
