// Scene loop. A scene is anything with:
//   ms        tick interval (read every tick, so it may change)
//   tick()    advance time
//   key(k)    handle one key
//   render()  -> character grid
//   footer()  -> [line1, line2]
//   pause()?  pause from outside (optional)
import { frame } from "./screen.js";
import { stamp } from "./alerts.js";

export function createEngine({ write, statusLines, theme = () => "nokia", overlay = () => null }) {
  let scene = null;
  let timer = null;

  let n = 0;
  // overlay(): null, or { lines(n), flash, key(k) }: a banner over the scene that swallows keys.
  const draw = () => {
    if (!scene) return;
    const o = overlay();
    const g = scene.render();
    if (o) {
      n++;
      stamp(g, o.lines(n));
    }
    write(frame(g, scene.footer(), statusLines(), theme(), !!o?.flash && n % 2 === 0));
  };
  const schedule = () => {
    timer = setTimeout(() => {
      scene.tick();
      draw();
      schedule();
    }, scene.ms);
  };

  return {
    draw,
    go(next) {
      scene = next;
      clearTimeout(timer);
      schedule();
      draw();
    },
    key(k) {
      const o = overlay();
      if (o) o.key(k);
      else scene.key(k);
      draw();
    },
    pause: () => scene?.pause?.(),
    stop: () => clearTimeout(timer),
  };
}
