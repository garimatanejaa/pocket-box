import { IW, IH } from "../config.js";
import { put } from "../screen.js";
import { hearts } from "../util.js";
import { ARROWS_HINT, createPaddle } from "./shared.js";

const ROWS = 3;
const BRICK_W = 4;
const COLS = IW / BRICK_W;
const TOP = 1; // first brick row on screen
const BASE_MS = 150; // the ball crosses the screen in ~1.5 s at first...
const MIN_MS = 90; // ...and speeds up 1 ms per brick down to this
const SERVE_TICKS = 8; // the ball waits on the paddle this long before each serve

function create() {
  const g = { score: 0, over: false, ms: BASE_MS };
  const pad = createPaddle(7);
  let lives = 3;
  const wall = () => Array.from({ length: ROWS }, () => Array(COLS).fill(true));
  let bricks = wall();
  let ball;
  let wait = 0;
  const serve = () => {
    ball = { x: pad.x + (pad.width >> 1), y: IH - 2, vx: Math.random() < 0.5 ? -1 : 1, vy: -1 };
    wait = SERVE_TICKS;
  };
  serve();

  const brickAt = (x, y) => {
    const r = y - TOP;
    const c = Math.min(COLS - 1, x >> 2);
    return r >= 0 && r < ROWS && bricks[r][c] ? [r, c] : null;
  };

  g.tick = () => {
    if (wait > 0) return void (wait--, (ball.x = pad.x + (pad.width >> 1))); // ride on the paddle
    let nx = ball.x + ball.vx;
    let ny = ball.y + ball.vy;
    if (nx < 0 || nx >= IW) (ball.vx = -ball.vx), (nx = ball.x + ball.vx);
    if (ny < 0) (ball.vy = -ball.vy), (ny = ball.y + ball.vy);

    const hit = brickAt(nx, ny);
    if (hit) {
      bricks[hit[0]][hit[1]] = false;
      g.score++;
      g.ms = Math.max(MIN_MS, BASE_MS - g.score);
      ball.vy = -ball.vy;
      ny = ball.y + ball.vy;
      if (bricks.every((r) => r.every((c) => !c))) bricks = wall();
    }

    if (ny >= IH - 1 && ball.vy > 0) {
      if (pad.covers(nx, 1)) {
        ball.vy = -1;
        const rel = nx - pad.x;
        if (rel < pad.width / 3) ball.vx = -1;
        else if (rel > (2 * pad.width) / 3) ball.vx = 1;
        ny = IH - 2;
      } else if (ny >= IH) {
        if (--lives <= 0) return void (g.over = true);
        return void serve();
      }
    }
    ball.x = nx;
    ball.y = ny;
  };
  g.key = (k) => pad.key(k);
  g.render = (grid) => {
    bricks.forEach((row, r) => row.forEach((on, c) => on && put(grid, "[##]", c * BRICK_W, r + TOP)));
    put(grid, "o", ball.x, ball.y);
    put(grid, "=".repeat(pad.width), pad.x, IH - 1);
  };
  g.status = () => `BRICKS  score ${g.score}  ${hearts(lives)}`;
  return g;
}

export default { id: "bricks", name: "Bricks", hint: ARROWS_HINT, create };
