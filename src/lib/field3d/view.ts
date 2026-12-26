/** Draws a stored field in space: a glow, a cut with a heat map, the metal, and the current as light in the wire.
 * Every picture depends only on its settings, so the page and the film show the same thing. */
import * as THREE from 'three';
import { around, levelAt, read, strength, wayAt, type Flow, type Point, type Recording } from './recording';
import { createExtras } from './extras';

export interface Shot {
  time: number;
  /** 0: first quantity, 1: second; between them the two are mixed. */ quantity: number;
  /** Camera in mm; z points up. */ eye: Point; target: Point; /** Vertical angle of view in degrees. */ angle: number;
  /** What lies beyond the cut on this side is taken away. 'y': the front half; 'z': the upper half. */ cut: 'y' | 'z'; /** Place of the cut in mm. */ at: number;
  /** 0 to 1: strength of the glow, of the heat map on the cut, and of the metal that the cut took away. */ glow: number; face: number; ghost: number;
  /** Colour scale. Without it, the steps of the recording. With it, a quantity whose steps grow in equal factors is counted evenly from 0 to this value, one for each quantity. */ even?: [number, number];
  /** 0 to 1: size of the arrows that show the direction of the field, and the place of their plane if it is not the cut. */ arrows?: number; plane?: number;
  /** 0 to 1: the arrows of force and torque, the light that runs along the current in solid metal, and how clear that metal is. */ push?: number; light?: number; clear?: number;
}
type RGB = [number, number, number];
export const RAMPS: [RGB[], RGB[]] = [[[13, 20, 22], [58, 28, 60], [176, 52, 66], [242, 140, 52], [255, 240, 190]], [[13, 20, 22], [20, 48, 88], [38, 116, 206], [96, 206, 232], [232, 255, 246]]];
export const rampColor = (ramp: RGB[], v: number) => { const s = Math.max(0, Math.min(.99999, v)) * (ramp.length - 1), i = Math.floor(s); return ramp[i].map((c, k) => Math.round(c + (ramp[i + 1][k] - c) * (s - i))) as RGB; };
/** Colour of the current, unlike the two scales and the sources. */
export const CURRENT: RGB = [120, 255, 170];
/** Distance between two streaks of light in mm, places along a wire at which the current is taken, and the most bars that a picture can hold. */
const GAP = 9, SPOTS = 256, BARS = 12, JOINTS = 16;
const lengths = (path: Point[]) => path.reduce((out, p, i) => { if (i) out.push(out[i - 1] + Math.hypot(...p.map((v, k) => v - path[i - 1][k]))); return out; }, [0]);

