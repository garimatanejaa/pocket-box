// Attention alerts: care reminders (water, eye break) and the "agent needs you" banner.
// Pure helpers, no I/O.
import { spriteRows, SPRITE_W, SPRITE_ROWS } from "./pets.js";

export const REMINDERS = {
  water: { setting: "waterMins", choices: [0, 15, 30, 45, 60, 90], coins: 2, full: 10 }, // minutes; 0 = off
  eyes: { setting: "eyeMins", choices: [0, 20, 30, 45], coins: 1, full: 0 },
};
export const SNOOZE_MIN = 5;
export const EYE_BREAK_S = 20; // 20-20-20: every 20 min look 20 ft away for 20 s

export const nextChoice = (kind, mins) => {
  const c = REMINDERS[kind].choices;
  return c[(c.indexOf(mins) + 1) % c.length];
};
export const label = (mins) => (mins > 0 ? `${mins}m` : "off");
export const due = (last, now, mins) => mins > 0 && now - last >= mins * 60000;
// Snooze = come back in SNOOZE_MIN minutes, whatever the interval is.
export const snoozed = (now, mins) => now - mins * 60000 + SNOOZE_MIN * 60000;

const GLASS = [
  ["|   |", "|   |", "\\___/"],
  ["|   |", "|   |", "\\~~~/"],
  ["|   |", "|~~~|", "\\~~~/"],
  ["|~~~|", "|~~~|", "\\~~~/"],
];
const mid = (s, w) => s.padStart(Math.floor((w + s.length) / 2)).padEnd(w);

// Banner text for frame n of a care reminder: the pet asks, a glass fills up / eyes blink.
export function careLines(kind, pet, n, { left = 0 } = {}) {
  const art = pet ? spriteRows(pet, n) : Array(SPRITE_ROWS).fill(""); // idle wiggles with n
  const side =
    kind === "water" ? GLASS[Math.floor(n / 2) % GLASS.length] : [n % 4 < 2 ? "o_o" : "-_-", left > 0 ? `${left}s` : "ok!", ""];
  const right = ["", ...side, ...Array(SPRITE_ROWS).fill("")].slice(0, SPRITE_ROWS); // glass sits beside the pet's body
  const R = REMINDERS[kind];
  const name = pet?.name || "Pet";
  const head = kind === "water" ? `${name}: glug glug?` : `${name}: rest eyes!`;
  const foot =
    kind === "water" ? `d drank +${R.coins}c  s later` : left > 0 ? "look 20ft away..." : `d done +${R.coins}c  s later`;
  return [head, ...art.map((a, i) => mid(a, SPRITE_W) + "  " + right[i].padEnd(5)), foot];
}

export const agentLines = (who) => [`!! ${who.toUpperCase()} NEEDS YOU !!`, "game paused", "any key: dismiss"];

// Stamp a boxed banner over the middle of a grid.
export function stamp(g, lines) {
  const w = Math.max(...lines.map((l) => l.length)) + 4;
  const x0 = Math.floor((g[0].length - w) / 2);
  const y0 = Math.floor((g.length - (lines.length + 2)) / 2);
  const rows = ["┌" + "─".repeat(w - 2) + "┐", ...lines.map((l) => "│" + l.padStart(Math.floor((w - 2 + l.length) / 2)).padEnd(w - 2) + "│"), "└" + "─".repeat(w - 2) + "┘"];
  rows.forEach((r, i) => [...r].forEach((c, j) => (g[y0 + i][x0 + j] = c)));
}
