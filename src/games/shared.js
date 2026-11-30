// Building blocks shared by more than one game.
import { IW } from "../config.js";
import { dirOf } from "../keys.js";
import { clamp } from "../util.js";

export const ARROWS_HINT = "arrows/wasd move  p pause  q back";

// Horizontal paddle along the bottom row (catch, bricks).
export function createPaddle(width, step = 3) {
  return {
    x: (IW - width) >> 1,
    width,
    key(k) {
      const v = dirOf(k);
      if (v && v[0]) this.x = clamp(this.x + v[0] * step, 0, IW - width);
    },
    covers(x, slack = 0) {
      return x >= this.x - slack && x < this.x + width + slack;
    },
  };
}
