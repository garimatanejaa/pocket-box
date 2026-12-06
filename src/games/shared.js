// Building blocks shared by more than one game.
import { IW, IH } from "../config.js";
import { dirOf } from "../keys.js";
import { clamp } from "../util.js";

export const ARROWS_HINT = "arrows/wasd move  p pause  q back";

// Paddle along one edge, centred at the start: catch, bricks (axis "x", along the bottom row)
// and pong (axis "y", along a side column). It exposes `x` or `y` (its first cell) and moves
// only on keys of its own axis.
export function createPaddle(width, step = 3, axis = "x") {
  const i = axis === "y" ? 1 : 0;
  const max = (i ? IH : IW) - width;
  return {
    [axis]: max >> 1,
    width,
    key(k) {
      const v = dirOf(k);
      if (v && v[i]) this[axis] = clamp(this[axis] + v[i] * step, 0, max);
    },
    covers(p, slack = 0) {
      return p >= this[axis] - slack && p < this[axis] + width + slack;
    },
  };
}
