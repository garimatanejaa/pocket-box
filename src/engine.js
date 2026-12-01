// Scene loop. A scene is anything with:
//   ms        tick interval (read every tick, so it may change)
//   tick()    advance time
//   key(k)    handle one key
//   render()  -> character grid
//   footer()  -> [line1, line2]
//   pause()?  pause from outside (optional)
import { frame } from "./screen.js";

export function createEngine({ write, statusLines, theme = () => "nokia" }) {
  let scene = null;
  let timer = null;

  const draw = () => scene && write(frame(scene.render(), scene.footer(), statusLines(), theme()));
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
      scene.key(k);
      draw();
    },
    pause: () => scene?.pause?.(),
    stop: () => clearTimeout(timer),
  };
}
