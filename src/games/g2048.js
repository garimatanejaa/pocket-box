// Slide tiles, merge equals, reach 2048.
import { put, center } from "../screen.js";
import { dirName } from "../keys.js";
import { rnd } from "../util.js";

const N = 4;
const CELL_W = 7;
const X0 = 2;
const POINTS_PER_COIN = 200;

// Slide one line toward index 0, merging each pair once.
export function slideLine(line) {
  const tiles = line.filter(Boolean);
  const out = [];
  let gained = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === tiles[i + 1]) {
      out.push(tiles[i] * 2);
      gained += tiles[i] * 2;
      i++;
    } else out.push(tiles[i]);
  }
  while (out.length < line.length) out.push(0);
  return { line: out, gained };
}

// Board indices of each line, ordered so index 0 is the side tiles slide toward.
const range = [...Array(N).keys()];
const LINES = {
  left: range.map((r) => range.map((c) => r * N + c)),
  right: range.map((r) => range.map((c) => r * N + (N - 1 - c))),
  up: range.map((c) => range.map((r) => r * N + c)),
  down: range.map((c) => range.map((r) => (N - 1 - r) * N + c)),
};

// Returns { board, gained, moved } without touching the input.
export function move(board, dir) {
  const next = board.slice();
  let gained = 0;
  for (const idx of LINES[dir]) {
    const res = slideLine(idx.map((i) => board[i]));
    idx.forEach((i, k) => (next[i] = res.line[k]));
    gained += res.gained;
  }
  return { board: next, gained, moved: next.some((v, i) => v !== board[i]) };
}

export const canMove = (board) => Object.keys(LINES).some((d) => move(board, d).moved);

function addTile(board) {
  const empty = board.flatMap((v, i) => (v ? [] : [i]));
  if (empty.length) board[empty[rnd(empty.length)]] = Math.random() < 0.9 ? 2 : 4;
}

function create() {
  const g = { score: 0, over: false, title: "NO MOVES LEFT", get coins() { return Math.floor(g.score / POINTS_PER_COIN); } };
  let board = Array(N * N).fill(0);
  addTile(board);
  addTile(board);

  g.key = (k) => {
    const dir = dirName(k);
    if (!dir) return;
    const res = move(board, dir);
    if (!res.moved) return;
    board = res.board;
    g.score += res.gained;
    addTile(board);
    if (!canMove(board)) g.over = true;
  };
  g.render = (grid) => {
    board.forEach((v, i) => {
      const label = v ? String(v) : ".";
      const pad = CELL_W - 2 - label.length;
      const cell = "[" + " ".repeat(pad >> 1) + label + " ".repeat(pad - (pad >> 1)) + "]";
      put(grid, cell, X0 + (i % N) * CELL_W, 1 + 2 * Math.floor(i / N));
    });
    const best = Math.max(...board);
    if (best >= 2048) center(grid, "* 2048! keep going *", 9);
  };
  g.status = () => `2048  score ${g.score}`;
  return g;
}

export default { id: "2048", name: "2048", hint: "arrows slide tiles  q back", pauseKeys: [], create };
