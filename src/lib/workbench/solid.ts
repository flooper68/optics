/** The 3D view: which part of space it shows, what it asks the core for, and the shapes it draws. */
import { isFlat, type Structure } from './model';
import { getMethod, settingsFor } from './methods';
import { placed, totalHeight } from './edit';
import { lit } from './view';
import type { Run } from './model';
import type { Volume, VolumeRequest } from './engine';
import { toScene } from './model';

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
};
export const SOLID: Solid = { quantity: 0, as: 'cloud', grid: 'normal', threshold: 0.15, density: 5, opacity: 0.9, limit: null, parts: true, orders: true, labels: true, flow: false, weakest: 0.005, at: [0.5, 0.5, 0.5], from: null, to: null, average: null };

export type Box = { width: number; depth: number; from: number; to: number };
/** One wavelength around the structure. Around a very thick stack only the patterned part is shown. */
export function space(s: Structure, o: Pick<Solid, 'from' | 'to'>): Box {
  const h = totalHeight(s), beam = lit(s), pad = (beam ? 2.5 : 1) * s.wavelength, ruled = placed(s).filter(p => p.layer.shapes.length); let from = -pad, to = h + pad;
  if (h > 12 * s.wavelength && ruled.length) { from = Math.max(from, Math.min(...ruled.map(p => p.top)) - pad); to = Math.min(to, Math.max(...ruled.map(p => p.top + p.layer.thickness)) + pad); }
  if (o.from !== null) from = o.from; if (o.to !== null) to = o.to; if (to <= from) to = from + 1;
  const width = s.kind === 'finite' ? s.period : beam ? Math.max(s.period, 5 * beam.radius * s.wavelength + 2 * pad * Math.min(4, Math.abs(Math.tan(s.theta * Math.PI / 180)))) : isFlat(s) ? Math.min(to - from, 4 * s.wavelength) : 3 * s.period;
  return { width, depth: s.kind === 'crossed' ? 3 * s.periodY : isFlat(s) ? width : beam ? Math.min(width / 2, to - from) : Math.min(width, 3 * s.period, 2 * (to - from)), from, to };
}
/** Samples per axis. Structures that do not change along y need one there. */
export function samples(s: Structure, b: Box, grid: Grid): [number, number, number] {
  const n = s.kind === 'crossed' ? { coarse: 32, normal: 48, fine: 80 }[grid] : { coarse: 90, normal: 160, fine: 300 }[grid], w = s.kind === 'crossed' ? [b.width, b.depth, b.to - b.from] : [b.width, b.to - b.from], most = Math.max(...w), k = (v: number) => Math.max(12, Math.round(n * v / most));
  return [k(b.width), s.kind === 'crossed' ? k(b.depth) : 1, k(b.to - b.from)];
}
/** Volumes always come from the Fourier methods, because these know all six components everywhere. */
export function volumeRequest(s: Structure, runs: Run[], o: Pick<Solid, 'from' | 'to' | 'grid' | 'average'>): VolumeRequest {
  const id = s.kind === 'finite' ? 'aperiodic' : 'li', run = runs.find(r => r.method === id), b = space(s, o), beam = lit(s), i = o.average ? s.layers.findIndex(l => l.id === o.average!.layer) : -1;
  return { scene: toScene(s), settings: isFlat(s) ? { harmonics: 0 } : settingsFor(getMethod(id)!, s.kind, run?.settings), size: samples(s, b, o.grid), ...b, ...(beam ? { beam } : i >= 0 ? { average: { layer: i, spread: Math.min(o.average!.spread, s.layers[i].thickness / 3.001) } } : {}) };
}
/** Fewer than four samples per wavelength in the densest material hide the fringes. */
export const tooCoarse = (b: Box, size: number[], wavelength: number, index: number) => Math.max(b.width / size[0], (b.to - b.from) / size[2]) > wavelength / index / 4;
/** Value of a quantity at a point given in nm. */
export function valueAt(v: Volume, q: number, x: number, y: number, z: number): number | null {
  const { size: [nx, ny, nz], width, depth, from, to } = v.info, i = Math.floor((x / width + 0.5) * nx), j = ny === 1 ? 0 : Math.floor((y / depth + 0.5) * ny), k = Math.floor((z - from) / (to - from) * nz);
  if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return null; const u = v.data[q * nx * ny * nz + (k * ny + j) * nx + i]; return Number.isFinite(u) ? u : null;
}
