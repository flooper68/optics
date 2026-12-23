/** Geometry of the viewport and the pictures of the field in it. */
import { isAlone, isSolid, toScene, type FieldInfo, type FieldRequest, type Run, type Structure } from './model';
import { getMethod, settingsFor } from './methods';
import { totalHeight } from './edit';
import type { SolveInput } from './engine';

/** Zoom 1 shows the whole calculated region. The offset is measured in nm from the middle of the structure. */
export type View = { zoom: number; x: number; z: number };
export const FIT: View = { zoom: 1, x: 0, z: 0 };
/** Room on each side of a boundary without layers, in nm. */
const BARE = 700;
/** Space shown above and below the structure. It does not depend on the light, so a wavelength sweep keeps its frame. */
export const margin = (s: Structure) => Math.max(Math.round(0.62 * Math.max(s.period, totalHeight(s))), s.layers.length ? 0 : BARE, lit(s) ? Math.round(2.5 * s.wavelength) : 0);
/** A beam is calculated for structures that are uniform along y. */
export const lit = (s: Structure) => isSolid(s.kind) ? undefined : s.beam;
/** Width that has to be on screen in nm: a little more than one period, or the whole beam. */
export function reach(s: Structure): number {
  const b = lit(s); if (!b || isAlone(s.kind)) return 1.15 * s.period; const slope = Math.min(4, Math.abs(Math.tan(s.theta * Math.PI / 180))); return Math.max(1.15 * s.period, 6.4 * b.radius * s.wavelength + 2 * margin(s) * slope);
}
/** Periods to each side of the middle one that a beam's picture covers. */
export const sidePeriods = (s: Structure) => isAlone(s.kind) ? 0 : Math.min(200, Math.max(0, Math.ceil((reach(s) / s.period - 1) / 2)));
export function frame(s: Structure, w: number, h: number, v: View) {
  const t = totalHeight(s), scale = v.zoom * Math.min(h / (t + 2 * margin(s)), w / reach(s)), cx = v.x, cz = t / 2 + v.z;
  return { w, h, scale, cx, cz, X: (x: number) => w / 2 + (x - cx) * scale, Z: (z: number) => h / 2 + (z - cz) * scale, toX: (px: number) => cx + (px - w / 2) / scale, toZ: (py: number) => cz + (py - h / 2) / scale };
}
export type Frame = ReturnType<typeof frame>;
export function limitView(s: Structure, v: View): View {
  const zoom = Math.min(16, Math.max(1, v.zoom)), half = totalHeight(s) / 2 + margin(s), z = half * (1 - 1 / zoom), x = isAlone(s.kind) ? s.period * (1 - 1 / zoom) : lit(s) ? reach(s) / 2 : 3 * s.period; const hold = (a: number, m: number) => Math.min(m, Math.max(-m, a));
  return { zoom, x: hold(v.x, x), z: hold(v.z, z) };
}
/** Zooms while the point under the pointer stays put. */
export function zoomAt(s: Structure, f: Frame, v: View, factor: number, px = f.w / 2, py = f.h / 2): View {
  const zoom = Math.min(16, Math.max(1, v.zoom * factor)); if (zoom === 1) return FIT; const k = f.scale * zoom / v.zoom;
  return limitView(s, { zoom, x: f.toX(px) - (px - f.w / 2) / k, z: f.toZ(py) - (py - f.h / 2) / k - totalHeight(s) / 2 });
}
/** Ruler marks at least `room` pixels apart. */
export function rulerMarks(from: number, to: number, scale: number, room = 56): number[] {
  const raw = room / scale, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(v => v >= raw)!; const out: number[] = []; for (let i = Math.ceil(from / step); i * step <= to; i++) out.push(Number((i * step).toPrecision(8))); return out;
}

export type FieldOptions = { y: number; component: number; /** Depth of a horizontal cut through a structure in three dimensions. */ plan?: number };
export function fieldRequest(s: Structure, o: FieldOptions): FieldRequest {
  if (o.plan !== undefined) { const a = s.periodY * (s.kind === 'crossed' ? Math.sin(s.latticeAngle * Math.PI / 180) : 1), k = 90 / Math.max(s.period, a); return { nx: Math.max(16, Math.round(k * s.period)), nz: Math.max(16, Math.round(k * a)), above: 0, below: 0, y: 0, component: o.component, plan: o.plan }; }
  const m = margin(s), h = totalHeight(s) + 2 * m, solid = isSolid(s.kind), n = solid ? 110 : 230, count = (v: number) => Math.round(Math.min(n, Math.max(48, v)));
  if (lit(s) && s.kind !== 'finite') { const w = reach(s); return { nx: Math.round(Math.min(230, Math.max(6, 460 * s.period / w))), nz: Math.round(Math.min(260, Math.max(48, 460 * h / w))), above: m, below: m, y: 0, component: 0 }; }
  return { nx: count(n * s.period / h), nz: count(n * h / s.period), above: m, below: m, y: solid ? o.y : 0, component: solid ? o.component : 0 };
}
export const runInput = (s: Structure, r: Run): SolveInput => ({ scene: toScene(s), method: r.method, settings: settingsFor(getMethod(r.method)!, s.kind, r.settings) });
/** Mesh and grid methods in two dimensions only know the field inside their own box, so the box grows to fill the picture. In three dimensions the core sees to that. */
export function fieldInput(s: Structure, r: Run, o: FieldOptions): SolveInput {
  const input = runInput(s, r), need = Math.ceil(10 * (margin(s) / s.wavelength + 0.1)) / 10; const boxed = !isSolid(s.kind) && getMethod(r.method)!.uses.includes('padding');
  const beam = lit(s); return { ...input, ...(beam ? { beam, periods: sidePeriods(s) } : {}), settings: boxed ? { ...input.settings, padding: Math.min(3, Math.max(input.settings.padding, need)) } : input.settings, field: fieldRequest(s, o) };
}

