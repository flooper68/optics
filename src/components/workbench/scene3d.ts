/** The 3D drawing and its handles: structure, field cloud or slices, and arrows. Units are µm; x points right, y towards the viewer. Height is measured from the substrate, so nothing jumps when a shape grows. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { ends, isAlone, isSolid, outline, signed, type Selection, type Shape, type Sphere, type Structure } from '../../lib/workbench/model';
import { extent, findShape, isRound, moveShape, placed, planAt, pull, shapeName, spread, totalHeight, turned, updateShape, type Face } from '../../lib/workbench/edit';
import { QUANTITIES, valueAt, type Box, type Solid } from '../../lib/workbench/solid';
import type { Volume } from '../../lib/workbench/engine';

export type Palette = { back: string; line: string; tag: string; text: string; abs: string[]; re: string[] };
export type Camera = 'perspective' | 'front' | 'side' | 'top';
/** What a hand on the picture may do. */
export type Hands = { select: (s: Selection) => void; edit: (s: Structure, merge: string) => void; /** A click while a tool for new solids is active; `up` is the height above the substrate. */ place: (x: number, y: number, up: number) => void };
/** `none` only looks, `edit` selects and drags, `place` puts a new solid where the reader clicks. */
export type Mode = 'none' | 'edit' | 'place';
const PICK = '#5CC8E8', AXES = { x: '#E5735C', y: '#7CC36A', z: '#5C9DE8' };
const RAMP = `uniform vec3 ramp[5]; uniform float peak; uniform int both; uniform highp sampler3D grid;
  vec3 colour(float v){ float p=(both==1?(clamp(v,-1.,1.)+1.)/2.:clamp(v,0.,1.))*(both==1?4.:3.); int i=int(min(floor(p),both==1?3.:2.)); return mix(ramp[i],ramp[i+1],p-float(i)); }
  float read(vec3 p){ return texture(grid,vec3(p.x+.5,p.z+.5,.5-p.y)).r/max(peak,1e-12); }`;
