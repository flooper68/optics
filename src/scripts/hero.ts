// The hero: the electric field of a light beam crossing a glass grating, drawn as a surface. The field comes from the
// site's 1D grating solver (src/lib/landing-field.ts), recomputed when a slider moves. 1 unit = 1 µm.
import {
  BoxGeometry, DataTexture, DoubleSide, EdgesGeometry, FloatType, Group, LinearFilter, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, RGFormat, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HERO, HERO_BOUNDS, HERO_GRID, type HeroField } from '../lib/landing-field';
import { spectral } from '../lib/landing-colour';
import FieldWorker from '../lib/landing-field.worker?worker';
import { drawWhenSeen, reducedMotion } from './view';

const root = document.querySelector<HTMLElement>('[data-hero]')!;
const find = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
const canvas = find<HTMLCanvasElement>('canvas'), wavelength = find<HTMLInputElement>('[name=wavelength]'), angle = find<HTMLInputElement>('[name=angle]'), play = find<HTMLButtonElement>('[data-play]');
const NM = 1e-3, HEIGHT = .62, SECONDS_PER_PERIOD = .9;
const size = { x: (HERO_BOUNDS.xMax - HERO_BOUNDS.xMin) * NM, z: (HERO_BOUNDS.zMax - HERO_BOUNDS.zMin) * NM }, middle = (HERO_BOUNDS.zMax + HERO_BOUNDS.zMin) / 2 * NM;

const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
const scene = new Scene(), camera = new PerspectiveCamera(30, 1, .1, 200);
const target = new Vector3(0, 0, 1.6), from = new Vector3(8.5, 12.5, 18.5).sub(target);
const controls = new OrbitControls(camera, canvas);
controls.target.copy(target); controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
controls.minPolarAngle = .25; controls.maxPolarAngle = 1.4;

const texture = new DataTexture(new Float32Array(HERO_GRID.width * HERO_GRID.height * 2), HERO_GRID.width, HERO_GRID.height, RGFormat, FloatType);
if (renderer.extensions.has('OES_texture_float_linear')) texture.minFilter = texture.magFilter = LinearFilter;
const uniforms = { field: { value: texture }, phase: { value: 0 }, colour: { value: new Vector3() }, height: { value: HEIGHT }, step: { value: new Vector3(1 / HERO_GRID.width, 1 / HERO_GRID.height, 0) }, cell: { value: new Vector3(size.x / HERO_GRID.width, size.z / HERO_GRID.height, 0) } };
const surface = new Mesh(new PlaneGeometry(size.x, size.z, HERO_GRID.width - 1, HERO_GRID.height - 1), new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: DoubleSide,
  vertexShader: `uniform sampler2D field; uniform float phase, height; uniform vec3 step, cell; varying vec3 vNormalW, vEye; varying float vWave, vSize; varying vec2 vPlace;
    float wave(vec2 p){ vec2 f = texture2D(field, p).rg; return f.x * cos(phase) + f.y * sin(phase); }
    void main(){
      vec2 p = vec2(uv.x, 1.0 - uv.y); vPlace = p;
      vec2 f = texture2D(field, p).rg; vSize = length(f); vWave = wave(p);
      float dx = (wave(p + step.xz) - wave(p - step.xz)) * height / (2.0 * cell.x), dz = (wave(p + step.zy) - wave(p - step.zy)) * height / (2.0 * cell.y);
      vec4 world = modelMatrix * vec4(position + vec3(0.0, 0.0, vWave * height), 1.0);
      vNormalW = normalize(vec3(-dx, 1.0, -dz)); vEye = cameraPosition - world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `uniform vec3 colour; varying vec3 vNormalW, vEye; varying float vWave, vSize; varying vec2 vPlace;
    void main(){
      vec3 n = normalize(vNormalW), e = normalize(vEye), l = normalize(vec3(-0.5, 0.8, -0.35));
      if (dot(n, e) < 0.0) n = -n;
      float crest = 0.5 + 0.5 * vWave / max(vSize, 0.05), light = 0.35 + 0.65 * max(dot(n, l), 0.0);
      float shine = pow(max(dot(n, normalize(l + e)), 0.0), 60.0);
      vec3 c = mix(colour * 0.10, colour, smoothstep(0.05, 0.95, crest)) * light * 1.5 + vec3(0.75) * shine * smoothstep(0.05, 0.4, vSize);
      vec2 edge = smoothstep(vec2(0.0), vec2(0.10, 0.07), vPlace) * smoothstep(vec2(0.0), vec2(0.10, 0.07), 1.0 - vPlace);
      gl_FragColor = vec4(c, clamp(vSize * 2.6 - 0.05, 0.0, 0.97) * edge.x * edge.y);
      #include <colorspace_fragment>
    }`,
}));
surface.rotation.x = -Math.PI / 2; surface.position.z = middle; surface.renderOrder = 2;

/** Glass: a base that continues out of the picture, with one ridge per period. */
const glass = new Group();
const TOP = .85, tint = new MeshBasicMaterial({ color: '#7fd4ee', transparent: true, opacity: .05, depthWrite: false, side: DoubleSide }), line = new LineBasicMaterial({ color: '#a9e6f8', transparent: true, opacity: .42 });
const block = (w: number, d: number, x: number, z: number) => {
  const shape = new BoxGeometry(w, 2 * TOP, d), body = new Mesh(shape, tint), rim = new LineSegments(new EdgesGeometry(shape), line);
  body.position.set(x, 0, z); rim.position.copy(body.position); body.renderOrder = 1; rim.renderOrder = 3; glass.add(body, rim);
};
const depth = HERO.thickness * NM, end = HERO_BOUNDS.zMax * NM, period = HERO.period * NM;
block(size.x, end - depth, 0, (end + depth) / 2);
for (let x = -Math.floor(size.x / 2 / period); x <= size.x / 2 / period; x++) block(period * HERO.fill, depth, x * period, depth / 2);

/** The table: one dot per micrometre. */
const table = new Mesh(new PlaneGeometry(90, 90), new ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 place; void main(){ place = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 place; void main(){ vec2 g = fract(place) - 0.5; float d = length(g), w = fwidth(d) + 1e-4;
    gl_FragColor = vec4(0.55, 0.78, 0.88, (1.0 - smoothstep(0.075 - w, 0.075 + w, d)) * 0.34 * (1.0 - smoothstep(7.0, 32.0, length(place)))); }`,
}));
table.rotation.x = -Math.PI / 2; table.position.y = -1.6;
scene.add(table, glass, surface);

