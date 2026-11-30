// Flip two cards, find all pairs with as few misses as possible.
import { put } from "../screen.js";
import { isConfirm, moveCursor } from "../keys.js";
import { shuffle } from "../util.js";

const COLS = 6;
const ROWS = 4;
const CELL_W = 5;
const X0 = 1;
const SYMBOLS = "@#$%&+=?!~^*";
const PAIRS = (COLS * ROWS) / 2;
const PEEK_TICKS = 8; // how long a wrong pair stays visible
const POINTS_PER_PAIR = 3;

function create() {
  const cards = shuffle([...SYMBOLS.slice(0, PAIRS).repeat(2)]).map((sym) => ({ sym, up: false, done: false }));
  let cur = { x: 0, y: 0 };
  let picks = [];
  let peek = 0;
  let pairs = 0;
  let misses = 0;
  const g = {
    over: false,
    ms: 100,
    title: "ALL PAIRS FOUND!",
    get score() {
      return Math.max(0, pairs * POINTS_PER_PAIR - misses);
    },
    get coins() {
      return Math.floor(g.score / 3);
    },
  };

  const hideWrongPair = () => {
    picks.forEach((c) => (c.up = false));
    picks = [];
    peek = 0;
  };

  g.tick = () => peek > 0 && --peek === 0 && hideWrongPair();
  g.key = (k) => {
    const moved = moveCursor(cur, k, COLS, ROWS);
    if (moved) return void (cur = moved);
    if (!isConfirm(k)) return;
    if (peek) hideWrongPair(); // don't make the player wait
    const card = cards[cur.y * COLS + cur.x];
    if (card.up || card.done) return;
    card.up = true;
    picks.push(card);
    if (picks.length < 2) return;
    const [a, b] = picks;
    if (a.sym === b.sym) {
      a.done = b.done = true;
      picks = [];
      if (++pairs === PAIRS) g.over = true;
    } else {
      misses++;
      peek = PEEK_TICKS;
    }
  };

  g.render = (grid) => {
    cards.forEach((c, i) => {
      const x = i % COLS;
      const y = Math.floor(i / COLS);
      const face = c.up || c.done ? c.sym : "▒";
      const [l, r] = x === cur.x && y === cur.y ? ["[", "]"] : c.up && !c.done ? ["(", ")"] : [" ", " "];
      put(grid, ` ${l}${face}${r} `, X0 + x * CELL_W, 1 + y * 2);
    });
  };
  g.status = () => `MEMORY ${pairs}/${PAIRS}  miss ${misses}`;
  return g;
}

export default { id: "memory", name: "Memory", hint: "arrows  enter flip  q back", pauseKeys: [], create };
