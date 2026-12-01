// Small pure helpers shared by everything.

export const rnd = (n) => Math.floor(Math.random() * n);
export const pick = (arr) => arr[rnd(arr.length)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const hearts = (n) => "♥".repeat(Math.max(0, n));

// Unbiased Fisher-Yates shuffle (in place, returns the array).
export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The 8 cells around (x, y) that lie inside a w x h board.
export function neighbors(x, y, w, h) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx || dy) && nx >= 0 && nx < w && ny >= 0 && ny < h) out.push({ x: nx, y: ny });
    }
  return out;
}

// Short duration: 45s, 12m, 3h05.
export function fmtDur(ms) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
}