let playing = !reducedMotion(), ready = false, moved = false;
const draw = drawWhenSeen({
  canvas, renderer, scene, camera, controls,
  resize(w, h) {
    // on a phone the view sits between the text and the controls
    const wide = w > 900, top = canvas.getBoundingClientRect().top, gap = (find('.hero-copy').getBoundingClientRect().bottom + find('.bench').getBoundingClientRect().top) / 2 - top;
    const back = wide ? Math.max(1.08, 1.85 / camera.aspect) : .62 + .62 / camera.aspect;
    if (!moved) camera.position.copy(target).addScaledVector(from, back);
    camera.setViewOffset(w, h, wide ? -Math.min(.235 * w, 340) : 0, wide ? .035 * h : h / 2 - gap, w, h);
  },
  frame(dt) {
    if (playing) uniforms.phase.value = (uniforms.phase.value + dt * 2 * Math.PI / SECONDS_PER_PERIOD * HERO.wavelength / +wavelength.value) % (2 * Math.PI);
    return playing && ready;
  },
});
controls.addEventListener('start', () => { moved = true; });

const worker = new FieldWorker();
let busy = false, waiting = false;
const percent = (v: number) => `${(100 * v).toFixed(v < .0995 ? 1 : 0)}%`;
function ask() {
  find('[data-wavelength]').textContent = `${wavelength.value} nm`;
  find('[data-angle]').textContent = `${angle.value.replace('-', '−')}°`;
  root.style.setProperty('--light', `rgb(${spectral(+wavelength.value).map(v => Math.round(255 * v ** (1 / 2.2))).join(' ')})`);
  if (busy) { waiting = true; return; }
  busy = true;
  worker.postMessage({ ...HERO, wavelength: +wavelength.value, angle: +angle.value });
}
worker.onmessage = ({ data }: MessageEvent<HeroField & { error?: string }>) => {
  busy = false;
  if (waiting) { waiting = false; ask(); }
  if (data.error) { find('[data-orders]').textContent = data.error; return; }
  texture.image.data!.set(data.field); texture.needsUpdate = true;
  uniforms.colour.value.set(...spectral(data.wavelength));
  find('[data-orders]').innerHTML = data.orders.filter(o => Math.abs(o.order) <= 2).map(o => `<li><b>${o.order > 0 ? '+' : ''}${String(o.order).replace('-', '−')}</b><span>${percent(o.share)}</span></li>`).join('');
  find('[data-reflection]').textContent = percent(data.reflection);
  find('[data-rest]').textContent = percent(data.orders.filter(o => Math.abs(o.order) > 2).reduce((sum, o) => sum + o.share, 0));
  if (!ready) { ready = true; root.dataset.hero = 'live'; }
  draw();
};
wavelength.addEventListener('input', ask); angle.addEventListener('input', ask);
const label = () => { play.textContent = playing ? 'Pause' : 'Play'; };
play.addEventListener('click', () => { playing = !playing; label(); draw(); });
label(); ask();
