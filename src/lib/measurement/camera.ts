/**
 * Picture of a pattern on a camera, built from the orders that the lens catches.
 *
 * The lens cannot pass what it does not catch, so its blur needs no extra number: it follows from the aperture. One plane
 * wave lights the pattern and all orders interfere in the picture, like in a microscope with a laser. The lens has no
 * errors and magnifies enough that light arrives almost straight on the camera. Positions are in nm at the pattern.
 */
import type { Order } from '../workbench/model';
import { add, c, cis, conj, mul, scale, type C } from './complex';
export type Setup = { side: 'reflected' | 'transmitted'; wavelength: number; /** Index of the medium in front of the lens. */ n: number; /** The plane in focus, in nm in front of the surface that the light leaves. */ focus: number; /** Pattern in x and y; its orders have axes of their own. */ crossed: boolean; /** Direction of the light sent in, in degrees. */ phi: number };
export type Wave = { m: number; n: number; /** Radians per nm. */ k: [number, number]; x: C; y: C };
/** The orders as they arrive on the camera. The square of each one is its share of the power. */
export function waves(orders: Order[], s: Setup): Wave[] {
  const k0 = 2 * Math.PI / s.wavelength; return orders.flatMap(o => { const e = s.side === 'reflected' ? o.er : o.et, k = o.k; if (!e || !k) return [];
    const size = Math.hypot(k[0], k[1]), a = s.phi * Math.PI / 180, own = s.crossed && !(o.m === 0 && o.n === 0) && size > 1e-9, [co, si] = !s.crossed ? [1, 0] : own ? [k[0] / size, k[1] / size] : [Math.cos(a), Math.sin(a)], way = s.crossed && s.side === 'reflected' ? -1 : 1;
    const turn = cis(k0 * Math.sqrt(Math.max(0, s.n ** 2 - size ** 2)) * s.focus), p = mul(turn, c(way * e[0], way * e[1])), q = mul(turn, c(e[2], e[3])); return [{ m: o.m, n: o.n, k: [k0 * k[0], k0 * k[1]] as [number, number], x: add(scale(p, co), scale(q, -si)), y: add(scale(p, si), scale(q, co)) }]; });
}
/** One fringe pattern of the picture for each pair of orders that differ by the same step. */
export type Fringe = { k: [number, number]; size: C };
export function fringes(list: Wave[]): Fringe[] {
  const all = new Map<string, Fringe>(); for (const a of list) for (const b of list) { const key = `${a.m - b.m},${a.n - b.n}`, v = add(mul(a.x, conj(b.x)), mul(a.y, conj(b.y))), old = all.get(key); if (old) old.size = add(old.size, v); else all.set(key, { k: [a.k[0] - b.k[0], a.k[1] - b.k[1]], size: v }); } return [...all.values()].filter(f => Math.hypot(...f.size) > 1e-14);
}
const sinc = (x: number) => Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x;
/** The same picture averaged over square pixels of this width. */
export const overPixels = (list: Fringe[], width: number): Fringe[] => list.map(f => ({ k: f.k, size: scale(f.size, sinc(f.k[0] * width / 2) * sinc(f.k[1] * width / 2)) }));
/** Brightness at one point. Its mean over the pattern is the share of the light that the lens catches. */
export const brightness = (list: Fringe[], x: number, y = 0) => list.reduce((t, f) => { const a = f.k[0] * x + f.k[1] * y; return t + f.size[0] * Math.cos(a) - f.size[1] * Math.sin(a); }, 0);
const smallest = (list: Fringe[], size: (k: [number, number]) => number) => { const mean = list.find(f => !f.k[0] && !f.k[1])?.size[0] ?? 0, k = Math.max(0, ...list.filter(f => 2 * Math.hypot(...f.size) > 0.01 * mean).map(f => size(f.k))); return k > 1e-12 ? 2 * Math.PI / k : null; };
/** Finest fringe that carries at least a hundredth of the light, in nm. Null for an even picture. */
export const finest = (list: Fringe[]) => smallest(list, k => Math.hypot(...k));
/** Its shortest repeat along a row or a column of pixels, which decides how close the pixels must be. */
export const finestStep = (list: Fringe[]) => smallest(list, k => Math.max(Math.abs(k[0]), Math.abs(k[1])));
/** (brightest − darkest) / (brightest + darkest) */
export function contrast(v: number[]): number { const a = v.reduce((m, x) => Math.min(m, x), Infinity), b = v.reduce((m, x) => Math.max(m, x), -Infinity); return a + b > 0 ? (b - a) / (a + b) : 0; }
