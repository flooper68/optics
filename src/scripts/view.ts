import type { Camera, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Draws a scene only while it is on screen and something changes. `frame` returns true to keep going. */
export function drawWhenSeen({ canvas, renderer, scene, camera, controls, resize, frame }: {
  canvas: HTMLCanvasElement; renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; controls: OrbitControls;
  resize(width: number, height: number): void; frame(dt: number): boolean;
}) {
  let request = 0, last = 0, visible = false;
  const draw = () => { if (!request && visible && !document.hidden) { last = 0; request = requestAnimationFrame(tick); } };
  function tick(now: number) {
    request = 0;
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    const more = frame(dt), moving = controls.update();
    renderer.render(scene, camera as Camera);
    if ((more || moving) && visible && !document.hidden) request = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; resize(w, h); camera.updateProjectionMatrix(); draw();
  }).observe(canvas);
  new IntersectionObserver(entries => { visible = entries.at(-1)!.isIntersecting; draw(); }, { rootMargin: '100px' }).observe(canvas);
  document.addEventListener('visibilitychange', draw);
  controls.addEventListener('change', draw);
  // one finger still scrolls the page up and down; sideways turns the view
  canvas.style.touchAction = 'pan-y';
  return draw;
}
