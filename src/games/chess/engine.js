// Pure chess rules + a negamax AI (alpha-beta, iterative deepening, quiescence). Board = array of
// 64 chars, '.' empty, uppercase white. Castling is supported (rights live on board.rights, a string
// like "KQkq"; a board without it derives them from where kings and rooks stand). No en passant;
// pawns auto-promote to queens.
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

// ---------- castling ----------
// Rights from the position alone: king and rook still on their home squares.
const deriveRights = (b) =>
  (b[60] === "K" && b[63] === "R" ? "K" : "") + (b[60] === "K" && b[56] === "R" ? "Q" : "") +
  (b[4] === "k" && b[7] === "r" ? "k" : "") + (b[4] === "k" && b[0] === "r" ? "q" : "");
const rightsOf = (b) => b.rights ?? deriveRights(b);
const attacked = (b, sq, by) => generate(b, by, true).some((m) => m.to === sq);

function castleMoves(b, color, from, moves) {
  const white = color === "w";
  const home = white ? 60 : 4;
  if (from !== home) return;
  const rights = rightsOf(b);
  const foe = other(color);
  const rook = white ? "R" : "r";
  const side = (flag, rookSq, between, path, to) => {
    if (!rights.includes(flag) || b[rookSq] !== rook || between.some((i) => b[i] !== ".")) return;
    if (path.some((i) => attacked(b, i, foe))) return; // not out of, through or into check
    moves.push({ from, to });
  };
  side(white ? "K" : "k", home + 3, [home + 1, home + 2], [home, home + 1, home + 2], home + 2);
  side(white ? "Q" : "q", home - 4, [home - 1, home - 2, home - 3], [home, home - 1, home - 2], home - 2);
}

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
      if (t === "k" && !attacksOnly) castleMoves(b, color, from, moves);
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
  // Castling: the king moves two files, the rook jumps over it.
  if ((p === "K" || p === "k") && Math.abs(m.to - m.from) === 2) {
    const rookFrom = m.to > m.from ? m.from + 3 : m.from - 4;
    const rookTo = (m.from + m.to) / 2;
    n[rookTo] = n[rookFrom];
    n[rookFrom] = ".";
  }
  n[m.to] = p;
  n[m.from] = ".";
  let rights = rightsOf(b);
  for (const [sq, lose] of LOSES) if (m.from === sq || m.to === sq) for (const f of lose) rights = rights.replace(f, "");
  n.rights = rights;
  return n;
}
// Moving from or capturing on a home square costs the matching castling rights.
const LOSES = [[60, "KQ"], [63, "K"], [56, "Q"], [4, "kq"], [7, "k"], [0, "q"]];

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
    if (t === "k" && r === (isWhite(p) ? 7 : 0) && [1, 2, 6].includes(i & 7)) v += 30; // tucked away (castled)
    s += isWhite(p) ? v : -v;
  }
  return s;
}

const MATE = 100000;
const KING_TAKEN = 1e6; // sentinel: the side to move can capture the king, so the previous move was illegal
const QS_DEPTH = 6;

// Most valuable victim, least valuable attacker; promotions count too.
const order = (b, m) => {
  const v = b[m.to] === "." ? 0 : 10 * (VAL[b[m.to].toLowerCase()] || 5000) - (VAL[b[m.from].toLowerCase()] || 0);
  return v + (b[m.from] === "P" && m.to < 8 || b[m.from] === "p" && m.to >= 56 ? 800 : 0);
};
const sorted = (b, moves) => moves.sort((x, y) => order(b, y) - order(b, x));
const takesKing = (b, moves) => moves.some((m) => b[m.to] === "K" || b[m.to] === "k");

// Search state for one bestMove call: node counter + deadline.
let nodes = 0;
let deadline = Infinity;
let timedOut = false;
const tick = () => {
  if ((++nodes & 1023) === 0 && Date.now() > deadline) timedOut = true;
  return timedOut;
};

// Captures only, so the search doesn't stop in the middle of an exchange.
function quiesce(b, color, alpha, beta, depth) {
  const moves = generate(b, color);
  if (takesKing(b, moves)) return KING_TAKEN;
  const stand = (color === "w" ? 1 : -1) * evaluate(b);
  if (depth === 0 || tick()) return stand;
  if (stand >= beta) return stand;
  alpha = Math.max(alpha, stand);
  for (const m of sorted(b, moves.filter((x) => b[x.to] !== "."))) {
    const v = -quiesce(applyMove(b, m), other(color), -beta, -alpha, depth - 1);
    if (v === -KING_TAKEN) continue;
    if (v >= beta) return v;
    alpha = Math.max(alpha, v);
  }
  return alpha;
}

// Pseudo-legal search: a move that leaves our king capturable shows up as KING_TAKEN one ply deeper.
function negamax(b, color, depth, alpha, beta, ply, quiet) {
  if (depth === 0) {
    if (quiet) return quiesce(b, color, alpha, beta, QS_DEPTH);
    if (takesKing(b, generate(b, color))) return KING_TAKEN; // the move that got us here was illegal
    return (color === "w" ? 1 : -1) * evaluate(b);
  }
  if (tick()) return 0;
  const moves = generate(b, color);
  if (takesKing(b, moves)) return KING_TAKEN;
  let best = -Infinity;
  let legal = 0;
  for (const m of sorted(b, moves)) {
    const v = -negamax(applyMove(b, m), other(color), depth - 1, -beta, -alpha, ply + 1, quiet);
    if (v === -KING_TAKEN) continue; // illegal: left the king hanging
    legal++;
    best = Math.max(best, v);
    alpha = Math.max(alpha, best);
    if (alpha >= beta) break;
  }
  if (!legal) return inCheck(b, color) ? -MATE + ply : 0;
  return best;
}

// Level 1-5 -> search settings. Low levels look only a move or two ahead; higher ones also
// resolve captures (quiescence) and search up to a time budget.
export const LEVELS = [1, 5];
export const levelOpts = (level) =>
  ({ 1: [1, { quiet: false }], 2: [2, { quiet: false }], 3: [3, { quiet: true, ms: 1500 }], 4: [4, { quiet: true, ms: 2000 }], 5: [6, { quiet: true, ms: 3000 }] })[level] || [2, { quiet: false }];

// Iterative deepening: finish depth 1, 2, ... until `depth` or the time budget runs out,
// and play the best move of the last depth that finished.
export function bestMove(b, color, depth, { quiet = false, ms = Infinity } = {}) {
  let moves = shuffle(legalMoves(b, color));
  if (moves.length < 2) return moves[0] || null;
  nodes = 0;
  timedOut = false;
  deadline = Date.now() + ms;
  let best = moves[0];
  for (let d = 1; d <= depth; d++) {
    let iterBest = null;
    let iterVal = -Infinity;
    for (const m of moves) {
      const v = -negamax(applyMove(b, m), other(color), d - 1, -Infinity, -iterVal, 1, quiet);
      if (timedOut) break;
      if (v > iterVal) (iterVal = v), (iterBest = m);
    }
    if (timedOut) break;
    best = iterBest;
    moves = [best, ...moves.filter((m) => m !== best)]; // search the previous best first next time
    if (Math.abs(iterVal) > MATE / 2) break; // found a forced mate (or loss): deeper won't change it
  }
  return best;
}
