/** The 3D drawing: structure, field cloud or slices, and arrows. Units are µm; x points right, y towards the viewer and depth down. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { outline, signed, type Shape, type Structure } from '../../lib/workbench/model';
import { placed, totalHeight } from '../../lib/workbench/edit';
import { QUANTITIES, valueAt, type Box, type Solid } from '../../lib/workbench/solid';
import type { Volume } from '../../lib/workbench/engine';

export type Palette = { back: string; line: string; tag: string; text: string; abs: string[]; re: string[] };
export type Camera = 'perspective' | 'front' | 'side' | 'top';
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
/** Solid between the plan at the bottom and the plan at the top. */
function pillar(q: Shape, thickness: number) {
  const round = q.plan === 'ellipse', n = round ? 40 : 4, corner = (i: number) => { const t = 2 * Math.PI * i / n; return round ? [Math.cos(t), Math.sin(t)] : q.plan === 'diamond' ? [[1, 0], [0, 1], [-1, 0], [0, -1]][i % 4] : [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4]; };
  const ring = (w: number, d: number, dx: number, y: number) => Array.from({ length: n }, (_, i) => { const [u, v] = corner(i); return new THREE.Vector3(µ(q.x + dx + u * w / 2), y, µ(q.y + v * d / 2)); }), top = ring(q.topWidth, q.topDepth, q.skew, 0), low = ring(q.width, q.depth, 0, -µ(thickness)), out: number[] = [], tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => out.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(top[i], top[j], low[i]); tri(low[i], top[j], low[j]); if (i > 1) { tri(top[0], top[i], top[i - 1]); tri(low[0], low[i - 1], low[i]); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
}

export class SolidScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(38, 1, 0.001, 1000); private controls: OrbitControls; private cloud = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cloud()); private slices = [0, 1, 2].map(() => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), slice())); private parts = new THREE.Group(); private arrows = new THREE.Group();
  private texture: THREE.Data3DTexture | null = null; private volume: Volume | null = null; private look: Solid; private box: Box = { width: 1000, depth: 1000, from: 0, to: 1000 }; private center = new THREE.Vector3(); private size = new THREE.Vector3(1, 1, 1); private radius = 1; private framed = ''; private drawn = ''; private colours: Palette; private frame = 0; private dirty = true; private seen = true; private dead = false; private lost = false; private from: Camera = 'perspective'; private moved = false; private resizer: ResizeObserver; private watcher: IntersectionObserver; private ray = new THREE.Raycaster();
  /** Lets the plain wheel zoom; otherwise it scrolls the page. */ wheel = false;
  constructor(private host: HTMLElement, look: Solid, colours: Palette, private onFail: (m: string) => void, private onRead: (text: string) => void) {
    this.look = look; this.colours = colours; this.renderer = new THREE.WebGLRenderer({ antialias: true }); this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio)); this.renderer.localClippingEnabled = true; const el = this.renderer.domElement; el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab'; el.setAttribute('role', 'img'); host.prepend(el);
    host.addEventListener('wheel', this.onWheel, { capture: true, passive: true }); this.controls = new OrbitControls(this.camera, el); this.controls.enableDamping = true; this.controls.addEventListener('change', () => { this.dirty = true; }); this.controls.addEventListener('start', () => { this.moved = true; });
    this.cloud.visible = false; this.cloud.renderOrder = 2; const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(3, 6, 5); this.scene.add(this.cloud, ...this.slices, this.parts, this.arrows, new THREE.HemisphereLight('#ffffff', '#8890a0', 1.7), sun);
    el.addEventListener('webglcontextlost', this.onLost); el.addEventListener('pointermove', this.onMove); el.addEventListener('pointerleave', this.onLeave); this.resizer = new ResizeObserver(() => this.resize()); this.resizer.observe(host); this.watcher = new IntersectionObserver(e => { this.seen = e[0]?.isIntersecting ?? true; this.dirty = true; }); this.watcher.observe(host); this.recolour(colours); this.resize(); this.loop();
  }
  private onWheel = (e: WheelEvent) => { if (!this.wheel && !e.ctrlKey && !e.metaKey) e.stopPropagation(); };
  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; this.onFail('The 3D view lost its graphics memory. Open it again.'); };
  private onLeave = () => { this.onRead(''); this.renderer.domElement.title = ''; };
  private onMove = (e: PointerEvent) => {
    if (e.buttons) return; const r = this.renderer.domElement.getBoundingClientRect(); this.scene.updateMatrixWorld(true); this.ray.params.Line.threshold = this.radius * 0.015; this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera);
    const arrow = this.ray.intersectObjects(this.arrows.children, true).find(h => h.object.userData.text); this.renderer.domElement.title = arrow?.object.userData.text ?? ''; if (arrow) return this.onRead(arrow.object.userData.text);
    const cut = this.look.as === 'slices' && this.volume && this.look.quantity >= 0 ? this.ray.intersectObjects(this.slices)[0] : undefined; if (!cut) return this.onRead(''); const p = cut.point, x = p.x * 1000, y = p.z * 1000, z = -p.y * 1000, v = valueAt(this.volume!, this.look.quantity, x, y, z), n = (q: number) => String(Math.round(q)).replace('-', '−'); this.onRead(`x ${n(x)}   y ${n(y)}   z ${n(z)} nm   ${v === null ? 'no value' : v.toPrecision(3)}`);
  };
  private loop = () => { if (this.dead) return; if (this.seen && !document.hidden && !this.lost && (this.controls.update() || this.dirty)) { this.renderer.render(this.scene, this.camera); this.dirty = false; } this.frame = requestAnimationFrame(this.loop); };
  private resize() { const { width, height } = this.host.getBoundingClientRect(); if (!width || !height) return; const old = this.camera.aspect; this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); this.renderer.setSize(width, height, false); if (!this.moved && this.framed && Math.abs(old / this.camera.aspect - 1) > 0.02) this.aim(this.from); this.dirty = true; }
  private empty(g: THREE.Group) { g.traverse(o => { const m = o as THREE.Mesh; if (!(o instanceof THREE.Sprite)) m.geometry?.dispose(); for (const q of [m.material].flat()) if (q) { (q as THREE.SpriteMaterial).map?.dispose(); q.dispose(); } }); g.clear(); }

  recolour(c: Palette) { this.colours = c; this.renderer.setClearColor(new THREE.Color(c.back)); this.drawn = ''; this.uniforms(); this.dirty = true; }
  private uniforms() {
    const q = QUANTITIES[this.look.quantity], both = q?.signed ? 1 : 0, list = both ? this.colours.re : [...this.colours.abs, this.colours.abs[3]], peak = this.look.limit ?? this.volume?.info.peaks[this.look.quantity] ?? 1;
    for (const m of [this.cloud, ...this.slices]) { const u = m.material.uniforms; u.grid.value = this.texture; u.peak.value = peak; u.both.value = both; u.ramp.value = list.map(rgb); u.opacity.value = this.look.opacity; } const u = this.cloud.material.uniforms; u.threshold.value = this.look.threshold; u.density.value = this.look.density; u.extent.value.copy(this.size);
    const on = !!this.texture; this.cloud.visible = on && this.look.as === 'cloud'; for (const m of this.slices) m.visible = on && this.look.as === 'slices';
    const [x, y, z] = this.look.at, spots: [THREE.Euler, THREE.Vector3][] = [[new THREE.Euler(0, Math.PI / 2, 0), new THREE.Vector3(x - 0.5, 0, 0)], [new THREE.Euler(), new THREE.Vector3(0, 0, y - 0.5)], [new THREE.Euler(-Math.PI / 2, 0, 0), new THREE.Vector3(0, 0.5 - z, 0)]];
    this.slices.forEach((m, i) => { const place = new THREE.Matrix4().compose(spots[i][1], new THREE.Quaternion().setFromEuler(spots[i][0]), new THREE.Vector3(1, 1, 1)); m.material.uniforms.place.value = place; m.matrixAutoUpdate = false; m.matrix.compose(this.center, new THREE.Quaternion(), this.size).multiply(place); m.matrixWorldNeedsUpdate = true; });
  }
  /** Structure and window; the camera only jumps when the window changes. */
  draw(s: Structure, box: Box, hidden: Record<string, boolean>) {
    this.box = box; this.size.set(µ(box.width), µ(box.to - box.from), µ(box.depth)); this.center.set(0, -µ(box.from + box.to) / 2, 0); this.radius = Math.cbrt(this.size.x * this.size.y * this.size.z) * 1.15; this.cloud.position.copy(this.center); this.cloud.scale.copy(this.size);
    const key = JSON.stringify([s.layers, s.kind, s.period, s.periodY, s.latticeAngle, s.superstrate, s.substrate, s.materials.map(m => [m.id, m.color]), box, hidden, this.look.quantity < 0]); if (key !== this.drawn) { this.drawn = key; this.build(s, box, hidden); }
    const frame = [box.width, box.depth, box.from, box.to].join(); if (frame !== this.framed) { this.framed = frame; this.aim('perspective'); } this.uniforms(); this.dirty = true;
  }
  private build(s: Structure, box: Box, hidden: Record<string, boolean>) {
    this.empty(this.parts); const alone = this.look.quantity < 0, half = this.size.clone().multiplyScalar(0.5 + 1e-6), clip = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v => { const n = new THREE.Vector3(...v as [number, number, number]); return new THREE.Plane(n, Math.abs(n.dot(half)) - n.dot(this.center)); });
    const paint = (id: string, faint: number) => { const colour = s.materials.find(m => m.id === id)?.color ?? 'transparent'; return colour === 'transparent' ? null : { mesh: new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75, transparent: true, opacity: alone ? faint : 0.09, depthWrite: alone && faint > 0.9, side: THREE.DoubleSide, clippingPlanes: clip }), line: new THREE.LineBasicMaterial({ color: alone ? this.colours.line : colour, transparent: true, opacity: alone ? 0.35 : 0.75, clippingPlanes: clip }) }; };
    const put = (g: THREE.BufferGeometry, look: ReturnType<typeof paint>, spots: THREE.Vector3[]) => { if (!look) { g.dispose(); return; } const edges = new THREE.EdgesGeometry(g, 25); for (const p of spots) { const m = new THREE.Mesh(g, look.mesh), l = new THREE.LineSegments(edges, look.line); m.position.copy(p); l.position.copy(p); l.renderOrder = 3; this.parts.add(m, l); } };
    const slab = (id: string, from: number, to: number, faint: number) => { const a = Math.max(from, box.from), b = Math.min(to, box.to); if (b > a) put(new THREE.BoxGeometry(this.size.x, µ(b - a), this.size.z), paint(id, faint), [new THREE.Vector3(0, -µ(a + b) / 2, 0)]); };
    slab(s.superstrate, box.from, 0, 0.16); slab(s.substrate, totalHeight(s), box.to, 0.95);
    for (const { layer: l, top } of placed(s)) {
      const low = top + l.thickness; if (low <= box.from || top >= box.to) continue; slab(l.material, top, low, l.shapes.length ? 0.25 : 0.95);
      for (const q of l.shapes) { if (hidden[q.id]) continue; const spots: THREE.Vector3[] = [], n = s.kind === 'finite' ? 0 : Math.min(30, Math.ceil(box.width / s.period / 2 + 0.5)), k = s.kind === 'crossed' ? Math.min(6, Math.ceil(box.depth / s.periodY / 2 + 0.5)) : 0, a = s.latticeAngle * Math.PI / 180;
        for (let j = -k; j <= k; j++) for (let i = -n - (k && a !== Math.PI / 2 ? k : 0); i <= n + (k && a !== Math.PI / 2 ? k : 0); i++) { const x = i * s.period + j * s.periodY * Math.cos(a), y = j * s.periodY * Math.sin(a); if (Math.abs(x + q.x) - Math.max(q.width, q.topWidth) / 2 - Math.abs(q.skew) < box.width / 2 && Math.abs(y + q.y) - Math.max(q.depth, q.topDepth) / 2 < box.depth / 2 || k === 0 && Math.abs(x + q.x) - Math.max(q.width, q.topWidth) / 2 - Math.abs(q.skew) < box.width / 2) spots.push(new THREE.Vector3(µ(x), -µ(top), µ(k ? y : 0))); }
        put(s.kind === 'crossed' ? pillar(q, l.thickness) : ridge(q, l.thickness, box.depth), paint(q.material, 1), spots); }
    }
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(this.size.x, this.size.y, this.size.z)), new THREE.LineBasicMaterial({ color: this.colours.line, transparent: true, opacity: 0.3 })); frame.position.copy(this.center); this.parts.add(frame);
  }
  show(volume: Volume | null, look: Solid) {
    const old = this.look, fresh = volume !== this.volume; this.look = look; this.volume = volume; this.parts.visible = look.parts || look.quantity < 0;
    if (fresh || old.quantity !== look.quantity) {
      this.texture?.dispose(); this.texture = null;
      if (volume && look.quantity >= 0) { const [nx, ny, nz] = volume.info.size, n = nx * ny * nz, part = volume.data.subarray(look.quantity * n, (look.quantity + 1) * n), clean = part.some(v => !Number.isFinite(v)) ? part.map(v => Number.isFinite(v) ? v : 0) : part.slice(); const t = new THREE.Data3DTexture(clean, nx, ny, nz); t.format = THREE.RedFormat; t.type = THREE.FloatType; t.unpackAlignment = 1; t.minFilter = t.magFilter = this.renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; t.needsUpdate = true; this.texture = t; }
    }
    this.uniforms(); if (fresh || (['orders', 'labels', 'flow', 'weakest', 'quantity'] as const).some(k => old[k] !== look[k]) || !this.arrows.children.length) this.point(); this.dirty = true;
  }
  private arrow(d: THREE.Vector3, from: THREE.Vector3, length: number, colour: string, text: string) { if (d.lengthSq() < 1e-15) return; const a = new THREE.ArrowHelper(d.normalize(), from, length, colour, Math.min(length * 0.24, this.radius * 0.045), Math.min(length * 0.11, this.radius * 0.02)); a.traverse(o => { o.userData.text = text; }); this.arrows.add(a); }
  private label(name: string, at: THREE.Vector3, colour: string, text: string) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); if (!g) return; c.width = 256; c.height = 52; g.font = '600 30px system-ui, sans-serif'; const w = Math.min(252, g.measureText(name).width + 22); g.fillStyle = this.colours.tag; g.beginPath(); g.roundRect((256 - w) / 2, 2, w, 48, 8); g.fill(); g.textAlign = 'center'; g.fillStyle = colour; g.fillText(name, 128, 37, 240);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); s.position.copy(at); s.scale.set(this.radius * 0.24, this.radius * 0.24 * 52 / 256, 1); s.renderOrder = 10; s.userData.text = text; this.arrows.add(s);
  }
  private point() {
    this.empty(this.arrows); const v = this.volume, look = this.look; if (!v) return; const f = v.info, L = this.radius * 0.3, crossed = f.size[1] > 1, turn = (d: number[]) => new THREE.Vector3(d[0], -d[2], d[1]), lift = (p: THREE.Vector3, up: boolean) => p.clone().add(new THREE.Vector3(0, (up ? 1 : -1) * this.radius * 0.045, 0)), gold = this.colours.re[3];
    if (look.orders) { const d = turn(f.incident), at = new THREE.Vector3(0, -µ(f.from), 0).addScaledVector(d, -L); this.arrow(d.clone(), at, L, gold, 'Incident light'); if (look.labels) this.label('Incident', at.clone().add(new THREE.Vector3(-this.radius * 0.17, 0, 0)), this.colours.text, 'Incident light');
      for (const o of f.arrows) { if (o.power < look.weakest) continue; const w = turn(o.direction), start = new THREE.Vector3(0, -µ(o.up ? f.from : f.to), 0), name = `${o.up ? 'R' : 'T'} ${crossed ? `${signed(o.m)}, ${signed(o.n)}` : signed(o.m)}`, text = `${o.up ? 'Reflected' : 'Transmitted'} order ${crossed ? `(${signed(o.m)}, ${signed(o.n)})` : signed(o.m)}: ${(100 * o.power).toFixed(2)} % of the power`; this.arrow(w.clone(), start, L, this.colours.re[1], text); if (look.labels) this.label(name, lift(start.clone().addScaledVector(w, L), o.up), this.colours.text, text); } }
    if (look.flow) { const [nx, ny, nz] = f.size, n = nx * ny * nz, gap = Math.min(this.size.x, this.size.y) / 6, S = (k: number, i: number) => v.data[(12 + k) * n + i];
      for (let a = 1; a <= 7; a++) for (let b = 1; b <= 3; b++) for (let c = 1; c <= 6; c++) { const i = Math.floor(a / 8 * nx), j = ny === 1 ? 0 : Math.floor(b / 4 * ny), k = Math.floor(c / 7 * nz), at = (k * ny + j) * nx + i, x = S(0, at), y = S(1, at), z = S(2, at), m = Math.hypot(x, y, z); if (m < Math.max(1e-8, f.peaks[2] * 0.01)) continue; this.arrow(turn([x, y, z]), new THREE.Vector3(µ(((i + 0.5) / nx - 0.5) * f.width), -µ(f.from + (k + 0.5) / nz * (f.to - f.from)), µ((b / 4 - 0.5) * f.depth)), gap * (0.35 + 0.65 * Math.sqrt(m / (f.peaks[2] || 1))), this.colours.line, `Energy flow ${m.toPrecision(3)} of the incident intensity`); } }
  }
  /** Points the camera, far enough away for the box and its arrows. */
  aim(view: Camera) {
    this.from = view; this.moved = false; const { x, y, z } = this.size, flat = Math.hypot(x, z), arrows = this.look.orders && this.look.quantity >= 0 ? 0.75 * this.radius : 0.15 * this.radius, [tall, wide] = view === 'front' ? [y + arrows, x] : view === 'side' ? [y + arrows, z] : view === 'top' ? [z, x] : [0.85 * y + 0.42 * flat + 0.8 * arrows, flat], d = 0.5 * (view === 'front' ? z : view === 'side' ? x : view === 'top' ? y : flat * 0.5);
    const r = Math.max(tall, wide / this.camera.aspect) * 1.12 / (2 * Math.tan(19 * Math.PI / 180)) + d, o = view === 'front' ? [0, 0, 1] : view === 'side' ? [1, 0, 0.0005] : view === 'top' ? [0, 1, 0.0005] : [0.5, 0.42, 0.76];
    this.controls.target.copy(this.center); this.camera.position.copy(this.center).add(new THREE.Vector3(...o as [number, number, number]).multiplyScalar(r)); this.camera.near = r / 200; this.camera.far = r * 30; this.camera.updateProjectionMatrix(); this.controls.minDistance = r * 0.05; this.controls.maxDistance = r * 6; this.controls.update(); this.dirty = true;
  }
  zoom(k: number) { this.moved = true; this.camera.position.sub(this.controls.target).multiplyScalar(k).add(this.controls.target); this.controls.update(); this.dirty = true; }
  /** The present picture as a PNG. */
  picture() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }
  dispose() { this.dead = true; cancelAnimationFrame(this.frame); this.resizer.disconnect(); this.watcher.disconnect(); this.controls.dispose(); const el = this.renderer.domElement; this.host.removeEventListener('wheel', this.onWheel, { capture: true }); el.removeEventListener('webglcontextlost', this.onLost); el.removeEventListener('pointermove', this.onMove); el.removeEventListener('pointerleave', this.onLeave); this.empty(this.parts); this.empty(this.arrows); for (const m of [this.cloud, ...this.slices]) { m.geometry.dispose(); m.material.dispose(); } this.texture?.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); el.remove(); }
}