/** Marches through the grid. Opacity is a way of showing values; it is not absorption of light. */
const cloud = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, uniforms: { grid: { value: null }, peak: { value: 1 }, both: { value: 0 }, ramp: { value: [] }, threshold: { value: 0.15 }, density: { value: 5 }, opacity: { value: 0.9 }, extent: { value: new THREE.Vector3(1, 1, 1) } },
  vertexShader: 'out vec3 eye; out vec3 ray; void main(){ eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; ray=position-eye; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `precision highp float; precision highp sampler3D; ${RAMP} uniform float threshold; uniform float density; uniform float opacity; uniform vec3 extent; in vec3 eye; in vec3 ray; out vec4 result;
    void main(){ vec3 d=normalize(ray), safe=mix(vec3(1e-6),d,greaterThan(abs(d),vec3(1e-6))), a=(-vec3(.5)-eye)/safe, b=(vec3(.5)-eye)/safe, lo=min(a,b), hi=max(a,b);
      float t0=max(0.,max(lo.x,max(lo.y,lo.z))), t1=min(hi.x,min(hi.y,hi.z)); if(t1<=t0) discard; const int N=160; float dt=(t1-t0)/float(N), step=length(d*extent)*dt/max(extent.x,max(extent.y,extent.z)); vec4 sum=vec4(0.);
      for(int i=0;i<N;i++){ float raw=read(eye+d*(t0+(float(i)+.5)*dt)), v=both==1?abs(raw):max(0.,raw); if(v>threshold){ float k=1.-exp(-density*(v-threshold)/max(1.-threshold,.001)*step*5.); sum.rgb+=(1.-sum.a)*k*colour(raw); sum.a+=(1.-sum.a)*k; if(sum.a>.985) break; } }
      if(sum.a<.002) discard; result=vec4(sum.rgb/sum.a,sum.a*opacity); }`,
});
const slice = () => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, uniforms: { grid: { value: null }, peak: { value: 1 }, both: { value: 0 }, ramp: { value: [] }, opacity: { value: 0.9 }, place: { value: new THREE.Matrix4() } },
  vertexShader: 'uniform mat4 place; out vec3 at; void main(){ at=(place*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `precision highp float; precision highp sampler3D; ${RAMP} uniform float opacity; in vec3 at; out vec4 result; void main(){ result=vec4(colour(read(clamp(at,-.4999,.4999))),opacity); }`,
});
const rgb = (hex: string) => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]);
const µ = (nm: number) => nm / 1000;

/** Outline extruded along y, for structures that do not change there. */
function ridge(q: Shape, thickness: number, depth: number) {
  const p = outline(q, thickness), g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(v => new THREE.Vector2(µ(v[0]), -µ(v[1])))), { depth: µ(depth), bevelEnabled: false }); g.translate(0, 0, -µ(depth) / 2); return g;
}
/** Solid from its outlines at several heights. */
function pillar(q: Shape, thickness: number) {
  const curved = q.profile !== 'trapezoid', round = q.plan === 'ellipse', n = round ? 48 : planAt(q, 1).length, steps = curved ? 20 : 1, [up, low] = ends(q, thickness), at = (d: number) => q.profile === 'ellipse' ? (1 - Math.cos(Math.PI * d)) / 2 : q.profile === 'sine' ? d * d : d;
  const rings = Array.from({ length: steps + 1 }, (_, k) => { const s = at(k / steps), y = -µ(up + s * (low - up)); return planAt(q, s, n).map(([u, v]) => new THREE.Vector3(µ(u), y, µ(v))); }), out: number[] = [], tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => out.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  for (let k = 0; k < steps; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rings[k], b = rings[k + 1]; tri(a[i], a[j], b[i]); tri(b[i], a[j], b[j]); } for (let i = 2; i < n; i++) { const a = rings[0], b = rings[steps]; tri(a[0], a[i], a[i - 1]); tri(b[0], b[i - 1], b[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); if (!round && !curved) { g.computeVertexNormals(); return g; } const smooth = toCreasedNormals(g, 0.6); if (smooth !== g) g.dispose(); return smooth;
}
/** Curved solids have no edges, so their widest outline and two sections stand in for them. */
function wire(q: Shape, thickness: number) {
  const [up, low] = ends(q, thickness), out: number[] = [], line = (p: [number, number, number][]) => { for (let i = 1; i < p.length; i++) for (const [x, y, z] of [p[i - 1], p[i]]) out.push(µ(x), -µ(z), µ(y)); }, wide = q.profile === 'ellipse' ? 0.5 : 1, ring = planAt(q, wide, 48); line([...ring, ring[0]].map(([x, y]) => [x, y, up + wide * (low - up)]));
  const n = ring.length; for (const k of [0, 1, 2, 3]) line(Array.from({ length: 25 }, (_, i) => { const s = (1 - Math.cos(Math.PI * i / 24)) / 2, [x, y] = planAt(q, s, 48)[Math.floor(k * n / 4)]; return [x, y, up + s * (low - up)]; })); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); return g;
}
type Drag = { from: Structure; key: string; id: string; sel: Selection; what: 'body' | 'lift' | 'turn' | Face; x: number; y: number; moved: boolean; grip: THREE.Vector3; plane?: THREE.Plane; axis?: THREE.Vector3 };

export class SolidScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(38, 1, 0.001, 1000); private controls: OrbitControls; private cloud = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cloud()); private slices = [0, 1, 2].map(() => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), slice())); private parts = new THREE.Group(); private arrows = new THREE.Group();
  private texture: THREE.Data3DTexture | null = null; private volume: Volume | null = null; private look: Solid; private box: Box = { width: 1000, depth: 1000, from: 0, to: 1000 }; private center = new THREE.Vector3(); private size = new THREE.Vector3(1, 1, 1); private radius = 1; private framed = ''; private drawn = ''; private colours: Palette; private frame = 0; private dirty = true; private seen = true; private dead = false; private lost = false; private from: Camera = 'perspective'; private moved = false; private resizer: ResizeObserver; private watcher: IntersectionObserver; private ray = new THREE.Raycaster();
  private s: Structure | null = null; private chosen: Selection = { type: 'cell' }; private gizmo = new THREE.Group(); private lobe = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.8, depthWrite: false })); private sphere: Sphere | null = null; private base = 0; private subject = ''; private drag: Drag | null = null; private press: { x: number; y: number } | null = null; private count = 0; private pointed = '';
  /** What the pointer does. */ mode: Mode = 'none'; /** Grid for dragging in nm; 0 is free. */ snap = 10;
  /** Lets the plain wheel zoom; otherwise it scrolls the page. */ wheel = false;
  constructor(private host: HTMLElement, look: Solid, colours: Palette, private onFail: (m: string) => void, private onRead: (text: string) => void, private hands: Hands) {
    this.look = look; this.colours = colours; this.renderer = new THREE.WebGLRenderer({ antialias: true }); this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); this.renderer.localClippingEnabled = true; const el = this.renderer.domElement; el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab'; el.setAttribute('role', 'img'); host.prepend(el);
    host.addEventListener('wheel', this.onWheel, { capture: true, passive: true }); this.controls = new OrbitControls(this.camera, el); this.controls.enableDamping = true; this.controls.addEventListener('change', () => { this.dirty = true; }); this.controls.addEventListener('start', () => { this.moved = true; });
    this.cloud.visible = false; this.cloud.renderOrder = 2; const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(3, 6, 5); this.lobe.visible = false; this.lobe.renderOrder = 1; host.addEventListener('pointerdown', this.onDown, { capture: true }); el.addEventListener('pointerup', this.onUp); el.addEventListener('pointercancel', this.onUp); this.scene.add(this.cloud, ...this.slices, this.parts, this.arrows, this.gizmo, this.lobe, new THREE.HemisphereLight('#ffffff', '#8890a0', 1.7), sun);
    el.addEventListener('webglcontextlost', this.onLost); el.addEventListener('pointermove', this.onMove); el.addEventListener('pointerleave', this.onLeave); this.resizer = new ResizeObserver(() => this.resize()); this.resizer.observe(host); this.watcher = new IntersectionObserver(e => { this.seen = e[0]?.isIntersecting ?? true; this.dirty = true; }); this.watcher.observe(host); this.recolour(colours); this.resize(); this.loop();
  }
  private onWheel = (e: WheelEvent) => { if (!this.wheel && !e.ctrlKey && !e.metaKey) e.stopPropagation(); };
  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; this.onFail('The 3D view lost its graphics memory. Open it again.'); };
  private onLeave = () => { this.onRead(''); this.renderer.domElement.title = ''; };
  private aimRay(e: PointerEvent) { const r = this.renderer.domElement.getBoundingClientRect(); this.scene.updateMatrixWorld(true); this.ray.params.Line.threshold = this.radius * 0.015; this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera); }
  /** The part under the pointer: shapes first, then the layer or substrate behind them. */
  private hit() {
    if (!this.parts.visible) return null; const inside = this.size.clone().multiplyScalar(0.5 + 1e-4), all = this.ray.intersectObjects(this.parts.children, false).filter(h => h.object.userData.pick && (h.object as THREE.Mesh).isMesh && [0, 1, 2].every(i => Math.abs(h.point.getComponent(i) - this.center.getComponent(i)) <= inside.getComponent(i)));
    const solid = all.find(h => h.object.userData.full), first = all.find(h => h.object.userData.pick.type === 'shape'); return first && (!solid || first.distance <= solid.distance + 1e-9) ? first : solid ?? all[0] ?? null;
  }
  private grab() { return this.mode === 'edit' && this.gizmo.visible ? this.ray.intersectObjects(this.gizmo.children, true).find(h => h.object.userData.grab) ?? null : null; }
  /** Place on a line that is nearest to the pointer. */
  private along(from: THREE.Vector3, axis: THREE.Vector3) { const o = this.ray.ray.origin.clone().sub(from), d = this.ray.ray.direction, k = axis.dot(d), n = 1 - k * k; return n < 1e-4 ? null : (axis.dot(o) - k * d.dot(o)) / n; }
  private onDown = (e: PointerEvent) => {
    if (e.button || this.mode === 'none' || !this.s || e.target !== this.renderer.domElement) return; this.aimRay(e); this.press = { x: e.clientX, y: e.clientY }; if (this.mode === 'place') return; const s = this.s, g = this.grab();
    const begin = (d: Pick<Drag, 'id' | 'sel' | 'what' | 'grip'> & Partial<Drag>) => { this.drag = { from: s, key: `solid-${++this.count}-${Date.now()}`, x: e.clientX, y: e.clientY, moved: false, ...d }; this.controls.enabled = false; try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* The pointer is already gone. */ } };
    if (g && this.chosen.type === 'shape') { const { grab: what, axis } = g.object.userData as { grab: Drag['what']; axis?: THREE.Vector3 }; return begin({ id: this.chosen.shape, sel: this.chosen, what, grip: (g.object.getWorldPosition(new THREE.Vector3())), axis, plane: what === 'turn' ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -g.object.getWorldPosition(new THREE.Vector3()).y) : undefined }); }
    const h = this.hit(), pick = h?.object.userData.pick as Selection | undefined; if (h && pick?.type === 'shape') { const look = this.camera.getWorldDirection(new THREE.Vector3()), n = Math.abs(look.y) > 0.2 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(look.x, 0, look.z).normalize(); begin({ id: pick.shape, sel: pick, what: 'body', grip: h.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, h.point) }); }
  };
  private onUp = (e: PointerEvent) => {
    const d = this.drag, p = this.press; this.drag = this.press = null; this.controls.enabled = true; if (!p || e.type === 'pointercancel' || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || d?.moved) { if (d) this.handles(); return; } if (d) return d.what === 'body' ? this.hands.select(d.sel) : undefined;
    this.aimRay(e); const h = this.hit(); if (this.mode === 'edit') return this.hands.select(h?.object.userData.pick ?? { type: 'cell' }); if (this.mode !== 'place') return;
    // Beside the drawing, the click lands on the plane of the substrate.
    const q = h?.point ?? this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (q) this.hands.place(this.step(q.x * 1000, e.shiftKey), this.step(q.z * 1000, e.shiftKey), Math.round(q.y * 100000) / 100);
  };
  private step(v: number, fine: boolean) { const g = fine ? 1 : this.snap; return g ? Math.round(v / g) * g : v; }
  private pullTo(d: Drag, e: PointerEvent) {
    const v = findShape(d.from, d.sel)?.shape; if (!v) return; const fine = e.shiftKey, say = (t: string) => this.onRead(t), n = (x: number) => String(Number(x.toFixed(1))).replace('-', '−'); let next: Structure;
    if (d.what === 'turn') { const p = this.ray.ray.intersectPlane(d.plane!, new THREE.Vector3()); if (!p) return; const c = new THREE.Vector3(µ(v.x), 0, µ(v.y)), angle = (q: THREE.Vector3) => Math.atan2(q.z - c.z, q.x - c.x) * 180 / Math.PI, g = fine ? 1 : 5; let turn = Math.round(((v.turn ?? 0) + angle(p) - angle(d.grip)) / g) * g; turn = ((turn + 540) % 360 + 360) % 360 - 180; next = updateShape(d.from, d.id, { turn: turn || undefined }); say(`Turned by ${n(turn)}°`); }
    else if (d.what === 'body') { const p = this.ray.ray.intersectPlane(d.plane!, new THREE.Vector3()); if (!p || p.distanceTo(this.center) > 40 * this.radius) return; const m = p.sub(d.grip).multiplyScalar(1000), solid = isSolid(d.from.kind), dx = this.step(v.x + m.x, fine) - v.x, dy = solid ? this.step(v.y + m.z, fine) - v.y : 0; next = moveShape(d.from, d.id, Math.abs(m.x) < 1e-6 ? 0 : dx, Math.abs(m.z) < 1e-6 ? 0 : dy, solid && Math.abs(m.y) > 1e-6 ? this.step(m.y, fine) : 0); }
    else { const t = this.along(d.grip, d.axis!); if (t === null) return; const by = this.step(t * 1000, fine); next = !by ? d.from : d.what === 'lift' ? moveShape(d.from, d.id, 0, 0, by) : pull(d.from, d.id, d.what, by); }
    const f = findShape(next, d.sel); if (f && d.what !== 'turn') { const q = f.shape, [a, b] = extent(q), high = q.height ?? f.layer.thickness; say(d.what === 'body' || d.what === 'lift' ? `x ${n(q.x)}   ${isSolid(next.kind) ? `y ${n(q.y)}   ${n(q.bottom ?? 0)} nm above the bottom of the layer` : 'nm'}` : isSolid(next.kind) ? `${n(Math.max(q.width, q.topWidth))} × ${n(Math.max(q.depth, q.topDepth))} × ${n(high)} nm` : `${n(b - a)} × ${n(high)} nm`); } this.hands.edit(next, d.key);
  }
  private onMove = (e: PointerEvent) => {
    const el = this.renderer.domElement, d = this.drag; if (d) { if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return; if (!d.moved) { d.moved = true; this.moved = true; if (d.what === 'body') this.hands.select(d.sel); } this.aimRay(e); el.style.cursor = 'grabbing'; return this.pullTo(d, e); }
    if (e.buttons) return; this.aimRay(e); const g = this.grab(), over = this.mode === 'none' ? null : this.hit(), pick = over?.object.userData.pick as Selection | undefined; el.style.cursor = this.mode === 'place' ? 'crosshair' : g || pick?.type === 'shape' ? 'move' : 'grab'; if (g) return this.onRead(g.object.userData.text);
    const arrow = this.ray.intersectObjects(this.arrows.children, true).find(h => h.object.userData.text); el.title = arrow?.object.userData.text ?? ''; if (arrow) return this.onRead(arrow.object.userData.text);
    const cut = this.look.as === 'slices' && this.volume && this.look.quantity >= 0 ? this.ray.intersectObjects(this.slices)[0] : undefined; if (!cut) return this.onRead(pick?.type === 'shape' && this.s ? shapeName(this.s, pick.shape) : ''); const p = cut.point, x = p.x * 1000, y = p.z * 1000, z = this.base - p.y * 1000, v = valueAt(this.volume!, this.look.quantity, x, y, z - (this.box.from - this.volume!.info.from)), n = (q: number) => String(Math.round(q)).replace('-', '−'); this.onRead(`x ${n(x)}   y ${n(y)}   z ${n(z)} nm   ${v === null ? 'no value' : v.toPrecision(3)}`);
  };
  private loop = () => { if (this.dead) return; if (this.seen && !document.hidden && !this.lost && (this.controls.update() || this.dirty)) { this.fit(); this.renderer.render(this.scene, this.camera); this.dirty = false; } this.frame = requestAnimationFrame(this.loop); };
  private resize() { const { width, height } = this.host.getBoundingClientRect(); if (!width || !height) return; const old = this.camera.aspect; this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); this.renderer.setSize(width, height, false); if (!this.moved && this.framed && Math.abs(old / this.camera.aspect - 1) > 0.02) this.aim(this.from); this.dirty = true; }
  private empty(g: THREE.Group) { g.traverse(o => { const m = o as THREE.Mesh; if (!(o instanceof THREE.Sprite)) m.geometry?.dispose(); for (const q of [m.material].flat()) if (q) { (q as THREE.SpriteMaterial).map?.dispose(); q.dispose(); } }); g.clear(); }

  recolour(c: Palette) { this.colours = c; this.renderer.setClearColor(new THREE.Color(c.back)); this.drawn = ''; this.lobe.userData.radius = -1; this.uniforms(); this.dirty = true; }
  private uniforms() {
    const q = QUANTITIES[this.look.quantity], both = q?.signed ? 1 : 0, list = both ? this.colours.re : [...this.colours.abs, this.colours.abs[3]], peak = this.look.limit ?? this.volume?.info.peaks[this.look.quantity] ?? 1;
    for (const m of [this.cloud, ...this.slices]) { const u = m.material.uniforms; u.grid.value = this.texture; u.peak.value = peak; u.both.value = both; u.ramp.value = list.map(rgb); u.opacity.value = this.look.opacity; } const u = this.cloud.material.uniforms; u.threshold.value = this.look.threshold; u.density.value = this.look.density; u.extent.value.copy(this.size);
    const on = !!this.texture; this.cloud.visible = on && this.look.as === 'cloud'; for (const m of this.slices) m.visible = on && this.look.as === 'slices';
    const [x, y, z] = this.look.at, spots: [THREE.Euler, THREE.Vector3][] = [[new THREE.Euler(0, Math.PI / 2, 0), new THREE.Vector3(x - 0.5, 0, 0)], [new THREE.Euler(), new THREE.Vector3(0, 0, y - 0.5)], [new THREE.Euler(-Math.PI / 2, 0, 0), new THREE.Vector3(0, 0.5 - z, 0)]];
    this.slices.forEach((m, i) => { const place = new THREE.Matrix4().compose(spots[i][1], new THREE.Quaternion().setFromEuler(spots[i][0]), new THREE.Vector3(1, 1, 1)); m.material.uniforms.place.value = place; m.matrixAutoUpdate = false; m.matrix.compose(this.center, new THREE.Quaternion(), this.size).multiply(place); m.matrixWorldNeedsUpdate = true; });
  }
  /** Handles keep their size on the screen. */
  private fit() { for (const h of this.gizmo.children) if (h.userData.fixed) h.scale.setScalar(this.camera.position.distanceTo(h.position) * 0.0092); }
  private y(z: number) { return µ(this.base - z); }
  /** Structure and window. The camera follows a new window only until somebody has turned it. */
  draw(s: Structure, box: Box, hidden: Record<string, boolean>, chosen: Selection, sphere: Sphere | null) {
    this.s = s; this.chosen = chosen; this.base = totalHeight(s); this.box = box; this.size.set(µ(box.width), µ(box.to - box.from), µ(box.depth)); this.center.set(0, this.y((box.from + box.to) / 2), 0); this.radius = Math.cbrt(this.size.x * this.size.y * this.size.z) * 1.15; this.cloud.position.copy(this.center); this.cloud.scale.copy(this.size);
    const key = JSON.stringify([s.layers, s.kind, s.period, s.periodY, s.latticeAngle, s.superstrate, s.substrate, s.materials.map(m => [m.id, m.color]), box, hidden, this.look.quantity < 0, chosen]); if (key !== this.drawn) { this.drawn = key; this.build(s, box, hidden); }
    const frame = [box.width, box.depth, box.from, box.to].join(); const subject = `${s.kind}|${s.name}`; if (subject !== this.subject) { this.subject = subject; this.framed = frame; this.aim('perspective'); } else if (frame !== this.framed) { this.framed = frame; if (!this.moved && !this.drag) this.aim(this.from); }
    this.handles(); if (sphere !== this.sphere || this.lobe.userData.radius !== this.radius) { this.sphere = sphere; this.far(); } this.lobe.position.copy(this.middle(s)); if (this.pointed !== `${frame},${this.base}`) { this.pointed = `${frame},${this.base}`; this.point(); } this.uniforms(); this.dirty = true;
  }
  private build(s: Structure, box: Box, hidden: Record<string, boolean>) {
    this.empty(this.parts); const alone = this.look.quantity < 0, half = this.size.clone().multiplyScalar(0.5 + 1e-6), clip = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v => { const n = new THREE.Vector3(...v as [number, number, number]); return new THREE.Plane(n, Math.abs(n.dot(half)) - n.dot(this.center)); });
    const paint = (id: string, faint: number, on = false) => { const colour = s.materials.find(m => m.id === id)?.color ?? 'transparent'; return colour === 'transparent' ? null : { mesh: new THREE.MeshStandardMaterial({ color: colour, emissive: on ? PICK : '#000000', emissiveIntensity: on ? 0.22 : 0, roughness: 0.75, transparent: !alone || faint < 1, opacity: alone ? faint : on ? 0.16 : 0.09, depthWrite: alone && faint > 0.9, side: THREE.DoubleSide, clippingPlanes: clip }), line: new THREE.LineBasicMaterial({ color: on ? PICK : alone ? this.colours.line : colour, transparent: true, opacity: on ? 1 : alone ? 0.35 : 0.75, clippingPlanes: clip }) }; };
    const put = (g: THREE.BufferGeometry, look: ReturnType<typeof paint>, spots: THREE.Vector3[], pick: Selection, full: boolean, lines?: THREE.BufferGeometry) => { if (!look) { g.dispose(); lines?.dispose(); return; } const edges = lines ?? new THREE.EdgesGeometry(g, 25); for (const p of spots) { const m = new THREE.Mesh(g, look.mesh), l = new THREE.LineSegments(edges, look.line); m.position.copy(p); l.position.copy(p); m.userData = { pick, full }; l.renderOrder = 3; this.parts.add(m, l); } };
    /** Holes filled with air keep an outline that can be grabbed. */
    const hollow = (on: boolean) => ({ mesh: new THREE.MeshStandardMaterial({ color: this.colours.line, transparent: true, opacity: on ? 0.14 : 0.05, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip }), line: new THREE.LineBasicMaterial({ color: on ? PICK : this.colours.line, transparent: true, opacity: on ? 1 : 0.55, clippingPlanes: clip }) });
    const same = (p: Selection) => JSON.stringify(p) === JSON.stringify(this.chosen); const slab = (id: string, from: number, to: number, faint: number, pick: Selection) => { const a = Math.max(from, box.from), b = Math.min(to, box.to); if (b > a) put(new THREE.BoxGeometry(this.size.x, µ(b - a), this.size.z), paint(id, faint, faint > 0.2 && same(pick)), [new THREE.Vector3(0, this.y((a + b) / 2), 0)], faint > 0.2 ? pick : undefined!, faint > 0.9); };
    slab(s.superstrate, box.from, 0, 0.16, { type: 'superstrate' }); slab(s.substrate, totalHeight(s), box.to, 0.95, { type: 'substrate' });
    for (const { layer: l, top } of placed(s)) {
      const low = top + l.thickness; if (low <= box.from || top >= box.to) continue; slab(l.material, top, low, l.shapes.length ? 0.25 : 0.95, { type: 'layer', layer: l.id });
      for (const q of l.shapes) { if (hidden[q.id]) continue; const spots: THREE.Vector3[] = [], n = isAlone(s.kind) ? 0 : Math.min(30, Math.ceil(box.width / s.period / 2 + 0.5)), k = s.kind === 'crossed' ? Math.min(6, Math.ceil(box.depth / s.periodY / 2 + 0.5)) : 0, a = s.latticeAngle * Math.PI / 180, solid = isSolid(s.kind), span = solid ? spread(q, 0) : extent(q), deep = spread(q, 1), pick: Selection = { type: 'shape', layer: l.id, shape: q.id };
        for (let j = -k; j <= k; j++) for (let i = -n - (k && a !== Math.PI / 2 ? k : 0); i <= n + (k && a !== Math.PI / 2 ? k : 0); i++) { const x = i * s.period + j * s.periodY * Math.cos(a), y = j * s.periodY * Math.sin(a); if (x + span[1] > -box.width / 2 && x + span[0] < box.width / 2 && (!k || y + deep[1] > -box.depth / 2 && y + deep[0] < box.depth / 2)) spots.push(new THREE.Vector3(µ(x), this.y(top), µ(k ? y : 0))); }
        put(solid ? pillar(q, l.thickness) : ridge(q, l.thickness, box.depth), paint(q.material, 1, same(pick)) ?? hollow(same(pick)), spots, pick, true, solid && q.profile !== 'trapezoid' ? wire(q, l.thickness) : undefined); }
    }
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(this.size.x, this.size.y, this.size.z)), new THREE.LineBasicMaterial({ color: this.colours.line, transparent: true, opacity: 0.3 })); frame.position.copy(this.center); this.parts.add(frame);
  }
  show(volume: Volume | null, look: Solid) {
    const old = this.look, fresh = volume !== this.volume; this.look = look; this.volume = volume; this.parts.visible = look.parts || look.quantity < 0;
    if (fresh || old.quantity !== look.quantity) {
      this.texture?.dispose(); this.texture = null;
      if (volume && look.quantity >= 0) { const [nx, ny, nz] = volume.info.size, n = nx * ny * nz, part = volume.data.subarray(look.quantity * n, (look.quantity + 1) * n), clean = part.some(v => !Number.isFinite(v)) ? part.map(v => Number.isFinite(v) ? v : 0) : part.slice(); const t = new THREE.Data3DTexture(clean, nx, ny, nz); t.format = THREE.RedFormat; t.type = THREE.FloatType; t.unpackAlignment = 1; t.minFilter = t.magFilter = this.renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; this.texture = t; }
    }
    this.uniforms(); if (fresh || (['orders', 'labels', 'flow', 'weakest', 'quantity'] as const).some(k => old[k] !== look[k]) || !this.arrows.children.length) this.pointed = ''; this.dirty = true;
  }
  private arrow(d: THREE.Vector3, from: THREE.Vector3, length: number, colour: string, text: string) { if (d.lengthSq() < 1e-15) return; const a = new THREE.ArrowHelper(d.normalize(), from, length, colour, Math.min(length * 0.24, this.radius * 0.045), Math.min(length * 0.11, this.radius * 0.02)); a.traverse(o => { o.userData.text = text; }); this.arrows.add(a); }
  private label(name: string, at: THREE.Vector3, colour: string, text: string) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); if (!g) return; c.width = 256; c.height = 52; g.font = '600 30px system-ui, sans-serif'; const w = Math.min(252, g.measureText(name).width + 22); g.fillStyle = this.colours.tag; g.beginPath(); g.roundRect((256 - w) / 2, 2, w, 48, 8); g.fill(); g.textAlign = 'center'; g.fillStyle = colour; g.fillText(name, 128, 37, 240);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); s.position.copy(at); s.scale.set(this.radius * 0.24, this.radius * 0.24 * 52 / 256, 1); s.renderOrder = 10; s.userData.text = text; this.arrows.add(s);
  }
  private point() {
    this.empty(this.arrows); const v = this.volume, look = this.look; if (!v) return; const f = { ...v.info, from: this.box.from, to: this.box.to }, L = this.radius * 0.3, crossed = f.size[1] > 1, turn = (d: number[]) => new THREE.Vector3(d[0], -d[2], d[1]), lift = (p: THREE.Vector3, up: boolean) => p.clone().add(new THREE.Vector3(0, (up ? 1 : -1) * this.radius * 0.045, 0)), gold = this.colours.re[3];
    if (look.orders) { const d = turn(f.incident), at = new THREE.Vector3(0, this.y(f.from), 0).addScaledVector(d, -L); this.arrow(d.clone(), at, L, gold, 'Incident light'); if (look.labels) this.label('Incident', at.clone().add(new THREE.Vector3(-this.radius * 0.17, 0, 0)), this.colours.text, 'Incident light');
      for (const o of f.arrows) { if (o.power < look.weakest) continue; const w = turn(o.direction), start = new THREE.Vector3(0, this.y(o.up ? f.from : f.to), 0), name = `${o.up ? 'R' : 'T'} ${crossed ? `${signed(o.m)}, ${signed(o.n)}` : signed(o.m)}`, text = `${o.up ? 'Reflected' : 'Transmitted'} order ${crossed ? `(${signed(o.m)}, ${signed(o.n)})` : signed(o.m)}: ${(100 * o.power).toFixed(2)} % of the power`; this.arrow(w.clone(), start, L, this.colours.re[1], text); if (look.labels) this.label(name, lift(start.clone().addScaledVector(w, L), o.up), this.colours.text, text); } }
    if (look.flow) { const [nx, ny, nz] = f.size, n = nx * ny * nz, gap = Math.min(this.size.x, this.size.y) / 6, S = (k: number, i: number) => v.data[(12 + k) * n + i];
      for (let a = 1; a <= 7; a++) for (let b = 1; b <= 3; b++) for (let c = 1; c <= 6; c++) { const i = Math.floor(a / 8 * nx), j = ny === 1 ? 0 : Math.floor(b / 4 * ny), k = Math.floor(c / 7 * nz), at = (k * ny + j) * nx + i, x = S(0, at), y = S(1, at), z = S(2, at), m = Math.hypot(x, y, z); if (m < Math.max(1e-8, f.peaks[2] * 0.01)) continue; this.arrow(turn([x, y, z]), new THREE.Vector3(µ(((i + 0.5) / nx - 0.5) * f.width), this.y(f.from + (k + 0.5) / nz * (f.to - f.from)), µ((b / 4 - 0.5) * f.depth)), gap * (0.35 + 0.65 * Math.sqrt(m / (f.peaks[2] || 1))), this.colours.line, `Energy flow ${m.toPrecision(3)} of the incident intensity`); } }
  }
  /** Middle of everything that is not a flat layer. */
  private middle(s: Structure) { const z = placed(s).flatMap(({ layer: l, top }) => l.shapes.flatMap(q => ends(q, l.thickness).map(v => top + v))); return new THREE.Vector3(0, this.y(z.length ? (Math.min(...z) + Math.max(...z)) / 2 : this.base / 2), 0); }
  /** Handles around the chosen shape: one on each side, an arrow for the height and a knob for turning. */
  private handles() {
    const g = this.gizmo, s = this.s, f = s && findShape(s, this.chosen), before = this.drag; this.empty(g); g.visible = !!f && this.mode === 'edit'; if (!s || !f || !g.visible) return; const { layer: l, shape: q } = f, solid = isSolid(s.kind), top = placed(s).find(p => p.layer.id === l.id)!.top, [up, low] = ends(q, l.thickness), high = this.y(top + up), foot = this.y(top + low), half = (high + foot) / 2;
    const flat = q.profile === 'trapezoid', tw = flat ? q.topWidth : 0, td = flat ? q.topDepth : 0, sk = flat ? q.skew : 0, [x0, x1] = solid ? [Math.min(-q.width / 2, sk - tw / 2), Math.max(q.width / 2, sk + tw / 2)] : extent(q).map(v => v - q.x), y1 = solid ? Math.max(q.depth, td) / 2 : 0, spot = (u: number, v: number, y: number) => { const [a, b] = turned(q, u, v); return new THREE.Vector3(µ(q.x + a), y, µ((solid ? q.y : 0) + b)); };
    const knob = (at: THREE.Vector3, colour: string, grab: Drag['what'], axis: THREE.Vector3 | undefined, text: string, shape: THREE.BufferGeometry = new THREE.SphereGeometry(1, 16, 12)) => { const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: colour, depthTest: false, transparent: true, opacity: before && before.what !== grab ? 0.35 : 1 })); m.position.copy(at); m.renderOrder = 20; m.userData = { grab, axis, text, fixed: true }; g.add(m); return m; };
    const way = (u: number, v: number) => { const [a, b] = turned(q, u, v); return new THREE.Vector3(a, 0, b); }, tall = new THREE.Vector3(0, 1, 0); knob(spot(x1, 0, half), AXES.x, 'x+', way(1, 0), 'Drag to change the width'); knob(spot(x0, 0, half), AXES.x, 'x-', way(-1, 0), 'Drag to change the width');
    if (solid) { knob(spot(0, y1, half), AXES.y, 'y+', way(0, 1), 'Drag to change the depth'); knob(spot(0, -y1, half), AXES.y, 'y-', way(0, -1), 'Drag to change the depth'); knob(spot(0, 0, foot), AXES.z, 'z-', tall.clone().negate(), 'Drag to move the lower end'); }
    knob(spot(sk, 0, high), AXES.z, 'z+', tall, 'Drag to change the height'); if (!solid) return; const reach = this.radius * 0.13, end = spot(sk, 0, high + reach), line = (p: THREE.Vector3[], colour: string) => { const o = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: colour, depthTest: false, transparent: true, opacity: 0.8 })); o.renderOrder = 19; g.add(o); };
    line([spot(sk, 0, high), end], AXES.z); knob(end, AXES.z, 'lift', tall, 'Drag to move up or down', new THREE.ConeGeometry(1.35, 3.2, 16));
    if (!isRound(q)) { const at = spot(Math.max(x1, 0) + reach * 1000 * 0.8, 0, foot); line([spot(x1, 0, foot), at], PICK); knob(at, PICK, 'turn', undefined, 'Drag to turn'); }
  }
  /** Redraws the handles after the tool or the reader's rights changed. */
  retool(mode: Mode, snap: number) { this.snap = snap; if (mode === this.mode) return; this.mode = mode; this.handles(); this.dirty = true; }
  /** Light sent out by a single object. The distance from the middle shows the power in that direction. */
  private far() {
    const f = this.sphere, m = this.lobe; m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.userData.radius = this.radius; m.visible = !!f; if (!f) return; const n = f.around, rows = f.polar.map((p, i) => ({ p: p * Math.PI / 180, i })).sort((a, b) => a.p - b.p), most = Math.max(...f.values) || 1, R = this.radius * 0.55, at: number[] = [], colour: number[] = [], index: number[] = [], ramp = [...this.colours.abs, this.colours.abs[3]].map(rgb), c = new THREE.Color();
    for (const { p, i } of rows) for (let j = 0; j < n; j++) { const v = Math.max(0, f.values[i * n + j]) / most, a = 2 * Math.PI * j / n; at.push(R * v * Math.sin(p) * Math.cos(a), -R * v * Math.cos(p), R * v * Math.sin(p) * Math.sin(a)); const k = Math.min(2, Math.floor(v * 3)), w = ramp[k].clone().lerp(ramp[k + 1], v * 3 - k); c.setRGB(w.x, w.y, w.z, THREE.SRGBColorSpace); colour.push(c.r, c.g, c.b); }
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; index.push(a, b, a + n, a + n, b, b + n); }
    m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3)); m.geometry.setIndex(index); m.geometry.computeVertexNormals();
  }
  /** Points the camera, far enough away for the box and its arrows. */
  aim(view: Camera) {
    this.from = view; this.moved = false; const { x, y, z } = this.size, flat = Math.hypot(x, z), arrows = this.look.orders && this.look.quantity >= 0 ? 0.75 * this.radius : 0.15 * this.radius, [tall, wide] = view === 'front' ? [y + arrows, x] : view === 'side' ? [y + arrows, z] : view === 'top' ? [z, x] : [0.85 * y + 0.42 * flat + 0.8 * arrows, flat], d = 0.5 * (view === 'front' ? z : view === 'side' ? x : view === 'top' ? y : flat * 0.5);
    const r = Math.max(tall, wide / this.camera.aspect) * 1.12 / (2 * Math.tan(19 * Math.PI / 180)) + d, o = view === 'front' ? [0, 0, 1] : view === 'side' ? [1, 0, 0.0005] : view === 'top' ? [0, 1, 0.0005] : [0.5, 0.42, 0.76];
    this.controls.target.copy(this.center); this.camera.position.copy(this.center).add(new THREE.Vector3(...o as [number, number, number]).multiplyScalar(r)); this.camera.near = r / 200; this.camera.far = r * 30; this.camera.updateProjectionMatrix(); this.controls.minDistance = r * 0.05; this.controls.maxDistance = r * 6; this.controls.update(); this.dirty = true;
  }
  zoom(k: number) { this.moved = true; this.camera.position.sub(this.controls.target).multiplyScalar(k).add(this.controls.target); this.controls.update(); this.dirty = true; }
  /** The present picture as a PNG. */
  picture() { this.fit(); this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }
  dispose() { this.dead = true; cancelAnimationFrame(this.frame); this.resizer.disconnect(); this.watcher.disconnect(); this.controls.dispose(); const el = this.renderer.domElement; this.host.removeEventListener('wheel', this.onWheel, { capture: true }); el.removeEventListener('webglcontextlost', this.onLost); this.host.removeEventListener('pointerdown', this.onDown, { capture: true }); el.removeEventListener('pointerup', this.onUp); el.removeEventListener('pointercancel', this.onUp); el.removeEventListener('pointermove', this.onMove); el.removeEventListener('pointerleave', this.onLeave); this.empty(this.parts); this.empty(this.arrows); this.empty(this.gizmo); this.lobe.geometry.dispose(); this.lobe.material.dispose(); for (const m of [this.cloud, ...this.slices]) { m.geometry.dispose(); m.material.dispose(); } this.texture?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); el.remove(); }
}
