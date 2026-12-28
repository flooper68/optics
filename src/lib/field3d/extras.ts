/** What a picture of magnets and solid metal needs besides fields: metal that one can look into, magnets that turn, a coil that moves, light along the current, and arrows for force and torque. */
import * as THREE from 'three';
import { around, levelAt, read, type Point, type Recording } from './recording';
import type { Shot } from './view';

/** North, south, force and torque. The page and the film use the same colours in their legends. */
export const NORTH = 0xe0503f, SOUTH = 0x4a7fe0, FORCE = 0xffd75e, TORQUE = 0xd0a2ff, GAP = 0xf4f7f8;
const STREAKS = 620, NODES = 9, WALK = 12;
const paint = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace), at3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
/** An even number from 0 to 1 that always belongs to the same three numbers, so a moment looks the same whenever it is drawn. */
const dice = (a: number, b: number, c: number) => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 13, 2147483647 / 3 | 0); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };

/** Reads the stored directions of one quantity at one moment, quickly and at many places. The answer is 0 where nothing flows. */
export function directionsAt(rec: Recording, q: number) {
  const A = rec.arrows!, lists = [A.x, A.y, A.z], [nx, ny] = [A.x.length, A.y.length], now = new Float32Array(3 * nx * ny * A.z.length), out: Point = [0, 0, 0]; let made = NaN;
  return { set(time: number) { if (time === made) return; made = time; const list = rec.ways![q], kept = rec.times.filter((_, i) => i % A.every === 0), [a, b, k] = around(kept, time), u = list[a], v = list[b]; for (let i = 0; i < now.length; i++) now[i] = (u[i] * (1 - k) + v[i] * k) / 127; made = kept.length === list.length ? time : NaN; },
    get(p: Point): Point {
      out[0] = out[1] = out[2] = 0; const w = lists.map((l, a) => around(l, rec.mirror[a] ? Math.abs(p[a]) : p[a]));
      for (let c = 0; c < 8; c++) { const x = c & 1, y = c >> 1 & 1, z = c >> 2, s = (x ? w[0][2] : 1 - w[0][2]) * (y ? w[1][2] : 1 - w[1][2]) * (z ? w[2][2] : 1 - w[2][2]); if (s) { const i = 3 * (w[0][x] + nx * (w[1][y] + ny * w[2][z])); out[0] += s * now[i]; out[1] += s * now[i + 1]; out[2] += s * now[i + 2]; } }
      for (let a = 0; a < 3; a++) if (rec.mirror[a] && p[a] < 0) for (let c = 0; c < 3; c++) out[c] *= A.mirror[q][a][c]; return out; } };
}

