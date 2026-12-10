import { captureModel, Engine, pageBackground, Sound, View } from "./vendor/swarm";

/**
 * Capture only what Leto displays in its fixed desktop viewport. Window scroll
 * positions and the original DOM stay live underneath the modal.
 * @param {HTMLElement} desktop
 * @param {HTMLElement} mount
 * @param {(done: number, total: number) => void} onProgress
 * @param {(error: unknown) => void} onError
 */
export function startRebuild(desktop, mount, onProgress, onError) {
  const viewport = { ox: 0, oy: 0, sx: 0, sy: 0, vw: innerWidth, vh: innerHeight };
  const env = {
    desktop,
    isRoot: true,
    scroller: document.scrollingElement,
    pageBg: pageBackground(),
    geom: () => viewport,
    scrollWidth: () => viewport.vw,
    scrollHeight: () => viewport.vh,
  };
  const model = captureModel(env, null);
  const view = new View(env, mount);
  view.mount(model);
  view.bg.classList.add("on");
  view.intro.classList.add("on");

  const engine = new Engine(view);
  engine.setModel(model);
  const sound = new Sound();
  engine.sfx = sound;
  engine.onStart = () => view.intro.classList.add("gone");
  engine.onComplete = () => sound.finale();

  let frameId;
  let last = performance.now();
  const startAt = last + 600;
  let reported = -1;
  function frame(now) {
    try {
      if (now >= startAt && !engine.started) engine.start();
      engine.step(Math.min((now - last) / 1000, 0.05));
      last = now;
      view.render(engine);
      if (reported !== engine.doneCount) {
        reported = engine.doneCount;
        onProgress(reported, model.tasks.length);
      }
      frameId = requestAnimationFrame(frame);
    } catch (error) {
      onError(error);
    }
  }
  frameId = requestAnimationFrame(frame);

  const move = (event) => { engine.mouse = { x: event.clientX, y: event.clientY }; };
  const leave = () => { engine.mouse = null; };
  window.addEventListener("pointermove", move, { passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  return {
    setSpeed(speed) {
      engine.speed = speed;
    },
    setSound(enabled) {
      if (enabled && !sound.init()) return false;
      sound.setOn(enabled);
      return enabled;
    },
    stop() {
      cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      sound.close();
      view.host.remove();
    },
  };
}
