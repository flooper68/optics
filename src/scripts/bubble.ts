// A soap bubble coloured from the thin-film table (src/lib/landing-film.ts). How the thickness varies over the bubble is
// a made-up pattern, thinner at the top; which colour each thickness has at each angle is computed.
import { AdditiveBlending, BackSide, FrontSide, LinearFilter, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { drawWhenSeen, reducedMotion } from './view';

const root = document.querySelector<HTMLElement>('[data-bubble]')!, canvas = root.querySelector('canvas')!;
const slider = root.querySelector<HTMLInputElement>('input')!, value = root.querySelector('output')!, play = root.querySelector<HTMLButtonElement>('[data-play]')!;
const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
const scene = new Scene(), camera = new PerspectiveCamera(32, 1, .1, 50), controls = new OrbitControls(camera, canvas);
camera.position.set(0, .3, 5.2);
controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
const film = await new TextureLoader().loadAsync('/landing/film.png');
film.colorSpace = SRGBColorSpace; film.minFilter = film.magFilter = LinearFilter; film.generateMipmaps = false;
const uniforms = { film: { value: film }, thickness: { value: +slider.value }, time: { value: 0 } };
const material = (side: typeof FrontSide | typeof BackSide, strength: number) => new ShaderMaterial({
  uniforms, side, transparent: true, depthWrite: false, blending: AdditiveBlending,
  vertexShader: 'varying vec3 place, normalW, eye; void main(){ place = position; vec4 w = modelMatrix * vec4(position, 1.0); normalW = normalize(mat3(modelMatrix) * normal); eye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform sampler2D film; uniform float thickness, time; varying vec3 place, normalW, eye;
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float swirl(vec3 p){ return noise(p) * 0.55 + noise(p * 2.1 + 3.1) * 0.28 + noise(p * 4.3 + 7.7) * 0.17; }
    void main(){
      vec3 p = normalize(place); float t = time * 0.05;
      vec3 q = p * vec3(1.3, 2.4, 1.3) + vec3(swirl(p * 1.6 + t), swirl(p * 1.6 + 5.2 - t), swirl(p * 1.6 + 9.1)) * 1.9;
      float d = thickness * clamp(1.0 - 0.7 * p.y + (swirl(q + vec3(0.0, t * 1.5, 0.0)) - 0.5) * 0.75, 0.02, 3.0);
      float c = abs(dot(normalize(normalW), normalize(eye)));
      vec3 colour = texture2D(film, vec2(d / 1000.0, 1.0 - (1.0 - c) / 0.95)).rgb;
      gl_FragColor = vec4(colour * ${strength.toFixed(2)} * mix(0.30, 1.0, pow(1.0 - c, 1.6)), 1.0);
      #include <colorspace_fragment>
    }`,
});
const shape = new SphereGeometry(1, 96, 64), left: Mesh[] = [];
for (const [x, y, z, r] of [[0, 0, 0, 1.12], [-1.3, 1.12, -.7, .3], [1.55, -.86, -.4, .24]]) for (const [side, strength] of [[BackSide, .22], [FrontSide, .8]] as const) {
  const m = new Mesh(shape, material(side, strength)); if (x < 0) left.push(m); m.position.set(x, y, z); m.scale.setScalar(r); m.renderOrder = side === BackSide ? 0 : 1; scene.add(m);
}
let playing = !reducedMotion();
const draw = drawWhenSeen({
  canvas, renderer, scene, camera, controls,
  // beside the text there is not always room for the bubble on the left
  resize(w) { for (const m of left) m.visible = w >= 740 || innerWidth <= 900; camera.fov = camera.aspect < 1.1 ? 32 * 1.1 / camera.aspect : 32; },
  frame(dt) { if (playing) uniforms.time.value += dt; return playing; },
});
const show = () => { uniforms.thickness.value = +slider.value; value.textContent = `${slider.value} nm`; draw(); };
const label = () => { play.textContent = playing ? 'Pause' : 'Play'; };
slider.addEventListener('input', show);
play.addEventListener('click', () => { playing = !playing; label(); draw(); });
label(); show();
root.dataset.bubble = 'live';
