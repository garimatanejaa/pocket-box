// Chess UI: you are White, the engine plays Black.
import { REWARD } from "../../config.js";
import { put } from "../../screen.js";
import { isConfirm, moveCursor } from "../../keys.js";
import { clamp } from "../../util.js";
import { START, isWhite, legalMoves, applyMove, inCheck, bestMove, levelOpts, LEVELS, square } from "./engine.js";

// Outline glyphs for White (you), filled for Black. U+FE0E asks for text, not emoji,
// so every piece stays one cell wide (♟ has an emoji form in some fonts).
const TEXT = "\uFE0E";
const GLYPH = Object.fromEntries(
  [..."KQRBNPkqrbnp"].map((p, i) => [p, String.fromCodePoint(0x2654 + i) + TEXT])
);
const SHADE = "░"; // dark squares

function create() {
  const g = { score: 0, over: false, ms: 120 };
  let board = START.slice();
  let turn = "w";
  let cur = { x: 4, y: 6 }; // e2
  let sel = null;
  let targets = [];
  let msg = "your move (white)";
  let level = 2;
  let thinking = false;

  const idx = (p) => p.y * 8 + p.x;
  const deselect = () => ((sel = null), (targets = []));

  // Check for mate/stalemate for the side to move.
  function settle() {
    if (legalMoves(board, turn).length) {
      if (inCheck(board, turn)) msg = "CHECK!";
      return;
    }
    g.over = true;
    if (!inCheck(board, turn)) return void ((g.title = "STALEMATE"), (g.score = REWARD.draw));
    const won = turn === "b";
    g.title = won ? "CHECKMATE - YOU WIN!" : "CHECKMATE - YOU LOSE";
    g.score = won ? REWARD.win : REWARD.loss;
  }

  g.tick = () => {
    if (turn !== "b") return;
    if (!thinking) return void ((thinking = true), (msg = "thinking...")); // show it for one frame
    thinking = false;
    const m = bestMove(board, "b", ...levelOpts(level));
    if (m) (board = applyMove(board, m)), (msg = `black: ${square(m.from)}-${square(m.to)}`);
    turn = "w";
    settle();
  };

  g.key = (k) => {
    if (turn !== "w") return;
    const moved = moveCursor(cur, k, 8, 8);
    if (moved) return void (cur = moved);
    if (k === "+" || k === "=") return void (level = clamp(level + 1, ...LEVELS));
    if (k === "-") return void (level = clamp(level - 1, ...LEVELS));
    if (k === "c") return deselect();
    if (!isConfirm(k)) return;

    const i = idx(cur);
    if (sel !== null && targets.includes(i)) {
      board = applyMove(board, { from: sel, to: i });
      deselect();
      turn = "b";
      msg = "thinking...";
      return settle();
    }
    if (board[i] !== "." && isWhite(board[i])) {
      const t = legalMoves(board, "w").filter((m) => m.from === i).map((m) => m.to);
      if (t.length) (sel = i), (targets = t), (msg = `${square(i)} -> pick a square`);
      else msg = "that piece can't move";
    } else deselect();
  };

  g.render = (grid) => {
    const c0 = idx(cur);
    for (let r = 0; r < 8; r++) {
      put(grid, String(8 - r), 0, r);
      for (let c = 0; c < 8; c++) {
        const i = r * 8 + c;
        const p = board[i];
        const bg = (r + c) % 2 ? SHADE : " ";
        let mid = p === "." ? bg : GLYPH[p];
        let [l, rt] = [bg, bg];
        if (targets.includes(i)) ([l, rt] = ["(", ")"]), p === "." && (mid = "*");
        if (i === sel) [l, rt] = ["<", ">"];
        if (i === c0) [l, rt] = ["[", "]"];
        const x = 2 + c * 3;
        // One grid cell per square column: a glyph + U+FE0E is one cell, so set cells directly.
        [grid[r][x], grid[r][x + 1], grid[r][x + 2]] = [l, mid, rt];
      }
    }
    put(grid, [..."abcdefgh"].map((x) => ` ${x} `).join(""), 2, 8);
    put(grid, msg, 0, 9);
  };
  g.status = () => `CHESS you=W lvl ${level} (+/-)`;
  return g;
}

export default {
  id: "chess",
  name: "Chess",
  hint: "arrows  enter pick/move  c cancel",
  pauseKeys: [], // turn-based; space selects
  create,
};
