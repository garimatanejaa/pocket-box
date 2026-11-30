// Pure chess rules + a small negamax AI. Board = array of 64 chars, '.' empty,
// uppercase white. No castling / en passant; pawns auto-promote to queens.
import { shuffle } from "../../util.js";

export const START = ("rnbqkbnr" + "pppppppp" + "........".repeat(4) + "PPPPPPPP" + "RNBQKBNR").split("");
export const isWhite = (p) => p >= "A" && p <= "Z";
export const other = (color) => (color === "w" ? "b" : "w");
export const square = (i) => "abcdefgh"[i & 7] + (8 - (i >> 3));

const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const SLIDES = { r: ROOK, b: BISHOP, q: ROOK.concat(BISHOP) };
const onBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

// Pseudo-legal moves. With attacksOnly, pawns report diagonal attacks only.
function generate(b, color, attacksOnly = false) {
  const moves = [];
  const white = color === "w";
  const enemy = (q) => q !== "." && isWhite(q) !== white;

  for (let from = 0; from < 64; from++) {
    const p = b[from];
    if (p === "." || isWhite(p) !== white) continue;
    const r = from >> 3;
    const c = from & 7;
    const t = p.toLowerCase();
    // Returns true if the ray may continue past (r, c).
    const tryAdd = (rr, cc) => {
      if (!onBoard(rr, cc)) return false;
      const to = rr * 8 + cc;
      if (b[to] === ".") return moves.push({ from, to }), true;
      if (enemy(b[to])) moves.push({ from, to });
      return false;
    };

    if (t === "p") {
      const dr = white ? -1 : 1;
      for (const dc of [-1, 1]) {
        const rr = r + dr;
        const cc = c + dc;
        if (onBoard(rr, cc) && (attacksOnly || enemy(b[rr * 8 + cc]))) moves.push({ from, to: rr * 8 + cc });
      }
      const one = (r + dr) * 8 + c;
      if (!attacksOnly && onBoard(r + dr, c) && b[one] === ".") {
        moves.push({ from, to: one });
        const two = one + dr * 8;
        if (r === (white ? 6 : 1) && b[two] === ".") moves.push({ from, to: two });
      }
    } else if (t === "n" || t === "k") {
      for (const [dr, dc] of t === "n" ? KNIGHT : KING) tryAdd(r + dr, c + dc);
    } else {
      for (const [dr, dc] of SLIDES[t]) for (let k = 1; tryAdd(r + dr * k, c + dc * k); k++);
    }
  }
  return moves;
}

export function applyMove(b, m) {
  const n = b.slice();
  let p = n[m.from];
  if (p === "P" && m.to < 8) p = "Q";
  if (p === "p" && m.to >= 56) p = "q";
  n[m.to] = p;
  n[m.from] = ".";
  return n;
}

export function inCheck(b, color) {
  const king = b.indexOf(color === "w" ? "K" : "k");
  return king < 0 || generate(b, other(color), true).some((m) => m.to === king);
}

export const legalMoves = (b, color) => generate(b, color).filter((m) => !inCheck(applyMove(b, m), color));

function evaluate(b) {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (p === ".") continue;
    const t = p.toLowerCase();
    const r = i >> 3;
    const centrality = 7 - (Math.abs(r - 3.5) + Math.abs((i & 7) - 3.5));
    let v = VAL[t];
    if (t === "n" || t === "b") v += centrality * 4;
    if (t === "p") v += centrality * 2 + (isWhite(p) ? 6 - r : r - 1) * 4;
    s += isWhite(p) ? v : -v;
  }
  return s;
}

const MATE = 100000;
const captureValue = (b, m) => VAL[b[m.to].toLowerCase()] || 0;

function negamax(b, color, depth, alpha, beta) {
  if (depth === 0) return (color === "w" ? 1 : -1) * evaluate(b);
  const moves = legalMoves(b, color);
  if (!moves.length) return inCheck(b, color) ? -MATE - depth : 0;
  moves.sort((x, y) => captureValue(b, y) - captureValue(b, x)); // captures first
  let best = -Infinity;
  for (const m of moves) {
    best = Math.max(best, -negamax(applyMove(b, m), other(color), depth - 1, -beta, -alpha));
    alpha = Math.max(alpha, best);
    if (alpha >= beta) break;
  }
  return best;
}

export function bestMove(b, color, depth) {
  let best = null;
  let bestVal = -Infinity;
  for (const m of shuffle(legalMoves(b, color))) {
    const v = -negamax(applyMove(b, m), other(color), depth - 1, -Infinity, Infinity);
    if (v > bestVal) (bestVal = v), (best = m);
  }
  return best;
}
