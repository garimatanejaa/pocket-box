// Keyboard vocabulary. Games ask "what does this key mean?" instead of
// matching raw escape codes themselves.
import { clamp } from "./util.js";

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYMAP = {
  "\x1b[A": "up", "\x1bOA": "up", w: "up", k: "up",
  "\x1b[B": "down", "\x1bOB": "down", s: "down", j: "down",
  "\x1b[C": "right", "\x1bOC": "right", d: "right", l: "right",
  "\x1b[D": "left", "\x1bOD": "left", a: "left", h: "left",
};

export const CTRL_C = "\x03";

// Split a raw stdin chunk into single keys (arrow sequences stay whole).
export const parseKeys = (chunk) => chunk.match(/\x1b[[O][A-D]|[\s\S]/g) || [];

export const dirName = (k) => KEYMAP[k] || null;
export const dirOf = (k) => DIRS[KEYMAP[k]] || null;
export const isConfirm = (k) => k === "\r" || k === "\n" || k === " " || k === "e";
export const isBack = (k) => k === "q" || k === "\x1b";
// Number-key hotkeys: "1".."9" are games 0..8, "0" is the 10th (index 9). Single characters only.
export const digitOf = (k) => (/^[0-9]$/.test(k) ? (Number(k) + 9) % 10 : -1);

// Move a {x, y} cursor inside a w x h board; returns null if k isn't a direction.
export function moveCursor(cur, k, w, h) {
  const v = dirOf(k);
  if (!v) return null;
  return { x: clamp(cur.x + v[0], 0, w - 1), y: clamp(cur.y + v[1], 0, h - 1) };
}
