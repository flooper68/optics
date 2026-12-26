/** Turns the stored fields of the solver into pictures: strength as steps of a colour scale, and directions on a coarse raster. */
import { level, type Arrows, type Quantity } from '../field3d/recording';
/** Strength of one quantity at one moment. `from`: place of its first number. */
export function strengths(all: Float32Array, from: number, size: number, q: Quantity, unit: number): Uint8Array { const out = new Uint8Array(size); for (let i = 0; i < size; i++) out[i] = level(q, Math.hypot(all[from + 3 * i], all[from + 3 * i + 1], all[from + 3 * i + 2]) * unit); return out; }
/** Lengths of the vectors of one quantity at one moment. */
export function lengths(all: Float32Array, from: number, size: number, unit: number): Float32Array { const out = new Float32Array(size); for (let i = 0; i < size; i++) out[i] = Math.hypot(all[from + 3 * i], all[from + 3 * i + 1], all[from + 3 * i + 2]) * unit; return out; }
/** Numbers of the stored places next to the wanted ones, for each axis. */
export const nearest = (raster: number[][], wanted: number[][]) => wanted.map((l, a) => l.map(v => raster[a].reduce((b, c, i) => Math.abs(c - v) < Math.abs(raster[a][b] - v) ? i : b, 0)));
export function directions(all: Float32Array, from: number, [nx, ny]: number[], [X, Y, Z]: number[][]): Int8Array {
  return Int8Array.from(Z.flatMap(k => Y.flatMap(j => X.flatMap(i => { const at = from + (i + nx * (j + ny * k)) * 3, v = [all[at], all[at + 1], all[at + 2]], l = Math.hypot(...v); return l ? v.map(c => Math.round(c / l * 127)) : [0, 0, 0]; }))));
}
/** The structure is alike on both sides of y = 0, and the charge below z = 0 is the opposite of the charge above. */
export const SIGNS: Arrows['mirror'] = [[[1, 1, 1], [1, -1, 1], [-1, -1, 1]], [[1, 1, 1], [-1, 1, -1], [1, 1, -1]]];
