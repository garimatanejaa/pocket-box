// Pong: you (left) against the computer (right), first to 5.
// `score` is your points during the match, and `coins` stays 0 until the match is over, so
// quitting mid-match banks your points but pays nothing (session.js pays `coins ?? score`).
import { IW, IH, REWARD } from "../config.js";
import { put } from "../screen.js";
import { ARROWS_HINT, createPaddle } from "./shared.js";

const PAD_H = 3;
const PX = 1; // your paddle column
const CX = IW - 2; // computer paddle column
const WIN = 5;
const BASE_MS = 90;
const MIN_MS = 45;
const STEP_MS = 5; // faster after every paddle hit
const SERVE_TICKS = 6; // the ball waits at the centre before each serve
const REACT_X = IW >> 1; // the computer only reacts in its half...
const SKIP = 0.25; // ...and sleeps through this share of its ticks
const MID = { x: IW >> 1, y: IH >> 1 };

// What a finished match pays. Win: 5 plus the margin (5-0 = 10); loss: the points you got.
export const matchResult = (you, cpu) =>
  you >= WIN ? { win: true, score: WIN + (WIN - cpu), coins: REWARD.win } : { win: false, score: you, coins: REWARD.loss };

// rand: injectable for tests; the real app calls create() with no arguments.
function create({ rand = Math.random } = {}) {
  const g = { score: 0, over: false, ms: BASE_MS, coins: 0 };
  const me = createPaddle(PAD_H, 1, "y");
  const cpu = createPaddle(PAD_H, 1, "y");
  const ri = (n) => Math.floor(rand() * n);
  let you = 0;
  let them = 0;
  let aim = 0; // where on its paddle the computer wants to meet the ball: -1, 0, +1
  let wait = 0;
  let b;

  // vx: toward whoever lost the last point (the player at the start).
  const serve = (vx) => {
    b = { ...MID, vx, vy: rand() < 0.5 ? -1 : 1 };
    wait = SERVE_TICKS;
  };
  serve(-1);

  const cpuStep = () => {
    if (b.vx <= 0 || b.x < REACT_X || rand() < SKIP) return;
    const target = b.y + aim - 1;
    if (target !== cpu.y) cpu.key(target > cpu.y ? "j" : "k");
  };

  const finish = () => {
    const r = matchResult(you, them);
    g.over = true;
    g.score = r.score;
    g.coins = r.coins;
    g.title = r.win ? "YOU WIN!" : "YOU LOSE";
    b = { ...MID, vx: 0, vy: 0 };
  };

  const point = (youScored) => {
    if (youScored) you++;
    else them++;
    g.score = you;
    g.ms = BASE_MS;
    if (you >= WIN || them >= WIN) finish();
    else serve(youScored ? 1 : -1);
  };

  g.tick = () => {
    if (g.over) return;
    if (wait > 0) return void wait--;
    cpuStep();
    let nx = b.x + b.vx;
    let ny = b.y + b.vy;
    if (ny < 0 || ny >= IH) (b.vy = -b.vy), (ny = b.y + b.vy);
    const pad = nx === PX ? me : nx === CX ? cpu : null;
    if (pad) {
      if (!pad.covers(ny)) return point(pad === cpu);
      b.vx = -b.vx;
      b.vy = ny - pad.y - 1; // top row sends it up, middle flat, bottom down
      nx = b.x; // lingers beside the paddle for a tick
      g.ms = Math.max(MIN_MS, g.ms - STEP_MS);
      if (pad === me) aim = ri(3) - 1;
    }
    b.x = nx;
    b.y = ny;
  };
  g.key = (k) => me.key(k);
  g.render = (grid) => {
    for (let i = 0; i < PAD_H; i++) {
      put(grid, "█", PX, me.y + i);
      put(grid, "█", CX, cpu.y + i);
    }
    put(grid, "o", b.x, b.y);
  };
  g.status = () => `PONG  you ${you}  cpu ${them}`;
  return g;
}

export default { id: "pong", name: "Pong", hint: ARROWS_HINT, create };
