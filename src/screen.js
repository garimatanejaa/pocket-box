// Character-grid drawing and the LCD frame. No game logic lives here.
import { IW, IH } from "./config.js";

export const grid = () => Array.from({ length: IH }, () => Array(IW).fill(" "));

export function put(g, str, x, y) {
  if (y < 0 || y >= IH) return;
  for (let i = 0; i < str.length; i++) {
    const cx = x + i;
    if (cx >= 0 && cx < IW) g[y][cx] = str[i];
  }
}

export const center = (g, str, y, x0 = 0, w = IW) => put(g, str, x0 + Math.floor((w - str.length) / 2), y);

// Draw a w x h boolean cell field using half blocks: two cells per text row,
// one char per cell, so cells come out roughly square.
export function halfBlocks(g, isOn, w, h, x0 = 0, y0 = 0) {
  for (let r = 0; r < h; r += 2)
    for (let c = 0; c < w; c++) {
      const top = isOn(c, r);
      const bot = r + 1 < h && isOn(c, r + 1);
      put(g, top && bot ? "█" : top ? "▀" : bot ? "▄" : " ", x0 + c, y0 + (r >> 1));
    }
}

// ---------- LCD frame ----------
// Themes: 256-colour LCD background, LCD ink, and the dim colour for border + footer.
export const THEMES = {
  nokia: { bg: 108, ink: 22, dim: 65 },
  amber: { bg: 179, ink: 52, dim: 136 },
  ice: { bg: 117, ink: 17, dim: 67 },
  berry: { bg: 218, ink: 53, dim: 132 },
  paper: { bg: 252, ink: 235, dim: 245 },
  night: { bg: 234, ink: 120, dim: 242 },
};
export const THEME_NAMES = Object.keys(THEMES);
export const nextTheme = (name) => THEME_NAMES[(THEME_NAMES.indexOf(name) + 1) % THEME_NAMES.length];
const RESET = "\x1b[0m";
const FOOT_W = IW + 1; // footer text never wider than the box
export const STATUS_ROWS = 2; // agent status lines under the footer: 12 + 2 + 2 = 16 rows in all

export function frame(g, footer, status = [], theme = "nokia", flash = false) {
  const t = THEMES[theme] || THEMES.nokia;
  // flash: swap ink and background so an alert blinks the whole LCD
  const LCD = flash ? `\x1b[48;5;${t.ink}m\x1b[38;5;${t.bg}m` : `\x1b[48;5;${t.bg}m\x1b[38;5;${t.ink}m`;
  const DIM = `\x1b[38;5;${t.dim}m`;
  const dim = (s) => `${DIM} ${s.slice(0, FOOT_W)}${RESET}`;
  const lines = [
    `${DIM}┌${"─".repeat(IW)}┐${RESET}`,
    ...g.map((row) => `${DIM}│${RESET}${LCD}${row.join("")}${RESET}${DIM}│${RESET}`),
    `${DIM}└${"─".repeat(IW)}┘${RESET}`,
    ...footer.map(dim),
    ...Array.from({ length: STATUS_ROWS }, (_, i) => dim(status[i] || "")), // fixed height: no stale lines left behind
  ];
  return "\x1b[H" + lines.join("\x1b[K\n") + "\x1b[K";
}