export type FieldPart = 'abs' | 're';
export type Picture = { info: FieldInfo; data: Float32Array };
export const RAMPS = { dark: { abs: ['#151518', '#1f4f86', '#338ced', '#d6eaff'], re: ['#7cb8f5', '#338ced', '#24242a', '#e76624', '#f8b48c'] }, light: { abs: ['#ffffff', '#a9cbf3', '#257de0', '#0c2f5c'], re: ['#0f4e96', '#257de0', '#f1eeec', '#f47230', '#9c3d0c'] } };
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const table = (stops: string[]) => Array.from({ length: 256 }, (_, k) => { const p = Math.min(0.99999, k / 255) * (stops.length - 1), i = Math.floor(p), a = rgb(stops[i]), b = rgb(stops[i + 1]); return a.map((v, j) => Math.round(v + (b[j] - v) * (p - i))); });
const TABLES = { dark: { abs: table(RAMPS.dark.abs), re: table(RAMPS.dark.re) }, light: { abs: table(RAMPS.light.abs), re: table(RAMPS.light.re) } };

/** Value shown at sample i, `turn` periods' worth of phase away from the calculated cell. */
export function sample(p: Picture, minus: Picture | undefined, part: FieldPart, i: number, cos = 1, sin = 0) {
  const re = p.data[2 * i] - (minus ? minus.data[2 * i] : 0), im = p.data[2 * i + 1] - (minus ? minus.data[2 * i + 1] : 0); return part === 're' ? re * cos - im * sin : Math.hypot(re, im);
}
/** A colour limit that a few hot points at sharp metal corners cannot blow up. */
export function strength(p: Picture, minus?: Picture): number {
  const n = p.data.length / 2, v = new Float32Array(n); let k = 0; for (let i = 0; i < n; i++) { const a = sample(p, minus, 'abs', i); if (Number.isFinite(a)) v[k++] = a; }
  return k ? v.subarray(0, k).sort()[Math.floor((k - 1) * 0.998)] : 0;
}
/** Paints the periods from..to side by side; `phase` is the phase step from one period to the next, `turn` is added to all of them. */
export function paint(canvas: HTMLCanvasElement, p: Picture, minus: Picture | undefined, part: FieldPart, limit: number, light: boolean, from: number, to: number, phase: number, turn = 0) {
  const { nx, nz } = p.info, count = to - from + 1, w = nx * count; canvas.width = w; canvas.height = nz; const g = canvas.getContext('2d'); if (!g) return; const img = g.createImageData(w, nz), out = img.data, lut = TABLES[light ? 'light' : 'dark'][part];
  for (let c = 0; c < count; c++) { const cos = Math.cos(phase * (from + c) + turn), sin = Math.sin(phase * (from + c) + turn); for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const v = sample(p, minus, part, z * nx + x, cos, sin) / limit; if (!Number.isFinite(v)) continue; const q = lut[Math.max(0, Math.min(255, Math.round((part === 're' ? (v + 1) / 2 : v) * 255)))], at = 4 * (z * w + c * nx + x); out[at] = q[0]; out[at + 1] = q[1]; out[at + 2] = q[2]; out[at + 3] = 255; } }
  g.putImageData(img, 0, 0);
}
/** Reads the picture at a point in nm. */
export function readAt(p: Picture, minus: Picture | undefined, part: FieldPart, x: number, z: number, period: number | null, phase: number): number | null {
  const { info: f } = p, turn = period ? Math.floor((x - f.x0) / period) : 0, u = x - turn * (period ?? 0); const i = Math.floor((u - f.x0) / (f.x1 - f.x0) * f.nx), j = Math.floor((z - f.z0) / (f.z1 - f.z0) * f.nz);
  if (i < 0 || j < 0 || i >= f.nx || j >= f.nz) return null; const v = sample(p, minus, part, j * f.nx + i, Math.cos(phase * turn), Math.sin(phase * turn)); return Number.isFinite(v) ? v : null;
}
