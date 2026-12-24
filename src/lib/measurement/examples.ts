/** The calculations behind the figures on the pages about measurements. */
import { abs2, add, c, cis, div, scale, type C } from './complex';
import { angles, film, type Film } from './ellipsometry';
import { fit, spread, type Fit } from './fit';
import { gauss, random } from './signal';

/** Light of a hot body per nm, in arbitrary units. */
export const planck = (nm: number, kelvin: number) => { const x = 14387768.775 / (nm * kelvin); return (1000 / nm) ** 5 / Math.expm1(x); };

/** Reflection of a transparent plate at normal incidence, with waves that interfere or with powers that add up. */
export function plate(wavelength: number, index: number, thickness: number): number { const r = (1 - index) / (1 + index), t = cis(4 * Math.PI * index * thickness / wavelength), top = add(c(r), scale(t, -r)), low = add(c(1), scale(t, -r * r)); return abs2(top) / abs2(low); }
export const powers = (index: number) => { const R = ((1 - index) / (1 + index)) ** 2; return 2 * R / (1 + R); };
/** Average of the plate over a band of wavelengths and an uneven thickness, both with a bell curve of the given full width at half height. */
export function averagedPlate(wavelength: number, index: number, thickness: number, band: number, uneven: number, points = 41): number {
  const half = (w: number) => w / (2 * Math.sqrt(2 * Math.LN2)), x = Array.from({ length: points }, (_, i) => -3.5 + 7 * i / (points - 1)), weight = x.map(v => Math.exp(-v * v / 2)), all = weight.reduce((a, b) => a + b);
  const over = (f: (v: number) => number) => x.reduce((t, v, i) => t + weight[i] * f(v), 0) / all;
  return !band && !uneven ? plate(wavelength, index, thickness) : !band ? over(v => plate(wavelength, index, thickness + half(uneven) * v)) : !uneven ? over(v => plate(wavelength + half(band) * v, index, thickness)) : over(u => over(v => plate(wavelength + half(band) * v, index, thickness + half(uneven) * u)));
}

/** Light stored in a ring where scattering couples the two directions: strength of the wave that was put in, after the light is switched off. */
export const ringing = (t: number, tau: number, split: number) => Math.exp(-t / tau) * Math.cos(Math.PI * split * t) ** 2;
/** Light stored in the driven ring against the detuning, relative to a ring without the coupling. All widths in the same unit. */
export function stored(detuning: number, width: number, split: number): number { const one = (x: number): C => div(c(1), c(1, -2 * x / width)), a = scale(add(one(detuning - split / 2), one(detuning + split / 2)), 0.5), b = scale(add(one(detuning - split / 2), scale(one(detuning + split / 2), -1)), 0.5); return abs2(a) + abs2(b); }
/** Full width of a sampled curve at half of its highest value. */
export function widthOf(x: number[], y: number[]): number | null {
  const top = Math.max(...y), cross: number[] = []; for (let i = 1; i < y.length; i++) if (y[i - 1] >= top / 2 !== y[i] >= top / 2) cross.push(x[i - 1] + (top / 2 - y[i - 1]) / (y[i] - y[i - 1]) * (x[i] - x[i - 1])); return cross.length > 1 ? cross.at(-1)! - cross[0] : null;
}

export const SILICON = { n: 3.88, k: 0.02 };
export type Readings = { waves: number[]; values: number[]; noise: number };
const difference = (a: number, b: number) => ((a - b + 540) % 360 + 360) % 360 - 180;
/** Ψ and Δ of an oxide film on silicon at 70°. The index of silicon is held at one value, so these are examples and not data of a real wafer. */
export const oxide = (waves: number[], thickness: number, index: number, theta = 70): number[] => waves.flatMap(w => { const v = angles(film(w, theta, [{ n: index, k: 0, thickness } as Film], SILICON)); return [v.psi, v.delta ?? 0]; });
export const invent = (waves: number[], thickness: number, index: number, noise: number, seed: number): Readings => { const r = random(seed); return { waves, noise, values: oxide(waves, thickness, index).map(v => v + noise * gauss(r)) }; };
/** Residuals of Δ are taken around the circle. */
const against = (q: Readings) => (p: number[]) => oxide(q.waves, p[0], p[1]).map((v, i) => i % 2 ? difference(v, q.values[i]) : v - q.values[i]);
export const misfit = (q: Readings, thickness: number, index: number) => against(q)([thickness, index]).reduce((t, v) => t + (v / q.noise) ** 2, 0);
export function solveFilm(q: Readings, start: number, index: number, free: boolean, low = 0, high = 700): Fit {
  const data = q.values.map(() => 0), noise = q.values.map(() => q.noise), f = against(q); return free ? fit(p => f(p), data, noise, [start, index], [0.05, 0.0005], [low, 1.3], [high, 1.7]) : fit(p => f([p[0], index]), data, noise, [start], [0.05], [low], [high]);
}
/** Best solutions from a row of starting points, best first, each once. */
export function solutions(q: Readings, index: number, free: boolean): Fit[] {
  const all = Array.from({ length: 29 }, (_, i) => solveFilm(q, 5 + 24 * i, index, free)) /* Equal misfits differ by rounding only; the thinner film then comes first. */ .sort((a, b) => Math.abs(a.chi - b.chi) < 1e-6 * (1 + a.chi) ? a.values[0] - b.values[0] : a.chi - b.chi), out: Fit[] = []; for (const f of all) if (!out.some(o => Math.abs(o.values[0] - f.values[0]) < 1)) out.push(f); return out;
}
/** Uncertainty for exact readings: what noise alone would do. */
export const precision = (waves: number[], thickness: number, index: number, noise: number) => spread(p => oxide(waves, p[0], p[1]).map(v => v / noise), [thickness, index], [0.05, 0.0005]);

/** Yield of an emitter from two lifetimes: the second is taken where the emission of light is `change` times as fast. */
export const yieldFrom = (tau: number, other: number, change: number) => (tau / other - 1) / (change - 1);
