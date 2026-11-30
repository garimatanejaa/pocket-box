// Falling blocks on a 10x20 well, drawn with half-blocks so it fits 10 rows.
import { put, halfBlocks } from "../screen.js";
import { dirName } from "../keys.js";
import { shuffle } from "../util.js";

const W = 10;
const H = 20;
const X0 = 2; // well's first column on screen
const PANEL = X0 + W + 2;
const LINE_POINTS = [0, 100, 300, 500, 800];
const LINES_PER_LEVEL = 5;
const KICKS = [0, -1, 1, -2, 2];

// Cells relative to the rotation centre; y grows downwards.
const SHAPES = {
  I: [[-1, 0], [0, 0], [1, 0], [2, 0]],
  O: [[0, 0], [1, 0], [0, -1], [1, -1]],
  T: [[-1, 0], [0, 0], [1, 0], [0, -1]],
  S: [[-1, 0], [0, 0], [0, -1], [1, -1]],
  Z: [[-1, -1], [0, -1], [0, 0], [1, 0]],
  J: [[-1, -1], [-1, 0], [0, 0], [1, 0]],
  L: [[1, -1], [-1, 0], [0, 0], [1, 0]],
};
const rotate = (cells) => cells.map(([x, y]) => [-y, x]); // clockwise

export function createWell() {
  const rows = Array.from({ length: H }, () => Array(W).fill(false));
  const free = (x, y) => x >= 0 && x < W && y < H && (y < 0 || !rows[y][x]);
  return {
    rows,
    fits: (cells, px, py) => cells.every(([x, y]) => free(px + x, py + y)),
    lock(cells, px, py) {
      for (const [x, y] of cells) if (py + y >= 0) rows[py + y][px + x] = true;
    },
    // Remove full rows, return how many were cleared.
    clear() {
      const keep = rows.filter((r) => !r.every(Boolean));
      const n = H - keep.length;
      rows.splice(0, H, ...Array.from({ length: n }, () => Array(W).fill(false)), ...keep);
      return n;
    },
  };
}

function create() {
  let lines = 0;
  // Coins come from cleared lines; points are only for the high score.
  const g = { score: 0, over: false, ms: 500, get coins() { return lines; } };
  const well = createWell();
  let bag = [];
  const fromBag = () => {
    if (!bag.length) bag = shuffle(Object.keys(SHAPES)); // 7-bag: no long droughts
    return bag.pop();
  };
  let nextKind = fromBag();
  let piece;

  const level = () => Math.floor(lines / LINES_PER_LEVEL);
  const spawn = () => {
    piece = { cells: SHAPES[nextKind], x: 4, y: 1, kind: nextKind };
    nextKind = fromBag();
    if (!well.fits(piece.cells, piece.x, piece.y)) g.over = true;
  };
  const tryMove = (dx, dy, cells = piece.cells) => {
    if (!well.fits(cells, piece.x + dx, piece.y + dy)) return false;
    piece.x += dx;
    piece.y += dy;
    piece.cells = cells;
    return true;
  };
  const lockPiece = () => {
    well.lock(piece.cells, piece.x, piece.y);
    const n = well.clear();
    lines += n;
    g.score += LINE_POINTS[n] * (level() + 1);
    g.ms = Math.max(80, 500 - level() * 45);
    spawn();
  };
  spawn();

  g.tick = () => tryMove(0, 1) || lockPiece();

  const actions = {
    left: () => tryMove(-1, 0),
    right: () => tryMove(1, 0),
    down: () => (tryMove(0, 1) ? g.score++ : lockPiece()),
    up: () => piece.kind !== "O" && KICKS.some((dx) => tryMove(dx, 0, rotate(piece.cells))),
    " ": () => {
      while (tryMove(0, 1)) g.score += 2;
      lockPiece();
    },
  };
  actions.x = actions.up;

  g.key = (k) => actions[dirName(k) || k]?.();

  const hasCell = (cells, px, py, c, r) => cells.some(([x, y]) => px + x === c && py + y === r);
  g.render = (grid) => {
    halfBlocks(grid, (c, r) => well.rows[r][c] || hasCell(piece.cells, piece.x, piece.y, c, r), W, H, X0);
    for (let y = 0; y < H / 2; y++) {
      put(grid, "│", X0 - 1, y);
      put(grid, "│", X0 + W, y);
    }
    put(grid, "NEXT", PANEL, 0);
    halfBlocks(grid, (c, r) => hasCell(SHAPES[nextKind], 1, 1, c, r), 4, 2, PANEL, 1);
    put(grid, `LINES ${lines}`, PANEL, 3);
    put(grid, `LEVEL ${level() + 1}`, PANEL, 4);
    put(grid, `SCORE`, PANEL, 6);
    put(grid, String(g.score), PANEL, 7);
  };
  g.status = () => `TETRIS  lines ${lines}`;
  return g;
}

export default {
  id: "tetris",
  name: "Tetris",
  hint: "<> move ^ turn v drop spc slam p",
  pauseKeys: ["p"],
  create,
};
