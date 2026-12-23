/** The 3D view: which part of space it shows, what it asks the core for, and the shapes it draws. */
import { isAlone, isFlat, isSolid, toScene, type Run, type Scattering, type Sphere, type Structure } from './model';
import { blocker, getMethod, settingsFor } from './methods';
import { placed, totalHeight } from './edit';
import { lit } from './view';
import type { Volume, VolumeRequest } from './engine';

/** In the order in which the core writes the grids. */
export const QUANTITIES = [
  { id: 'E', name: 'Electric field |E|²', unit: '|E|² / |E₀|²' }, { id: 'H', name: 'Magnetic field |H|²', unit: '|H|² / |H₀|²' }, { id: 'S', name: 'Energy flow |S|', unit: '|S| / I₀' }, { id: 'Sz', name: 'Energy flow in depth, Sz', unit: 'Sz / I₀', signed: true },
  { id: 'u', name: 'Stored energy', unit: 'u / u₀' }, { id: 'q', name: 'Absorbed power', unit: 'per µm, / I₀' },
  ...['E', 'H'].flatMap(f => ['x', 'y', 'z'].map(c => ({ id: f + c, name: `${f === 'E' ? 'Electric' : 'Magnetic'} component |${f}${c}|²`, unit: `|${f}${c}|² / |${f}₀|²` }))),
] as { id: string; name: string; unit: string; signed?: boolean }[];
export type Grid = 'coarse' | 'normal' | 'fine';
export type Solid = {
  /** Index into QUANTITIES; −1 shows the structure alone. */ quantity: number; as: 'cloud' | 'slices'; grid: Grid;
  threshold: number; density: number; opacity: number; /** Colour limit; null takes the largest value. */ limit: number | null; parts: boolean; orders: boolean; labels: boolean; flow: boolean; /** Weakest order that gets an arrow. */ weakest: number;
  /** Positions of the three slices, from 0 to 1. */ at: [number, number, number]; /** Depth range in nm; null chooses one. */ from: number | null; to: number | null; /** Mean over many thicknesses of one layer. */ average: { layer: string; spread: number } | null;
  /** Method whose field is shown in structures of three dimensions; null takes the reference. */ method: string | null; /** Draws the light that a single object sends in each direction as a surface. */ far: boolean;
};
export const SOLID: Solid = { quantity: 0, as: 'cloud', grid: 'normal', threshold: 0.15, density: 5, opacity: 0.9, limit: null, parts: true, orders: true, labels: true, flow: false, weakest: 0.005, at: [0.5, 0.5, 0.5], from: null, to: null, average: null, method: null, far: false };

