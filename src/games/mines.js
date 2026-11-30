// Minesweeper. First reveal is always safe; reveal a satisfied number to chord.
import { REWARD } from "../config.js";
import { put } from "../screen.js";
import { isConfirm, moveCursor } from "../keys.js";
import { neighbors, shuffle } from "../util.js";

const W = 10;
const H = 8;
const MINES = 12;
const CELL_W = 3;
const X0 = 1;
const SAFE = W * H - MINES;

export function createField(w = W, h = H, mines = MINES) {
  const cells = Array.from({ length: w * h }, () => ({ mine: false, n: 0, open: false, flag: false }));
  const at = (x, y) => cells[y * w + x];
  const around = (x, y) => neighbors(x, y, w, h);
  let armed = false;
  let opened = 0;

  // Lay mines away from (sx, sy) and its neighbours.
  function arm(sx, sy) {
    const keepOut = new Set([sy * w + sx, ...around(sx, sy).map((p) => p.y * w + p.x)]);
    const spots = shuffle(cells.map((_, i) => i).filter((i) => !keepOut.has(i)));
    for (const i of spots.slice(0, mines)) cells[i].mine = true;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) at(x, y).n = around(x, y).filter((p) => at(p.x, p.y).mine).length;
    armed = true;
  }

  // Flood-open from (x, y). Returns false if a mine was opened.
  function open(x, y) {
    if (!armed) arm(x, y);
    const stack = [{ x, y }];
    while (stack.length) {
      const p = stack.pop();
      const c = at(p.x, p.y);
      if (c.open || c.flag) continue;
      c.open = true;
      if (c.mine) return false;
      opened++;
      if (c.n === 0) stack.push(...around(p.x, p.y));
    }
    return true;
  }

  return {
    w,
    h,
    at,
    get opened() {
      return opened;
    },
    // Reveal a cell, or chord an open number whose flags are all placed.
    reveal(x, y) {
      const c = at(x, y);
      if (c.flag) return true;
      if (!c.open) return open(x, y);
      const ns = around(x, y);
      if (c.n === 0 || ns.filter((p) => at(p.x, p.y).flag).length !== c.n) return true;
      return ns.every((p) => open(p.x, p.y));
    },
    toggleFlag(x, y) {
      const c = at(x, y);
      if (!c.open) c.flag = !c.flag;
    },
    flags: () => cells.filter((c) => c.flag).length,
    showMines: () => cells.forEach((c) => c.mine && (c.open = true)),
  };
}

function create() {
  const field = createField();
  let won = false;
  const g = {
    over: false,
    get score() {
      return field.opened;
    },
    get coins() {
      return won ? REWARD.win : Math.floor(field.opened / 10);
    },
  };
  let cur = { x: W >> 1, y: H >> 1 };

  g.key = (k) => {
    const moved = moveCursor(cur, k, W, H);
    if (moved) return void (cur = moved);
    if (k === "f") return field.toggleFlag(cur.x, cur.y);
    if (!isConfirm(k)) return;
    if (!field.reveal(cur.x, cur.y)) {
      field.showMines();
      g.over = true;
      g.title = "BOOM!";
    } else if (field.opened === SAFE) {
      won = true;
      g.over = true;
      g.title = "CLEARED!";
    }
  };

  const glyph = (c) => (c.open ? (c.mine ? "*" : c.n || ".") : c.flag ? "F" : "#");
  g.render = (grid) => {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const mark = x === cur.x && y === cur.y ? "[]" : "  ";
        put(grid, mark[0] + glyph(field.at(x, y)) + mark[1], X0 + x * CELL_W, y);
      }
    put(grid, `mines ${MINES}  flags ${field.flags()}`, X0, 9);
  };
  g.status = () => `MINES  safe ${field.opened}/${SAFE}`;
  return g;
}

export default { id: "mines", name: "Minesweeper", hint: "arrows  enter open  f flag", pauseKeys: [], create };
