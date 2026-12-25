/** From the orders of a structure to what an instrument reads, in stages that stay apart. */
import type { Order, Structure } from '../workbench/model';
import { collect } from './collection';
import { abs2, arg, c, conj, mul, type C } from './complex';
import type { Jones, Mueller, Stokes } from './polarization';
import { gauss, poisson, random, smooth, type Kernel } from './signal';
import type { Light, Measurement } from './settings';

/** Index of the medium in which light on this side travels, from an order that leaves at an angle. */
export function indexOf(orders: Order[], side: Measurement['side']): number | null {
  for (const o of [...orders].sort((a, b) => Math.hypot(...(b.k ?? [0, 0])) - Math.hypot(...(a.k ?? [0, 0])))) { const a = side === 'reflected' ? o.angleR : o.angleT, k = o.k && Math.hypot(...o.k); if (a !== null && k && k > 1e-6 && Math.abs(a) > 1e-3) return k / Math.sin(Math.abs(a) * Math.PI / 180); } return null;
}
/** What the cone catches of one calculation. */
export const catchOrders = (orders: Order[], m: Measurement, n = 1) => collect(orders, { side: m.side, na: m.na / n, axis: m.axis, dark: m.dark, order: m.order ?? undefined });

export type Stages = { /** Everything that leaves on this side. */ sample: (number | null)[]; /** What the cone catches. */ caught: (number | null)[]; /** The same with the width of the spectrometer. */ expected: (number | null)[]; /** Made-up readings divided by a made-up reference. */ readings: (number | null)[] | null; /** Standard deviation of one such reading. */ error: (number | null)[]; coarse: boolean; cut: number };
/** `x` rises. Points without a result stay empty. Smoothing needs every point, so it waits until the sweep is complete. */
export function stages(x: number[], all: (number | null)[], caught: (number | null)[], m: Measurement, spectral: boolean): Stages {
  const full = caught.every(v => v !== null), wide = spectral && m.width > 0; let cut = 0;
  const expected = !wide ? caught : full ? x.map(at => { const s = smooth(x, caught as number[], at, m.kernel, m.width); if (s.lost > 0.05) { cut++; return null; } return s.value; }) : caught.map(() => null);
  const r = random(m.seed), draw = (share: number) => poisson(share * m.electrons, r) + m.read * gauss(r), error = expected.map(v => v === null ? null : Math.sqrt((v * m.electrons + m.read ** 2) + v * v * (m.electrons + m.read ** 2)) / m.electrons);
  // Sample and reference are read once at every point. Both have noise of their own.
  const readings = m.noise ? expected.map(v => { if (v === null) return null; const s = draw(v), ref = draw(1); return ref > 0 ? s / ref : null; }) : null, gap = Math.max(0, ...x.slice(1).map((v, i) => v - x[i]));
  return { sample: all, caught, expected, readings, error, coarse: wide && gap > m.width / 2, cut };
}

/** The same structure in light whose field lies in the plane of incidence, or across it. */
export const polarized = (s: Structure, way: 'p' | 's'): Structure => ({ ...s, polarization: way === 'p' ? 'TM' : 'TE', psi: way === 'p' ? 0 : 90, circular: undefined, beam: undefined });
/** Output of one order for p light and for s light, side by side: [p from p, p from s, s from p, s from s]. */
export function jonesOfOrder(p: Order | undefined, s: Order | undefined, side: Measurement['side']): Jones | null {
  const a = side === 'reflected' ? p?.er : p?.et, b = side === 'reflected' ? s?.er : s?.et; return a && b ? [c(a[0], a[1]), c(b[0], b[1]), c(a[2], a[3]), c(b[2], b[3])] : null;
}
export const lights: Record<Light, Stokes> = { p: [1, 1, 0, 0], s: [1, -1, 0, 0], diagonal: [1, 0, 1, 0], right: [1, 0, 0, 1], none: [1, 0, 0, 0] };

export type Pair = { p: number; s: number; cross: C };
/** |rp|², |rs|² and rp rs* of a sample that keeps p and s apart. These add up when light of several colours falls on one pixel; Ψ and Δ do not. */
export const pairOf = (j: Jones): Pair => ({ p: abs2(j[0]), s: abs2(j[3]), cross: mul(j[0], conj(j[3])) });
/** The Mueller matrix of averaged light, for a sample that keeps p and s apart. */
export const muellerOfPair = ({ p, s, cross: [re, im] }: Pair): Mueller => [(p + s) / 2, (p - s) / 2, 0, 0, (p - s) / 2, (p + s) / 2, 0, 0, 0, 0, re, -im, 0, 0, im, re];
export function averaged(x: number[], v: Pair[], at: number, kernel: Kernel, width: number): Pair & { lost: number } {
  const f = (g: (q: Pair) => number) => smooth(x, v.map(g), at, kernel, width), p = f(q => q.p); return { p: p.value, s: f(q => q.s).value, cross: [f(q => q.cross[0]).value, f(q => q.cross[1]).value], lost: p.lost };
}
/** Ψ and Δ as an instrument with a polarizer at 45° derives them from its readings, and the share of the light that is still polarized. */
export function anglesOf({ p, s, cross }: Pair): { psi: number; delta: number | null; polarized: number | null } {
  const all = p + s, size = Math.hypot(...cross); if (!(all > 1e-20)) return { psi: NaN, delta: null, polarized: null };
  return { psi: Math.atan2(Math.sqrt(p), Math.sqrt(s)) * 180 / Math.PI, delta: size > 1e-10 * all ? ((-arg(cross) * 180 / Math.PI) % 360 + 360) % 360 : null, polarized: Math.sqrt((p - s) ** 2 + 4 * size * size) / all };
}
/** Largest share of the light that changes from p to s or back. Ψ and Δ describe a sample only while it is close to zero. */
export const mixing = (j: Jones) => { const all = j.reduce((t, v) => t + abs2(v), 0); return all > 0 ? (abs2(j[1]) + abs2(j[2])) / all : 0; };