export type Box = { width: number; depth: number; from: number; to: number };
/** One wavelength around the structure. Around a very thick stack only the patterned part is shown. */
export function space(s: Structure, o: Pick<Solid, 'from' | 'to'>): Box {
  const h = totalHeight(s), beam = lit(s), pad = (beam ? 2.5 : s.kind === 'body' ? 0.6 : 1) * s.wavelength, ruled = placed(s).filter(p => p.layer.shapes.length); let from = -pad, to = h + pad;
  if (h > 12 * s.wavelength && ruled.length) { from = Math.max(from, Math.min(...ruled.map(p => p.top)) - pad); to = Math.min(to, Math.max(...ruled.map(p => p.top + p.layer.thickness)) + pad); }
  if (o.from !== null) from = o.from; if (o.to !== null) to = o.to; if (to <= from) to = from + 1;
  const width = isAlone(s.kind) ? s.period : beam ? Math.max(s.period, 5 * beam.radius * s.wavelength + 2 * pad * Math.min(4, Math.abs(Math.tan(s.theta * Math.PI / 180)))) : isFlat(s) ? Math.min(to - from, 4 * s.wavelength) : 3 * s.period;
  return { width, depth: s.kind === 'crossed' ? 3 * s.periodY : s.kind === 'body' ? s.periodY : isFlat(s) ? width : beam ? Math.min(width / 2, to - from) : Math.min(width, 3 * s.period, 2 * (to - from)), from, to };
}
/** Samples per axis. Structures that do not change along y need one there. */
export function samples(s: Structure, b: Box, grid: Grid): [number, number, number] {
  const solid = isSolid(s.kind), n = solid ? { coarse: 32, normal: 48, fine: 80 }[grid] : { coarse: 90, normal: 160, fine: 300 }[grid], w = solid ? [b.width, b.depth, b.to - b.from] : [b.width, b.to - b.from], most = Math.max(...w), k = (v: number) => Math.max(12, Math.round(n * v / most));
  return [k(b.width), solid ? k(b.depth) : 1, k(b.to - b.from)];
}
/** Methods that can fill the space around this structure. Without a third dimension that is always a Fourier method, because it knows all six components everywhere. */
export const fillers = (s: Structure, runs: Run[]) => isSolid(s.kind) ? runs.filter(r => { const m = getMethod(r.method, s.kind); return m && m.kinds.includes(s.kind) && !blocker(m, s); }) : [];
export function volumeRequest(s: Structure, runs: Run[], o: Pick<Solid, 'from' | 'to' | 'grid' | 'average'>, method?: string): VolumeRequest {
  const own = isSolid(s.kind) ? method ?? (s.kind === 'body' ? 'fem' : 'normal') : undefined, id = own ?? (s.kind === 'finite' ? 'aperiodic' : 'li'), run = runs.find(r => r.method === id), b = space(s, o), beam = lit(s), i = o.average ? s.layers.findIndex(l => l.id === o.average!.layer) : -1;
  return { scene: toScene(s), ...(own ? { method: own } : {}), settings: isFlat(s) ? { harmonics: 0 } : settingsFor(getMethod(id)!, s.kind, run?.settings), size: samples(s, b, o.grid), ...b, ...(beam ? { beam } : i >= 0 ? { average: { layer: i, spread: Math.min(o.average!.spread, s.layers[i].thickness / 3.001) } } : {}) };
}
/** Fewer than four samples per wavelength in the densest material hide the fringes. */
export const tooCoarse = (b: Box, size: number[], wavelength: number, index: number) => Math.max(b.width / size[0], (b.to - b.from) / size[2]) > wavelength / index / 4;
/** Value of a quantity at a point given in nm. */
export function valueAt(v: Volume, q: number, x: number, y: number, z: number): number | null {
  const { size: [nx, ny, nz], width, depth, from, to } = v.info, i = Math.floor((x / width + 0.5) * nx), j = ny === 1 ? 0 : Math.floor((y / depth + 0.5) * ny), k = Math.floor((z - from) / (to - from) * nz);
  if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return null; const u = v.data[q * nx * ny * nz + (k * ny + j) * nx + i]; return Number.isFinite(u) ? u : null;
}
/** A smooth closed shape through the calculated directions. The calculation leaves out straight up and down, where the two cuts give the exact value. */
export function rounded(o: Scattering, steps = 90): Sphere | null {
  const f = o.sphere; if (!f?.values.length) return null; const n = f.around, half = n / 2, pole = (cut: [number, number][]) => cut.find(c => c[0] === 0)?.[1], [south, north] = [pole(o.down), pole(o.up)];
  const rows = f.polar.map((p, i) => ({ p, v: f.values.slice(i * n, i * n + n) })).sort((a, b) => a.p - b.p), whole = (p: number, v?: number) => v === undefined ? [] : [{ p, v: Array<number>(n).fill(v) }], across = (k: number, to: (p: number) => number) => rows[k] ? [{ p: to(rows[k].p), v: rows[k].v.map((_, j) => rows[k].v[(j + half) % n]) }] : [];
  const all = [...(south === undefined ? [] : across(0, p => -p)), ...whole(0, south), ...rows, ...whole(180, north), ...(north === undefined ? [] : across(rows.length - 1, p => 360 - p))], at = all.map(r => r.p), slope = (j: number) => { const d = at.slice(1).map((p, i) => (all[i + 1].v[j] - all[i].v[j]) / (p - at[i])); return at.map((_, i) => { const a = d[i - 1] ?? d[i], b = d[i] ?? a; if (a * b <= 0) return 0; const h = at[i] - (at[i - 1] ?? at[i] - 1), k = (at[i + 1] ?? at[i] + 1) - at[i]; return 3 * (h + k) / ((2 * k + h) / a + (k + 2 * h) / b); }); };
  const slopes = Array.from({ length: n }, (_, j) => slope(j)), from = south === undefined ? at[0] : 0, to = north === undefined ? at[at.length - 1] : 180, polar: number[] = [], values: number[] = [];
  for (let k = 0, i = 0; k <= steps; k++) {
    const p = from + (to - from) * k / steps; while (i + 2 < at.length && at[i + 1] < p) i++; const h = at[i + 1] - at[i], u = (p - at[i]) / h; polar.push(p);
    for (let j = 0; j < n; j++) { const a = all[i].v[j], b = all[i + 1].v[j], s = slopes[j]; values.push(Math.max(0, (1 + 2 * u) * (1 - u) ** 2 * a + u * (1 - u) ** 2 * h * s[i] + u * u * (3 - 2 * u) * b + u * u * (u - 1) * h * s[i + 1])); }
  }
  return { polar, around: n, values };
}
