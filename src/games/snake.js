import { IW, IH } from "../config.js";
import { put } from "../screen.js";
import { dirOf } from "../keys.js";
import { rnd } from "../util.js";
import { ARROWS_HINT } from "./shared.js";

const W = IW / 2; // two chars per cell
const H = IH;
const BASE_MS = 150;

function create() {
  const g = { score: 0, over: false, ms: BASE_MS };
  const cx = W >> 1;
  const cy = H >> 1;
  const body = [0, 1, 2].map((i) => ({ x: cx - i, y: cy }));
  let dir = [1, 0];
  let next = dir;
  let food = null;

  const hits = (p, list) => list.some((s) => s.x === p.x && s.y === p.y);
  const placeFood = () => {
    const free = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!hits({ x, y }, body)) free.push({ x, y });
    food = free.length ? free[rnd(free.length)] : null;
    if (!food) (g.over = true), (g.title = "YOU FILLED IT!");
  };
  placeFood();

  g.tick = () => {
    dir = next;
    const head = { x: (body[0].x + dir[0] + W) % W, y: (body[0].y + dir[1] + H) % H };
    const eat = food && head.x === food.x && head.y === food.y;
    if (hits(head, eat ? body : body.slice(0, -1))) return void (g.over = true);
    body.unshift(head);
    if (!eat) return void body.pop();
    g.score++;
    g.ms = Math.max(60, BASE_MS - g.score * 4);
    placeFood();
  };
  g.key = (k) => {
    const v = dirOf(k);
    if (v && !(v[0] === -dir[0] && v[1] === -dir[1])) next = v;
  };
  g.render = (grid) => {
    if (food) put(grid, "o ", food.x * 2, food.y);
    body.forEach((s, i) => put(grid, i ? "██" : "▓▓", s.x * 2, s.y));
  };
  g.status = () => `SNAKE  score ${g.score}`;
  return g;
}

export default { id: "snake", name: "Snake", hint: ARROWS_HINT, create };
