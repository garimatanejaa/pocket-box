// Renders real pocket-box screens into assets/preview.svg for the README.
//   node scripts/make-preview.js
// Uses the actual scenes and frame layout, so the picture always matches the game.
import fs from "node:fs";
import { IW } from "../src/config.js";
import { createHub } from "../src/scenes/hub.js";
import { createSession } from "../src/session.js";
import tetris from "../src/games/tetris.js";

const STATUS = "claude: working 1:42 > Bash";
const fakeStore = (state) => ({ state, save() {}, bank() {}, high: () => 1200 });

// One panel = the LCD rows plus the three footer lines (same layout as screen.frame).
const panel = (scene) => ({
  rows: scene.render().map((r) => r.join("")),
  foot: [...scene.footer(), STATUS],
});

// --- scene 1: pets
const now = Date.now();
const pets = [
  { type: "cat", name: "Mochi", full: 90, xp: 22, t: now },
  { type: "frog", name: "Pip", full: 55, xp: 7, t: now },
  { type: "bird", name: "Bean", full: 80, xp: 1, t: now },
];
const hub = createHub({ store: fakeStore({ coins: 42, pets }), games: Array(9), play() {}, openMenu() {}, quit() {} });
hub.key("\x1b[C"); // select the middle pet
hub.tick(); // past the blink frame, eyes open

// --- scene 2: a Tetris game in progress. Play many random games and keep the
// tidiest board that has cleared lines: a real game state, just a photogenic one.
const KEY = { L: "\x1b[D", R: "\x1b[C", U: "\x1b[A" };
const newGame = () => createSession(tetris, { store: fakeStore({}), onExit() {}, onRestart() {} });
function play(plan) {
  const g = newGame();
  for (const { turns, shift } of plan) {
    for (let i = 0; i < turns; i++) g.key(KEY.U);
    for (let i = 0; i < Math.abs(shift); i++) g.key(shift < 0 ? KEY.L : KEY.R);
    g.key(" ");
  }
  g.key(KEY.U); // let the falling piece sit near the top
  return g;
}
function tidiness(g) {
  const well = g.render().map((row) => row.slice(2, 12).join(""));
  const lines = Number(g.footer()[0].match(/lines (\d+)/)[1]);
  const filled = (r) => (well[r].match(/[█▀▄]/g) || []).length;
  const top = well.findIndex((row, r) => r > 2 && /[█▀▄]/.test(row));
  const holes = well.slice(top < 0 ? 9 : top).join("").split(" ").length;
  return lines * 40 + filled(9) * 3 + filled(8) * 2 - holes - (top >= 0 && top < 6 ? 50 : 0);
}
let game = null;
let best = -Infinity;
for (let t = 0; t < 4000; t++) {
  const plan = Array.from({ length: 14 }, () => ({ turns: Math.floor(Math.random() * 4), shift: Math.floor(Math.random() * 11) - 5 }));
  const g = play(plan);
  if (g.footer()[0].includes("again")) continue; // topped out
  const score = tidiness(g);
  if (score > best) (best = score), (game = g);
}

// --- SVG
const C = { page: "#1b1d1b", lcd: "#87af87", ink: "#0b4d0b", dim: "#7d9c7d", edge: "#4f6b4f" };
const CW = 10; // char cell width
const LH = 20; // char cell height (blocks are drawn as squares: 2 cells per row)
const PAD = 28;
const GAP = 44;
const FONT = 16;
// Glyphs drawn as shapes so they tile without font gaps: [x, y, w, h] in cell units.
const SHAPES = { "█": [0, 0, 1, 1], "▀": [0, 0, 1, 0.5], "▄": [0, 0.5, 1, 0.5], "│": [0.42, 0, 0.16, 1] };
const panels = [panel(hub), panel(game)];
const pw = (IW + 2) * CW;
const ph = (panels[0].rows.length + 2) * LH + panels[0].foot.length * LH + 8;
const W = PAD * 2 + pw * panels.length + GAP * (panels.length - 1);
const H = PAD * 2 + ph;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// One <text> per run of non-space chars, placed at its own column: viewers that collapse
// whitespace (ignoring xml:space) can't shift or stretch anything.
const textLine = (str, x, y, fill) =>
  [...str.matchAll(/[^ ]+/g)]
    .map((m) => `<text x="${x + m.index * CW}" y="${y}" fill="${fill}" textLength="${m[0].length * CW}" lengthAdjust="spacingAndGlyphs">${esc(m[0])}</text>`)
    .join("\n");

const parts = panels.map(({ rows, foot }, p) => {
  const x0 = PAD + p * (pw + GAP);
  const lx = x0 + CW; // LCD inner origin
  const ly = PAD + LH;
  const out = [
    `<rect x="${x0 + CW / 2}" y="${PAD + LH / 2}" width="${pw - CW}" height="${(rows.length + 1) * LH}" rx="4" fill="none" stroke="${C.edge}" stroke-width="2"/>`,
    `<rect x="${lx}" y="${ly}" width="${IW * CW}" height="${rows.length * LH}" fill="${C.lcd}"/>`,
  ];
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const s = SHAPES[ch];
      if (s) out.push(`<rect x="${lx + (c + s[0]) * CW}" y="${ly + (r + s[1]) * LH}" width="${s[2] * CW}" height="${s[3] * LH}" fill="${C.ink}"/>`);
    });
    const text = [...row].map((ch) => (SHAPES[ch] ? " " : ch)).join("");
    if (text.trim()) out.push(textLine(text, lx, ly + (r + 1) * LH - 5, C.ink));
  });
  foot.forEach((ln, i) => out.push(textLine(" " + ln, x0, ly + (rows.length + 1 + i) * LH + 8, C.dim)));
  return out.join("\n");
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="pocket-box: a pet screen and a Tetris game in a small terminal box">
<rect width="100%" height="100%" rx="12" fill="${C.page}"/>
<g font-family="SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace" font-size="${FONT}" xml:space="preserve">
${parts.join("\n")}
</g>
</svg>
`;
fs.mkdirSync("assets", { recursive: true });
fs.writeFileSync("assets/preview.svg", svg);
console.log(panels.map((p) => [...p.rows, ...p.foot].join("\n")).join("\n\n"));