const vertex = `out vec2 v; void main() { v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }`;
const fragment = `precision highp float; precision highp sampler3D; in vec2 v; out vec4 color;
const int SPOTS = ${SPOTS}; const float GAP = ${GAP.toFixed(1)}; uniform vec4 joint[${JOINTS}]; uniform int joints; uniform sampler2D line; uniform vec3 current; uniform float wire; uniform bool cuts;
uniform vec4 span, bar[24]; uniform float pixel, wall; uniform int bars; uniform vec3 mirror; uniform sampler2D scene, depth, places, ramp; uniform sampler3D a0, a1, b0, b1; uniform float ka, kb, mixq, dense, glow, face, cut, far, near, seed; uniform vec3 eye, right, up, ahead, low, high; uniform vec2 lens; uniform int axis;
float at(int row, float s) { float u = clamp(s, 0., 1.) * 2047.; int i = int(u); return mix(texelFetch(places, ivec2(i, row), 0).r, texelFetch(places, ivec2(min(i + 1, 2047), row), 0).r, fract(u)); }
vec2 field(vec3 p) { vec3 q = mix(p, abs(p), mirror), start = mix(low, vec3(0.), mirror); q = (q - start) / (high - start); vec3 s = vec3(at(0, q.x), at(1, q.y), at(2, q.z)); return vec2(mix(texture(a0, s).r, texture(a1, s).r, ka), mix(texture(b0, s).r, texture(b1, s).r, kb)); }
vec3 tint(float x, float row) { return texture(ramp, vec2(clamp(x, 0., 1.) * .996 + .002, row)).rgb; }
/** Colour in rgb and how strongly it shows in a. */
vec4 look(vec3 p) { vec2 f = field(p); if (span.x > 0.) f.x = (exp(f.x * span.x) - 1.) * span.y; if (span.z > 0.) f.y = (exp(f.y * span.z) - 1.) * span.w; vec3 c = mix(tint(f.x, .25), tint(f.y, .75), mixq); return vec4(c, mix(f.x, f.y, mixq)); }
/** Fades out toward the end of the stored space, with round corners, or just before the round wall. */
float edge(vec3 p) { if (wall > 0.) return 1. - smoothstep(wall * .95, wall * .985, length(p.xy)); vec3 m = (p - (low + high) * .5) / (high - low) * 2.; m *= m; m *= m; return 1. - smoothstep(.1, .85, m.x + m.y + m.z); }
/** How much of a pixel of this size the cut metal covers. Each bar has two entries: start with radius, and end with the axis whose cut leaves it whole. */
float metal(vec3 p, float size) { float most = 0.; for (int i = 0; i < bars; i++) { vec4 a = bar[2 * i], b = bar[2 * i + 1]; if (int(b.w) == axis) continue; vec3 d = b.xyz - a.xyz; float l = length(d); d /= l; float t = dot(p - a.xyz, d), r = length(p - a.xyz - d * t); float gap = max(r - a.w, max(-t, t - l) - .04); most = max(most, clamp(.5 - gap / size, 0., 1.)); } return most; }
/** Lays the heat map of the cut at the distance t behind what has been drawn so far. */
void paint(float t, vec3 dir, inout vec3 sum, inout float left) { vec3 p = eye + dir * t; vec4 c = look(p); float a = face * smoothstep(.02, .45, c.a) * edge(p) * .92, m = metal(p, t * pixel) * min(1., face * 4.); c.rgb = mix(c.rgb * a, vec3(.6, .66, .69), m); a = mix(a, 1., m); sum += left * c.rgb; left *= 1. - a; }
/** Light of the current. joint lists the corners of all lines with their distance from the start, which is 0 where a line begins. line holds, for each place along it, the current with its sign, and where the charge that is there now has started. */
vec3 shine(float off, float s, float size, int row) {
  float u = s / size * float(SPOTS - 1); int i = int(clamp(u, 0., float(SPOTS - 2))); vec2 l = mix(texelFetch(line, ivec2(i, row), 0).rg, texelFetch(line, ivec2(i + 1, row), 0).rg, clamp(u - float(i), 0., 1.));
  // Each streak has a bright head and a tail behind it, so it shows the direction even in a still picture.
  float amp = sqrt(min(1., abs(l.r))) * smoothstep(.002, .03, abs(l.r)), k = fract(l.g / GAP); k = l.r > 0. ? k : 1. - k; float streak = k * k * (1. - smoothstep(.88, 1., k)) * 1.35;
  float core = exp(-off * off * 3.5), round = exp(-off * off * .5) * (1. - smoothstep(2.2, 3.4, off)), ends = smoothstep(0., .8, min(s, size - s));
  return amp * ends * (current * (core * (.6 + .5 * streak) + round * (.08 + .4 * streak)) + vec3(core * streak * .7));
}
vec3 wires(vec3 dir, float stop) {
  vec3 sum = vec3(0.); int row = 0; float near = 1e6, s = 0.;
  for (int i = 1; i <= joints; i++) {
    if (i == joints || joint[i].w == 0.) { if (near < 3.4) sum += shine(near, s, joint[i - 1].w, row); near = 1e6; row++; continue; }
    vec3 a = joint[i - 1].xyz, d = joint[i].xyz - a, w = eye - a; float l = length(d); d /= l; float b = dot(dir, d), t = clamp((dot(w, d) - b * dot(w, dir)) / max(1e-4, 1. - b * b), 0., l); vec3 q = a + d * t;
    float far = dot(q - eye, dir), off = length(eye + dir * far - q) / wire; if (far > stop + wire * 1.6 || (cuts && (axis == 1 ? q.y < cut - .01 : q.z > cut + .01))) continue; if (off < near) { near = off; s = joint[i - 1].w + t; }
  }
  return sum;
}
void main() {
  vec4 base = texture(scene, v * .5 + .5); float d = texture(depth, v * .5 + .5).r; float z = near * far / (far - d * (far - near)); vec3 dir = normalize(ahead + right * v.x * lens.x + up * v.y * lens.y); float stop = d >= 1. ? 1e6 : z / dot(dir, ahead);
  vec3 inv = 1. / dir, t0 = (low - eye) * inv, t1 = (high - eye) * inv, mn = min(t0, t1), mx = max(t0, t1); float s = max(max(mn.x, max(mn.y, mn.z)), 0.), e = min(min(mx.x, min(mx.y, mx.z)), stop);
  // Only what lies behind the cut stays: y > cut, or z < cut.
  float n = axis == 1 ? dir.y : -dir.z, o = axis == 1 ? eye.y - cut : cut - eye.z; float hit = -1., back = -1.; if (abs(n) > 1e-6) { float t = -o / n; if (n > 0.) { if (t > s) { hit = t; s = t; } } else { if (t > s && t < e) back = t; e = min(e, t); } } else if (o < 0.) e = -1.;
  vec3 sum = vec3(0.); float left = 1.;
  // At the edge of cut metal its depth can lie a hair before the cut. Without the tolerance, dark dots appear there.
  if (e > s || (hit > 0. && e > s - .1 / abs(n))) {
    if (hit > 0. && face > 0.) paint(hit, dir, sum, left);
    if (glow > 0. && left > .01 && e > s) { const float N = 150.; float h = (e - s) / N, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + seed) * 43758.5453);
      for (float i = 0.; i < N; i++) { vec3 p = eye + dir * (s + (i + j) * h); vec4 c = look(p); float x = smoothstep(.16, 1., c.a); float a = 1. - exp(-glow * dense * .5 * x * x * edge(p) * h); sum += left * a * c.rgb * 1.15; left *= 1. - a; if (left < .01) break; } }
    // Seen from behind, the cut lies at the end of the ray.
    if (back > 0. && face > 0.) paint(back, dir, sum, left);
  }
  // The light comes last, so that the field does not cover it.
  color = vec4(sum + left * base.rgb + wires(dir, stop), 1.);
}`;

