// Grab treats, dodge bombs.
import { IW, IH } from "../config.js";
import { put } from "../screen.js";
import { rnd, hearts } from "../util.js";
import { ARROWS_HINT, createPaddle } from "./shared.js";

const BASE_MS = 110;

function create() {
  const g = { score: 0, over: false, ms: BASE_MS };
  const pad = createPaddle(6);
  let lives = 3;
  let items = [];

  g.tick = () => {
    for (const it of items) it.y++;
    items = items.filter((it) => {
      if (it.y === IH - 1 && pad.covers(it.x)) {
        if (it.bomb) lives--;
        else g.score++;
        return false;
      }
      return it.y < IH;
    });
    if (lives <= 0) return void (g.over = true);
    if (Math.random() < 0.35 + Math.min(0.2, g.score / 100)) items.push({ x: rnd(IW), y: 0, bomb: Math.random() < 0.25 });
    g.ms = Math.max(55, BASE_MS - g.score * 1.5);
  };
  g.key = (k) => pad.key(k);
  g.render = (grid) => {
    for (const it of items) put(grid, it.bomb ? "X" : "o", it.x, it.y);
    put(grid, "[====]", pad.x, IH - 1);
  };
  g.status = () => `CATCH  score ${g.score}  ${hearts(lives)}`;
  return g;
}

export default { id: "catch", name: "Catch", hint: ARROWS_HINT, create };