export function createExtras(rec: Recording, scene: THREE.Scene, plane: THREE.Plane, depth: THREE.DepthTexture, light: readonly number[]) {
  const sc = rec.scene, solids = sc.solids ?? [], magnets = sc.magnets ?? [], trash: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(v: T) => { trash.push(v); return v; };
  // The metal, and faintly the part that the cut took away. Its edges always show.
  const back = plane.clone(), bodies = solids.map(s => {
    const block = 'block' in s ? s.block : undefined, ball = 'ball' in s ? s.ball : undefined, shape = keep(block ? new THREE.BoxGeometry(...block.to.map((v, a) => v - block.from[a]) as Point) : new THREE.SphereGeometry(ball!.radius, 64, 40)), middle = block ? at3(block.from.map((v, a) => (v + block.to[a]) / 2)) : at3(ball!.at);
    const look = keep(new THREE.MeshStandardMaterial({ color: paint(s.color), emissive: paint(s.color), emissiveIntensity: .12, metalness: .1, roughness: .5, transparent: true, clippingPlanes: [plane], side: THREE.DoubleSide })), pale = keep(new THREE.MeshBasicMaterial({ color: paint(s.color), transparent: true, opacity: .1, depthWrite: false, clippingPlanes: [back] })), line = keep(new THREE.LineBasicMaterial({ color: paint(s.color).lerp(new THREE.Color(1, 1, 1), .35), transparent: true, opacity: .75 }));
    const mesh = new THREE.Mesh(shape, look), rest = new THREE.Mesh(shape, pale), edge = block ? new THREE.LineSegments(keep(new THREE.EdgesGeometry(shape)), line) : new THREE.LineLoop(keep(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 48), Math.sin(i * Math.PI / 48), 0)))), line);
    for (const m of [mesh, rest, edge]) { m.position.copy(middle); scene.add(m); } return { look, rest, edge, ball };
  });
  // Each magnet is two halves: red towards its north pole and blue towards its south pole.
  const wheel = magnets.map(m => {
    const group = new THREE.Group(), axis = m.strength.reduce((b, v, a) => Math.abs(v) > Math.abs(m.strength[b]) ? a : b, 0), size: Point = [m.size, m.size, m.size]; size[axis] /= 2; const looks = [NORTH, SOUTH].map((hex, k) => { const look = keep(new THREE.MeshStandardMaterial({ color: paint(hex), emissive: paint(hex), emissiveIntensity: .35, metalness: 0, roughness: .6, transparent: true })), half = new THREE.Mesh(keep(new THREE.BoxGeometry(...size)), look), place = at3(m.center).sub(at3(m.through)); place.setComponent(axis, place.getComponent(axis) + (k ? -1 : 1) * Math.sign(m.strength[axis]) * m.size / 4); half.position.copy(place); group.add(half); return look; });
    const line = keep(new THREE.LineBasicMaterial({ color: 0x11181b, transparent: true })), edge = new THREE.LineSegments(keep(new THREE.EdgesGeometry(keep(new THREE.BoxGeometry(m.size, m.size, m.size)))), line); edge.position.copy(at3(m.center).sub(at3(m.through))); group.add(edge); group.position.copy(at3(m.through)); scene.add(group); return { m, group, looks: [...looks, line], axis: at3(m.axis).normalize(), low: m.through[2] - Math.hypot(...m.center.map((v, a) => v - m.through[a])) - m.size };
  });
  // The coil is a ring that glows. A cut through it shows two faces, and its middle follows the time of the picture. The edges of the slot shine through the metal.
  const C = sc.coil, ring = C && (() => {
    const group = new THREE.Group(), look = keep(new THREE.MeshStandardMaterial({ color: paint(C.color), emissive: paint(C.color), emissiveIntensity: .55, metalness: .1, roughness: .5, transparent: true, clippingPlanes: [plane], side: THREE.DoubleSide })), pale = keep(new THREE.MeshBasicMaterial({ color: paint(C.color), transparent: true, opacity: .16, depthWrite: false, clippingPlanes: [back] })), line = keep(new THREE.LineBasicMaterial({ color: paint(C.color).lerp(new THREE.Color(1, 1, 1), .45), transparent: true })), face = keep(new THREE.MeshBasicMaterial({ color: paint(C.color), side: THREE.DoubleSide }));
    const shape = keep(new THREE.LatheGeometry([[C.inner, C.from], [C.outer, C.from], [C.outer, C.to], [C.inner, C.to], [C.inner, C.from]].map(p => new THREE.Vector2(...p as [number, number])), 96).rotateX(Math.PI / 2)); group.add(new THREE.Mesh(shape, look), new THREE.Mesh(shape, pale));
    for (const r of [C.inner, C.outer]) for (const z of [C.from, C.to]) group.add(new THREE.LineLoop(keep(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(r * Math.cos(i * Math.PI / 48), r * Math.sin(i * Math.PI / 48), z)))), line));
    const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2)), faces = [-1, 1].map(() => { const m = new THREE.Mesh(flat, face); m.scale.z = C.to - C.from; m.position.z = (C.from + C.to) / 2; group.add(m); return m; }); scene.add(group); return { group, look, pale, line, faces };
  })();
  /** Edges of a slot. From above, its rim counts, and what lies deeper is faint, so nothing seems to run through it. */
  let deep: THREE.LineBasicMaterial | undefined; if (sc.gap) { const { from, to } = sc.gap, line = deep = keep(new THREE.LineBasicMaterial({ color: GAP, transparent: true, opacity: .85, depthTest: false })), edge = new THREE.LineSegments(keep(new THREE.EdgesGeometry(keep(new THREE.BoxGeometry(...to.map((v, a) => v - from[a]) as Point)))), line); edge.position.copy(at3(from.map((v, a) => (v + to[a]) / 2))); edge.renderOrder = 4; scene.add(edge);
    const rim = new THREE.LineLoop(keep(new THREE.BufferGeometry().setFromPoints([[from[0], from[1]], [to[0], from[1]], [to[0], to[1]], [from[0], to[1]]].map(([x, y]) => new THREE.Vector3(x, y, to[2])))), keep(new THREE.LineBasicMaterial({ color: GAP, transparent: true, opacity: .95, depthTest: false }))); rim.renderOrder = 4; scene.add(rim); }
  // Force and torque stand in front of everything, because they belong to the whole piece of metal.
  const p0 = sc.push, up = new THREE.Vector3(0, 1, 0), always = (hex: number) => keep(new THREE.MeshBasicMaterial({ color: paint(hex), depthFunc: THREE.AlwaysDepth, /* drawn after the translucent metal, not below it */ transparent: true })), push = p0 && (() => {
    const w = p0.long * .045, yellow = always(FORCE), violet = always(TORQUE), shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(w, w, 1, 16).translate(0, .5, 0)), yellow), tip = new THREE.Mesh(keep(new THREE.ConeGeometry(w * 2.6, w * 6, 20).translate(0, w * 3, 0)), yellow), force = new THREE.Group(); force.add(shaft, tip);
    const bow = 1.5 * Math.PI, ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1, .035, 10, 72, bow)), violet), head = new THREE.Mesh(keep(new THREE.ConeGeometry(.11, .3, 18).translate(0, .15, 0)), violet), turn = new THREE.Group(); head.position.set(Math.cos(bow), Math.sin(bow), 0); head.rotation.z = bow; turn.add(ring, head);
    for (const g of [force, turn]) { g.renderOrder = 5; g.traverse(o => { o.renderOrder = 5; }); scene.add(g); } return { force, shaft, tip, turn, w };
  })(); let seen = -1, most = [0, 0];

  // Light along the current: short streaks that start at even places in the metal, run the way the current runs, and fade.
  const L = sc.light, lit = L && rec.arrows && rec.ways && solids.length ? { ways: directionsAt(rec, L.quantity), scene: new THREE.Scene(), spots: new Float32Array(STREAKS * NODES * 6), tints: new Float32Array(STREAKS * NODES * 6) } : undefined, shape = keep(new THREE.BufferGeometry()), size = L?.near ? 2.6 * L.near[0] : solids[0] ? 'ball' in solids[0] ? 2 * solids[0].ball.radius : Math.max(solids[0].block.to[0] - solids[0].block.from[0], solids[0].block.to[1] - solids[0].block.from[1]) : 1;
  const over = new THREE.Vector3(0, sc.coil?.inner ?? 0, sc.coil?.outer ?? 0), lid = new THREE.Vector2(sc.coil?.from ?? 0, sc.coil?.to ?? 0);
  if (lit) {
    shape.setAttribute('position', new THREE.BufferAttribute(lit.spots, 3)); shape.setAttribute('tint', new THREE.BufferAttribute(lit.tints, 3)); const index: number[] = []; for (let k = 0; k < STREAKS; k++) for (let n = 0; n + 1 < NODES; n++) { const a = 2 * (k * NODES + n); index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } shape.setIndex(index);
    const look = keep(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { depth: { value: depth }, coil: { value: over }, high: { value: lid } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'in vec3 tint; out vec3 c; out vec3 at; void main() { c = tint; at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; uniform sampler2D depth; uniform vec3 coil; uniform vec2 high; in vec3 c; in vec3 at; out vec4 color;
        // Light that comes through a clear coil is weaker, or it would seem to run inside the coil. x: middle, y: inner and z: outer radius.
        float seen() { if (coil.z <= 0. || cameraPosition.z <= high.x) return 1.; for (int i = 0; i <= 12; i++) { float z = mix(high.x, high.y, float(i) / 12.); if (z > cameraPosition.z) break; vec3 p = mix(at, cameraPosition, (z - at.z) / (cameraPosition.z - at.z)); float r = length(p.xy - vec2(coil.x, 0.)); if (r > coil.y && r < coil.z) return .3; } return 1.; }
        void main() { if (texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z - 1e-6) discard; color = vec4(c * seen(), 1.); }` })), mesh = new THREE.Mesh(shape, look); mesh.frustumCulled = false; lit.scene.add(mesh);
  }
  const inside = (p: Point) => solids.some(s => 'block' in s ? p.every((v, a) => v >= s.block.from[a] && v <= s.block.to[a]) : Math.hypot(...p.map((v, a) => v - s.ball.at[a])) <= s.ball.radius);
  const start = (k: number, n: number): Point => { const s = solids[k % solids.length], u = [1, 2, 3].map(j => dice(k, n, j)); if ('block' in s) return u.map((v, a) => s.block.from[a] + v * (s.block.to[a] - s.block.from[a])) as Point; const r = s.ball.radius * Math.cbrt(u[0]), c = 2 * u[1] - 1, q = Math.sqrt(1 - c * c); return [s.ball.at[0] + r * q * Math.cos(2 * Math.PI * u[2]), s.ball.at[1] + r * q * Math.sin(2 * Math.PI * u[2]), s.ball.at[2] + r * c]; };
  /** With a coil, a streak starts near the place where the coil is in the middle of its life, and most start close under the surface. */
  const close = (k: number, n: number): Point => { const [x, y, z] = L!.near!, u = [1, 2, 3].map(j => dice(k, n, j)), from = rec.times[0], to = rec.times.at(-1)!, at = Math.max(from, Math.min(to, (n + .5 - dice(k, 0, 0)) * L!.life)); return [at + (2 * u[0] - 1) * x, (2 * u[1] - 1) * y, -.05 - u[2] ** 2 * z]; };
  const step = new THREE.Vector3(), aside = new THREE.Vector3(), path = Array.from({ length: 2 * WALK + 1 }, (): Point => [0, 0, 0]);
  function shine(p: Shot) {
    const { ways, spots, tints } = lit!, cutAt = p.cut === 'y' ? 1 : 2, onCut = p.face > 0 && p.plane === undefined; ways.set(p.time); tints.fill(0); const long = size / 5, wide = size / 420;
    for (let k = 0; k < STREAKS; k++) {
      const u = p.time / L!.life + dice(k, 0, 0), n = Math.floor(u), age = u - n, seed = L!.near ? close(k, n) : start(k, n);
      // On a cut the light runs along the cut, right in front of it. Elsewhere only what the cut has left can shine.
      if (onCut) { seed[cutAt] = p.at; if (!inside(seed)) continue; } else if (cutAt === 1 ? seed[1] < p.at : seed[2] > p.at) continue;
      const much = levelAt(rec, L!.quantity, p.time, seed); if (much < .05) continue; const reach = long * (.3 + .7 * Math.sqrt(much)), d = reach / WALK; let flat = 1;
      for (const way of [1, -1]) { let q: Point = [...seed]; path[WALK] = seed; for (let i = 1; i <= WALK; i++) { const v = ways.get(q); if (onCut) { if (i === 1 && way === 1) flat = 1 - Math.abs(v[cutAt]) / (Math.hypot(v[0], v[1], v[2]) || 1); v[cutAt] = 0; } const l = Math.hypot(v[0], v[1], v[2]), next: Point = l < .05 ? q : [q[0] + way * d * v[0] / l, q[1] + way * d * v[1] / l, q[2] + way * d * v[2] / l]; if (inside(next)) q = next; path[WALK + way * i] = q; } }
      // The bright head runs from a third of the way back to the far end, with a tail behind it.
      const head = WALK * (.75 + 1.25 * age), glow = Math.sin(Math.PI * age) * Math.sqrt(much) * flat * (p.light ?? 0);
      for (let i = 0; i < NODES; i++) {
        const s = Math.max(0, head - WALK * .75 * (1 - i / (NODES - 1))), a = Math.min(2 * WALK - 1, Math.floor(s)), f = s - a, x = path[a], y = path[a + 1], o = 6 * (k * NODES + i), here: Point = [x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f];
        step.set(y[0] - x[0], y[1] - x[1], y[2] - x[2]); aside.set(p.eye[0] - here[0], p.eye[1] - here[1], p.eye[2] - here[2]).cross(step); const l = aside.length(), w = l ? wide * (.35 + .65 * i / (NODES - 1)) / l : 0, share = (i / (NODES - 1)) ** 1.6 * glow, hot = i > NODES - 3 ? .55 * share : 0;
        for (let c = 0; c < 3; c++) { const e = aside.getComponent(c) * w; spots[o + c] = here[c] + e; spots[o + 3 + c] = here[c] - e; tints[o + c] = tints[o + 3 + c] = share * light[c] / 255 + hot; }
      }
    }
    shape.attributes.position.needsUpdate = shape.attributes.tint.needsUpdate = true;
  }
  const vector = (lists: number[][], t: number) => new THREE.Vector3(...lists.map(l => read(rec.curves.times, l, t)) as Point), largest = (lists: number[][]) => lists[0].reduce((m, _, i) => Math.max(m, Math.hypot(...lists.map(l => l[i]))), 0);
  return {
    light: lit?.scene,
    update(p: Shot) {
      const y = p.cut === 'y'; back.copy(plane).negate();
      for (const b of bodies) { const clear = p.clear ?? 0; b.look.opacity = 1 - .72 * clear; b.look.depthWrite = clear < .5; b.rest.visible = p.ghost > .01; if (b.ball) { const r = b.ball.radius, off = p.at - b.ball.at[y ? 1 : 2], c = Math.abs(off) < r ? Math.sqrt(r * r - off * off) : r; b.edge.visible = Math.abs(off) < r; b.edge.position.set(...b.ball.at).setComponent(y ? 1 : 2, p.at + (y ? -.05 : .05)); b.edge.scale.setScalar(c); b.edge.rotation.set(y ? Math.PI / 2 : 0, 0, 0); } }
      // A cut from the side leaves the magnets whole. One from above takes away those that lie above it.
      for (const w of wheel) { w.group.setRotationFromAxisAngle(w.axis, 2 * Math.PI * (w.m.phase + w.m.speed * p.time)); const gone = !y && w.low > p.at; for (const l of w.looks) { l.opacity = gone ? .1 : 1; l.depthWrite = !gone; } }
      if (ring && C) {
        // From above, the cut takes the coil away, and a pale ring stays. Without a cut, one looks through it at the currents.
        if (deep) deep.opacity = y ? .85 : .22; const gone = !y && p.at < C.from, r = Math.abs(p.at), whole = (p.clear ?? 0) > 0; ring.group.position.x = over.x = p.time; over.z = gone ? 0 : C.outer; /* Both the coil and the metal can be clear, so the one that is farther away is drawn first. */ const order = p.eye[2] > C.from ? 1 : -1; ring.group.traverse(o => { o.renderOrder = order; }); ring.look.opacity = whole ? .5 : 1; ring.look.depthWrite = !whole; ring.pale.visible = p.ghost > .01; ring.line.opacity = gone ? .55 : .9;
        const [a, b] = [C.inner, C.outer].map(v => Math.sqrt(Math.max(0, v * v - r * r))); ring.faces.forEach((m, i) => { m.visible = y && p.face > 0 && r < C.outer && p.quantity < .5; m.scale.x = Math.max(.01, b - a); m.position.x = (i ? 1 : -1) * (a + b) / 2; m.position.y = p.at - .06; });
      }
      if (push && p0) {
        const n = rec.curves.times.length; if (p0.force[0] && seen !== n) { seen = n; most = [largest(p0.force), largest(p0.torque)]; }
        const show = p.push ?? 0, at = at3(p0.at); if (p.face > 0) at.setComponent(y ? 1 : 2, y ? Math.min(at.y, p.at - .5) : Math.max(at.z, p.at + .5));
        const place = (g: THREE.Group, lists: number[][], top: number, from: THREE.Vector3): [number, THREE.Vector3] => { const v = lists[0] && top ? vector(lists, p.time) : new THREE.Vector3(), l = v.length(), s = top ? l / top * show : 0; g.visible = s > .03; g.position.copy(at); if (g.visible) g.quaternion.setFromUnitVectors(from, v.divideScalar(l)); return [s, v]; };
        const [s] = place(push.force, p0.force, most[0], up), [r] = place(push.turn, p0.torque, most[1], new THREE.Vector3(0, 0, 1)), body = Math.max(.01, p0.long * s - push.w * 6 * Math.min(1, s * 2)); push.shaft.scale.set(1, body, 1); push.tip.position.set(0, body, 0); push.tip.scale.setScalar(Math.min(1, s * 2)); push.turn.scale.setScalar(Math.max(.01, p0.round * Math.sqrt(r)));
      }
      if (lit) { lit.scene.visible = (p.light ?? 0) > .01; if (lit.scene.visible) shine(p); }
    },
    dispose() { for (const t of trash) t.dispose(); },
  };
}