export function createView(canvas: HTMLCanvasElement, rec: Recording, { still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: still }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = true;
  const target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const box = { low: new THREE.Vector3(...[rec.x, rec.y, rec.z].map((list, a) => rec.mirror[a] ? -list.at(-1)! : list[0])), high: new THREE.Vector3(rec.x.at(-1)!, rec.y.at(-1)!, rec.z.at(-1)!) };
  // How far the camera sees, and how much a mm of a field covers. Both were chosen for a picture of some 50 mm.
  const extent = Math.max(...box.high.clone().sub(box.low).toArray()), reach = Math.max(400, 5 * extent), near = reach / 400, dense = Math.min(1, 80 / extent);
  // Where only metal holds the field, the thinnest side of the metal counts.
  const packed = 60 / Math.min(60, ...(rec.scene.solids ?? []).map(s => 'block' in s ? Math.min(...s.block.to.map((v, a) => v - s.block.from[a])) * 2 : s.ball.radius * 2));
  // Where each place in space lies among the stored cells, because their spacing changes.
  const N = 2048, places = new Float32Array(N * 3); [rec.x, rec.y, rec.z].forEach((list, row) => { const from = rec.mirror[row] ? 0 : list[0], to = list.at(-1)!; for (let i = 0; i < N; i++) { const [a, b, k] = around(list, from + (to - from) * i / (N - 1)); places[row * N + i] = (a + (b - a) * k + .5) / list.length; } });
  const placesMap = new THREE.DataTexture(places, N, 3, THREE.RedFormat, THREE.FloatType); placesMap.needsUpdate = true;
  const colors = new Uint8Array(256 * 2 * 4); RAMPS.forEach((r, row) => { for (let i = 0; i < 256; i++) colors.set([...rampColor(r, i / 255), 255], (row * 256 + i) * 4); }); const ramp = new THREE.DataTexture(colors, 256, 2); ramp.minFilter = THREE.LinearFilter; ramp.magFilter = THREE.LinearFilter; ramp.needsUpdate = true;
  const maps = rec.frames.map(() => [0, 1].map(() => { const t = new THREE.Data3DTexture(new Uint8Array(rec.x.length * rec.y.length * rec.z.length), rec.x.length, rec.y.length, rec.z.length); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return { t, frame: -1 }; }));
  /** Puts a stored moment into one of two textures and leaves the other one alone. */
  const show = (q: number, frame: number, keep: number) => { let slot = maps[q].find(s => s.frame === frame); if (!slot) { slot = maps[q].find(s => s.frame !== keep) ?? maps[q][0]; slot.t.image.data = rec.frames[q][frame] as never; slot.t.needsUpdate = true; slot.frame = frame; } return slot.t; };
  const u = { scene: { value: target.texture }, depth: { value: target.depthTexture }, places: { value: placesMap }, ramp: { value: ramp }, a0: { value: maps[0][0].t }, a1: { value: maps[0][1].t }, b0: { value: (maps[1] ?? maps[0])[0].t }, b1: { value: (maps[1] ?? maps[0])[1].t }, ka: { value: 0 }, kb: { value: 0 }, mixq: { value: 0 }, glow: { value: 1 }, face: { value: 1 }, cut: { value: 0 }, dense: { value: dense }, near: { value: near }, far: { value: reach }, seed: { value: 0 }, eye: { value: new THREE.Vector3() }, right: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3() }, ahead: { value: new THREE.Vector3() }, low: { value: box.low }, high: { value: box.high }, lens: { value: new THREE.Vector2() }, span: { value: new THREE.Vector4() }, axis: { value: 1 }, pixel: { value: 1 }, wall: { value: 0 }, mirror: { value: new THREE.Vector3(...rec.mirror.map(Number)) }, joint: { value: Array.from({ length: JOINTS }, () => new THREE.Vector4()) }, joints: { value: 0 }, line: { value: null as THREE.Texture | null }, current: { value: new THREE.Vector3(...CURRENT.map(v => v / 255)) }, wire: { value: 1 }, cuts: { value: false }, bars: { value: 0 }, bar: { value: Array.from({ length: BARS * 2 }, () => new THREE.Vector4()) } };
  const screen = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms: u, depthTest: false, depthWrite: false })); quad.frustumCulled = false; screen.add(quad);

  // The metal. Its surfaces are a little thicker than in the calculation, so that they can be seen from the side.
  const scene = new THREE.Scene(); const paint = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace); scene.background = paint(0x0d1416); const plane = new THREE.Plane(), camera = new THREE.PerspectiveCamera(35, 1, near, reach); camera.up.set(0, 0, 1); renderer.localClippingEnabled = true;
  scene.add(new THREE.HemisphereLight(0xdcecf2, 0x27353b, 1.5)); const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-30, -50, 70); scene.add(sun);
  const metal = new THREE.MeshStandardMaterial({ color: paint(0xa9b6bc), metalness: .35, roughness: .42, clippingPlanes: [plane], side: THREE.DoubleSide }), wires = metal.clone(), ghost = new THREE.MeshBasicMaterial({ color: paint(0x9fb3bb), transparent: true, opacity: .12, depthWrite: false, clippingPlanes: [plane.clone()] }), solid = new THREE.Group(), pale = new THREE.Group();
  const sc = rec.scene, up = new THREE.Vector3(0, 1, 0), shells: THREE.Material[] = [];
  if (sc.bars.length > BARS) throw new Error(`A picture can hold ${BARS} bars.`);
  for (const b of sc.bars) {
    const from = new THREE.Vector3(...b.from), to = new THREE.Vector3(...b.to), way = to.clone().sub(from), middle = from.clone().add(to).multiplyScalar(.5), round = b.radius > 2 ? 96 : 24;
    const put = (shape: THREE.BufferGeometry, at: THREE.Vector3, group: THREE.Group, material: THREE.Material) => { const m = new THREE.Mesh(shape, material); m.position.copy(at); m.quaternion.setFromUnitVectors(up, way.clone().normalize()); group.add(m); };
    if (b.shell) { u.wall.value = b.radius; const faint = new THREE.MeshBasicMaterial({ color: paint(0x9fb3bb), transparent: true, opacity: .07, depthWrite: false, side: THREE.DoubleSide }); shells.push(faint); const wall = new THREE.Group(); put(new THREE.CylinderGeometry(b.radius, b.radius, way.length(), round, 1, true), middle, wall, faint); for (const end of [from, to]) { const ring = new THREE.TorusGeometry(b.radius, .07, 8, 128); ring.rotateX(Math.PI / 2); const line = new THREE.MeshBasicMaterial({ color: paint(0x55666d) }); shells.push(line); put(ring, end, wall, line); } scene.add(wall); continue; }
    const shapes: [THREE.BufferGeometry, THREE.Vector3][] = [[new THREE.CylinderGeometry(b.radius, b.radius, way.length(), round), middle]]; if (b.round) for (const end of [from, to]) shapes.push([new THREE.SphereGeometry(b.radius, 24, 16), end]);
    for (const [shape, at] of shapes) { put(shape, at, solid, b.whole ? wires : metal); put(shape, at, pale, ghost); }
    const k = u.bars.value++; u.bar.value[2 * k].set(...b.from, b.radius); u.bar.value[2 * k + 1].set(...b.to, b.whole === 'y' ? 1 : b.whole === 'z' ? 2 : 0);
  }
  const whole = sc.bars.find(b => b.whole)?.whole, sources = sc.sources.map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s.size), new THREE.MeshBasicMaterial({ color: 0xffd75e })); m.position.set(...s.at); scene.add(m); return m; });
  // Charge that has passed each place along a line: how far the streaks have moved.
  // While the solver still runs, the curves grow, so this is added up again when they are longer.
  const c = rec.curves; let passed: number[][] = [], counted = -1; const count = () => { if (counted === c.times.length) return; counted = c.times.length; passed = sc.along.map(list => { const out = [0]; for (let i = 1; i < c.times.length; i++) out.push(out[i - 1] + (list[i] + list[i - 1]) / 2 * (c.times[i] - c.times[i - 1]) * 1e-3); return out; }); };
  const along = (lists: number[][], f: Flow, s: number, t: number) => { const [a, b, k] = around(f.places, s); return read(c.times, lists[f.rows[a]], t) * (1 - k) + read(c.times, lists[f.rows[b]], t) * k; };
  scene.add(solid, pale); u.wire.value = sc.bars.find(b => b.whole)?.radius ?? .5; const data = new Float32Array(SPOTS * 2 * Math.max(1, sc.flows.length)), current = new THREE.DataTexture(data, SPOTS, Math.max(1, sc.flows.length), THREE.RGFormat, THREE.FloatType); u.line.value = current; current.needsUpdate = true;
  if (sc.flows.reduce((n, f) => n + f.path.length, 0) > JOINTS) throw new Error(`The lines of a picture can have ${JOINTS} corners.`);
  const lines = sc.flows.map(f => { const at = lengths(f.path); f.path.forEach((p, i) => u.joint.value[u.joints.value++].set(...p, at[i])); return { f, length: at.at(-1)! }; });
  // Arrows on the cut. Each one stands on the side of the camera, so that the heat map does not cover it.
  const A = rec.arrows, row = (list: number[], mirror: boolean) => { const kept: number[] = []; for (const v of list) if (!kept.length || v - kept.at(-1)! > A!.long * .95) kept.push(v); return mirror ? [...kept.slice(1).reverse().map(v => -v), ...kept] : kept; }, spread = A ? { x: row(A.x, rec.mirror[0]), y: row(A.y, rec.mirror[1]), z: row(A.z, rec.mirror[2]) } : { x: [], y: [], z: [] };
  const shaft = new THREE.CylinderGeometry(.3, .3, .6, 10).translate(0, -.2, 0), tip = new THREE.ConeGeometry(1, .42, 14).translate(0, .29, 0), arrowLook = new THREE.MeshBasicMaterial({ color: 0xffffff }), most = spread.x.length * Math.max(spread.y.length, spread.z.length), arrows = [shaft, tip].map(g => { const m = new THREE.InstancedMesh(g, arrowLook, Math.max(1, most)); m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
  const grid = new THREE.Matrix4(), turned = new THREE.Quaternion(), aim = new THREE.Vector3(), spot3 = new THREE.Vector3(), scale3 = new THREE.Vector3(), ink = new THREE.Color(), thin = sc.bars.filter(b => !b.shell && b.radius < 2);
  const inWire = (p: Point) => thin.some(b => { const d = b.to.map((v, i) => v - b.from[i]), l = d.reduce((s, v) => s + v * v, 0), t = Math.max(0, Math.min(1, d.reduce((s, v, i) => s + v * (p[i] - b.from[i]), 0) / l)); return Math.hypot(...d.map((v, i) => b.from[i] + v * t - p[i])) < b.radius * 2; });
  function point(p: Shot) {
    let n = 0; const grow = (p.arrows ?? 0) * Math.abs(1 - 2 * (p.quantity % 1)), q = Math.round(p.quantity), Q = rec.quantities[q]; if (A && grow > .02) { const y = p.cut === 'y', at = p.plane ?? p.at, side = Math.sign(y ? p.eye[1] - at : p.eye[2] - at) || 1, tight = A.tight?.cut === p.cut ? A.tight : undefined;
      for (const x of spread.x) for (const v of y ? spread.z : spread.y) { const place: Point = y ? [x, at, v] : [x, v, at]; if (inWire(place) || (u.wall.value && Math.hypot(x, place[1]) > u.wall.value * .93)) continue;
        let much = levelAt(rec, q, p.time, place); if (p.even && !Q.even) much = much > 0 ? Math.min(1, strength(Q, much) / p.even[q]) : 0; const way = wayAt(rec, q, p.time, place), turn = Math.hypot(...way); const least = Q.even || p.even ? .06 : .3; if (much < least || turn < .15) continue;
        const long = (tight && place.every((c, i) => c >= tight.from[i] && c <= tight.to[i]) ? tight.long : A.long), l = long * (.3 + .7 * much) * Math.min(1, turn) * Math.min(1, (much - least) / .12) * grow, wide = .2 * l; aim.set(...way).normalize(); const off = side * (.06 + wide + Math.abs(y ? aim.y : aim.z) * l / 2);
        grid.compose(spot3.set(place[0], place[1] + (y ? off : 0), place[2] + (y ? 0 : off)), turned.setFromUnitVectors(up, aim), scale3.set(wide, l, wide)); ink.setRGB(...(much > .8 ? [.05, .09, .12] : [.93, .97, 1]) as RGB); for (const m of arrows) { m.setMatrixAt(n, grid); m.setColorAt(n, ink); } n++; } }
    for (const m of arrows) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  const extras = createExtras(rec, scene, plane, target.depthTexture!, CURRENT);
  let size: [number, number] = [0, 0];
  function resize(width: number, height: number, ratio = 1) { size = [width, height]; renderer.setPixelRatio(ratio); renderer.setSize(width, height, false); const w = Math.round(width * ratio), h = Math.round(height * ratio); target.setSize(w, h); camera.aspect = width / height; }
  function render(p: Shot) {
    if (!size[0]) return; count(); const [a, b, k] = around(rec.times, p.time); maps.slice(0, 2).forEach((_, q) => { const first = show(q, a, b), second = show(q, b, a); if (q) { u.b0.value = first; u.b1.value = second; u.kb.value = k; } else { u.a0.value = first; u.a1.value = second; u.ka.value = k; } });
    camera.fov = p.angle; camera.position.set(...p.eye); camera.lookAt(...p.target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(u.right.value, u.up.value, u.ahead.value); u.ahead.value.negate(); u.eye.value.copy(camera.position); const t = Math.tan(p.angle * Math.PI / 360); u.lens.value.set(t * camera.aspect, t);
    const spans = [0, 1].flatMap(q => { const v = rec.quantities[q]; return p.even && v && !v.even ? [Math.log(v.high / v.low), v.low / p.even[q]] : [0, 0]; }); u.span.value.fromArray(spans); u.dense.value = sc.light?.quantity === p.quantity ? packed : dense; u.pixel.value = 2 * t / (size[1] * renderer.getPixelRatio()); u.mixq.value = p.quantity; u.glow.value = p.glow; u.face.value = p.face; u.cut.value = p.at; u.axis.value = p.cut === 'y' ? 1 : 2;
    // Metal is cut a hair behind the heat map, which draws the cut itself.
    if (p.cut === 'y') plane.set(new THREE.Vector3(0, 1, 0), -p.at - .02); else plane.set(new THREE.Vector3(0, 0, -1), p.at - .02); (ghost.clippingPlanes![0] as THREE.Plane).copy(plane).negate(); ghost.opacity = .3 * p.ghost; wires.clippingPlanes = p.cut === whole ? [] : metal.clippingPlanes; pale.visible = p.ghost > .01;
    const share = (v: number) => Math.min(1, Math.abs(v) / sc.full), now = lines.length ? share(along(sc.along, lines[0].f, 0, p.time)) : 1; const away = ([, y, z]: Point) => p.cut !== whole && (p.cut === 'z' ? z > p.at + .01 : y < p.at - .01);
    for (const s of sources) s.visible = !away(s.position.toArray() as Point);
    for (const s of sources) s.material.color.setRGB(.42 + .58 * now, .36 + .5 * now, .16 + .24 * now);
    // The streaks move in proportion to the charge that has passed. What the cut takes away also loses its light and sources.
    u.cuts.value = p.cut !== whole; current.needsUpdate = true;
    lines.forEach(({ f, length }, row) => {
      // Where the charge at each place has started: from the places that the starts have reached by now, read backwards.
      const starts = Array.from({ length: SPOTS }, (_, i) => length * i / (SPOTS - 1)), reached: number[] = []; for (const s of starts) reached.push(Math.max((reached.at(-1) ?? -1e9) + 1e-6, s + sc.travel * along(passed, f, s, p.time)));
      starts.forEach((s, i) => { const [a, b, k] = around(reached, s), start = s < reached[0] ? s - reached[0] : s > reached.at(-1)! ? length + s - reached.at(-1)! : starts[a] + (starts[b] - starts[a]) * k; const k0 = 2 * (row * SPOTS + i); data[k0] = along(sc.along, f, s, p.time) / sc.full; data[k0 + 1] = start; });
    });
    point(p); extras.update(p); renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(screen, camera);
    if (extras.light) { renderer.autoClear = false; renderer.render(extras.light, camera); renderer.autoClear = true; }
  }
  return { render, resize, renderer, dispose() { maps.flat().forEach(s => s.t.dispose()); target.dispose(); placesMap.dispose(); ramp.dispose(); quad.geometry.dispose(); quad.material.dispose(); scene.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); current.dispose(); extras.dispose(); arrows.forEach(m => m.dispose()); for (const m of [arrowLook, metal, wires, ghost, ...shells, ...sources.map(s => s.material)]) m.dispose(); renderer.dispose(); } };
}
export type View = ReturnType<typeof createView>;
