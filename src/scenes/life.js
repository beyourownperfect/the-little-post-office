import * as T from 'three';

const ASSETS = `${import.meta.env.BASE_URL}desk/`;

/**
 * Everything a 3D scene must give back when it leaves the screen: its canvas, listeners, timers,
 * drawing loop and graphics memory. Phones allow only a few live 3D canvases, so this matters.
 */
export function createLife(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-canvas';
  const gone = new AbortController();
  const timers = new Set();
  const kept = new Set();
  const loader = new T.TextureLoader();
  let renderer = null;
  let frame = 0;
  let onResize = () => {};
  const watcher = new ResizeObserver(() => onResize());

  const life = {
    canvas,
    dead: false,
    /** Throws when the browser cannot draw 3D, so that the caller can show another way. */
    renderer() {
      renderer = new T.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      host.append(canvas);
      watcher.observe(host);
      return renderer;
    },
    size: () => [Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)],
    onResize(callback) {
      onResize = callback;
    },
    on(target, type, callback) {
      target.addEventListener(type, callback, { signal: gone.signal });
    },
    later(callback, delay) {
      const id = setTimeout(() => {
        timers.delete(id);
        callback();
      }, delay);
      timers.add(id);
      return id;
    },
    cancel(id) {
      clearTimeout(id);
      timers.delete(id);
    },
    keep(thing) {
      kept.add(thing);
      return thing;
    },
    load: (name, isColour) =>
      new Promise((resolve, reject) => {
        loader.load(
          ASSETS + name,
          (texture) => {
            if (isColour) texture.encoding = T.sRGBEncoding;
            texture.anisotropy = 8;
            kept.add(texture);
            resolve(texture);
          },
          undefined,
          () => reject(new Error(`Could not load ${name}`)),
        );
      }),
    run(draw) {
      if (life.dead) return;
      const next = (time) => {
        frame = requestAnimationFrame(next);
        draw(time);
      };
      frame = requestAnimationFrame(next);
    },
    end() {
      if (life.dead) return;
      life.dead = true;
      cancelAnimationFrame(frame);
      gone.abort();
      watcher.disconnect();
      timers.forEach(clearTimeout);
      kept.forEach((thing) => thing.dispose());
      if (renderer) {
        renderer.dispose();
        // Frees every buffer and texture at once instead of waiting for the browser to notice
        renderer.forceContextLoss();
      }
      canvas.remove();
    },
  };
  return life;
}
