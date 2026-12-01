// Single source of truth for sizes, file locations and economy numbers.
import os from "node:os";
import path from "node:path";

export const IW = 32; // LCD inner width (chars)
export const IH = 10; // LCD inner height (rows)

export const SAVE_FILE = path.join(os.homedir(), ".pocket-box.json");
export const AGENT_DIR = path.join(os.homedir(), ".pocket-box", "agents"); // one status file per agent session
export const PID_FILE = path.join(os.homedir(), ".pocket-box", "box.pid"); // one running box at a time
export const LEGACY_AGENT_FILE = path.join(os.homedir(), ".pocket-box-agent.json"); // <= 0.2.x single status file

// Coins paid out by games with a win/draw/loss outcome.
export const REWARD = { win: 10, draw: 3, loss: 1 };

// Coins for agent time: per full wall-clock minute some agent is working while the box runs.
// maxGapMs: a longer gap between polls (laptop asleep, process stopped) doesn't count.
export const AGENT_COINS = { perMinute: 1, maxPerHour: 30, maxGapMs: 5000 };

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
