// Flap through the gaps.
import { IW, IH } from "../config.js";
import { put, center } from "../screen.js";
import { dirName } from "../keys.js";
import { rnd } from "../util.js";

const BIRD_X = 6;
const GRAVITY = 0.15;
const FLAP = -0.7;
const MAX_FALL = 0.7;
const GAP = 4;
const PIPE_W = 2;
const SPACING = 13;
const BASE_MS = 85;

function create() {
  const g = { score: 0, over: false, ms: BASE_MS };
  let y = IH / 2;
  let vy = 0;
  let started = false;
  let pipes = [];
  let sinceSpawn = SPACING;

  const hitsPipe = (row) =>
    pipes.some((p) => BIRD_X >= p.x && BIRD_X < p.x + PIPE_W && (row < p.gap || row >= p.gap + GAP));

  g.tick = () => {
    if (!started) return;
    vy = Math.min(MAX_FALL, vy + GRAVITY);
    y += vy;
    if (y < 0) (y = 0), (vy = 0); // bump the ceiling, don't die on it
    for (const p of pipes) {
      p.x--;
      if (!p.passed && p.x + PIPE_W <= BIRD_X) (p.passed = true), g.score++;
    }
    pipes = pipes.filter((p) => p.x + PIPE_W > 0);
    if (++sinceSpawn >= SPACING) {
      pipes.push({ x: IW, gap: 1 + rnd(IH - GAP - 1), passed: false });
      sinceSpawn = 0;
    }
    const row = Math.round(y);
    if (row >= IH || hitsPipe(row)) g.over = true;
    g.ms = Math.max(50, BASE_MS - g.score * 2);
  };
  g.key = (k) => {
    if (dirName(k) !== "up" && k !== " ") return;
    started = true;
    vy = FLAP;
  };
  g.render = (grid) => {
    for (const p of pipes)
      for (let r = 0; r < IH; r++) if (r < p.gap || r >= p.gap + GAP) put(grid, "█".repeat(PIPE_W), p.x, r);
    // Body "o" sits on BIRD_X (the hitbox); wings flick up while rising.
    put(grid, g.over ? "xo<" : vy < 0 ? "^o>" : "=o>", BIRD_X - 1, Math.round(y));
    if (!started) center(grid, "press up to flap", IH - 2);
  };
  g.status = () => `FLAPPY  score ${g.score}`;
  return g;
}

export default { id: "flappy", name: "Flappy", hint: "up/space flap  p pause  q back", pauseKeys: ["p"], create };
