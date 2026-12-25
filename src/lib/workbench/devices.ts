/** Figures of whole devices: laser modes, the current of a solar cell, and the frequency of a narrow resonance. */
import sunlight from '../../data/sunlight.json';
import { absorbs, type Outcome, type Repeated, type Scene, type Structure } from './model';

/** What the mode finder of the core is asked. Lengths in nm. */
export type ModeRequest = { scene: Scene; /** Material whose gain is raised until the light no longer decays. */ gain?: string; /** The field turns by order · 2π around the axis. */ order?: number; degree?: number; element?: number; from: number; to: number; count?: number; /** Points along the radius and the depth. */ field?: [number, number] };
export type Mode = { wavelength: number; /** Im ω / Re ω, negative for light that decays. */ damping: number; q: number; threshold: { wavelength: number; /** Imaginary part of the index of the gain material. */ index: number; /** 1/cm */ gain: number } | null };
export type ModeReply = { modes: Mode[]; unknowns: number; notes: string[]; field: { nr: number; nz: number; radius: number; height: number; values: number[] } | null };

export type Spectrum = 'global' | 'direct';
export const SPECTRA: { id: Spectrum; name: string }[] = [{ id: 'global', name: 'Whole sky, AM1.5G' }, { id: 'direct', name: 'Sun only, AM1.5D' }];
export const SUN = { from: sunlight.from, to: sunlight.from + sunlight.step * (sunlight.global.length - 1) };
/** Charge over h · c in A / (W nm), times 0.1 for mA/cm² from A/m². */
const CHARGE = 1.602176634e-19 / (6.62607015e-34 * 299792458) * 1e-9 * 0.1;
/** Current per nm of spectrum, in mA/cm², if every photon gave one electron. */
export function photons(w: number, spectrum: Spectrum): number {
  const v = sunlight[spectrum], u = (w - sunlight.from) / sunlight.step, i = Math.min(v.length - 2, Math.max(0, Math.floor(u))); if (u < 0 || u > v.length - 1) return 0; return (v[i] + (v[i + 1] - v[i]) * (u - i)) * w * CHARGE;
}
const between = (points: [number, number][], w: number) => { if (w <= points[0][0]) return points[0][1]; const i = points.findIndex(p => p[0] >= w); if (i < 0) return points.at(-1)![1]; const [a, b] = [points[i - 1], points[i]]; return a[1] + (b[1] - a[1]) * (w - a[0]) / (b[0] - a[0]); };
/** Current in mA/cm² for a share of the photons given at some wavelengths, in rising order. */
export function current(share: [number, number][], spectrum: Spectrum, from = share[0][0], to = share.at(-1)![0]): number {
  const step = 1, n = Math.max(1, Math.round((to - from) / step)); let sum = 0; for (let i = 0; i <= n; i++) { const w = from + (to - from) * i / n; sum += (i === 0 || i === n ? 0.5 : 1) * photons(w, spectrum) * between(share, w); } return sum * (to - from) / n;
}
/** Light that is neither reflected nor transmitted. An absorbing substrate keeps all that enters it. */
export const absorbed = (o: Outcome) => 1 - (o.reflected ?? 0) - (absorbs(o) ? 0 : o.transmitted ?? 0);

/** Solves a small system of linear equations. */
function linear(a: number[][], b: number[]): number[] {
  const n = b.length, m = a.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k; [m[i], m[p]] = [m[p], m[i]]; for (let k = 0; k < n; k++) if (k !== i) { const q = m[k][i] / m[i][i]; for (let j = i; j <= n; j++) m[k][j] -= q * m[i][j]; } } return m.map((r, i) => r[n] / r[i]);
}
/** Position and half width of one narrow line: the values are a smooth curve of degree 3 divided by (x − position)² + half². */
export function resonance(points: [number, number][]): { position: number; half: number } {
  const lo = points[0][0], hi = points.at(-1)![0], mid = (lo + hi) / 2, w = (hi - lo) / 2;
  const misfit = (f: number, g: number) => { const rows = points.map(([x]) => { const u = (x - mid) / w, d = ((x - f) / w) ** 2 + (g / w) ** 2; return [1, u, u * u, u ** 3].map(v => v / d); }), a = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => rows.reduce((s, r) => s + r[i] * r[j], 0))), b = [0, 1, 2, 3].map(i => rows.reduce((s, r, k) => s + r[i] * points[k][1], 0)), c = linear(a, b); return rows.reduce((s, r, k) => s + (r.reduce((t, v, i) => t + v * c[i], 0) - points[k][1]) ** 2, 0); };
  let best = Infinity, f = mid, g = w / 4; for (let i = 0; i <= 80; i++) for (let j = 0.02 * w; j < w; j *= 1.1) { const x = lo + 2 * w * i / 80, e = misfit(x, j); if (e < best) [best, f, g] = [e, x, j]; }
  for (let a = w / 40, b = g * 0.05, k = 0; k < 80; k++) { let moved = false; for (const [x, y] of [[a, 0], [-a, 0], [0, b], [0, -b]]) { const e = misfit(f + x, g + y); if (g + y > 0 && e < best) { best = e; f += x; g += y; moved = true; } } if (!moved) { a /= 2; b /= 2; } }
  return { position: f, half: g };
}
/** Light with a fixed wave vector along the surface, given in units of 2π / period, at the frequency period / λ. */
export const atFrequency = (s: Structure, f: number, a: number, b: number): Structure => ({ ...s, wavelength: s.period / f, theta: Math.asin(Math.hypot(a, b) / f) * 180 / Math.PI, phi: Math.atan2(b, a) * 180 / Math.PI });
/** The calculations a printed device figure is worked out from. */
export type Tools = { solve: (s: Structure) => Promise<Outcome>; modes: (r: Omit<ModeRequest, 'scene'>) => Promise<ModeReply>; /** Gaps and decay of the first two layers, repeated without end. */ pair: (s: Structure, wavelengths: number[]) => Promise<Repeated> };
/** Steps out from `start` while `holds` is true, then halves the last step. */
export async function edge(holds: (w: number) => Promise<boolean>, start: number, step: number): Promise<number> {
  if (!await holds(start)) return NaN; let a = start, b = start + step; while (Math.abs(b - start) < 60 * Math.abs(step) && await holds(b)) { a = b; b += step; }
  for (let i = 0; i < 6; i++) { const c = (a + b) / 2; if (await holds(c)) a = c; else b = c; } return (a + b) / 2;
}
/** The highest value of a smooth curve near `at`, from a parabola through the three best points. */
export function peak(points: [number, number][]): { at: number; value: number } {
  const i = Math.min(points.length - 2, Math.max(1, points.reduce((b, p, k) => p[1] > points[b][1] ? k : b, 0))), [[, a], [x, b], [z, c]] = [points[i - 1], points[i], points[i + 1]], u = (a - c) / (2 * (a - 2 * b + c)); return { at: x + u * (z - x), value: b - (a - c) * u / 4 };
}

const steady = (s: Structure, id: string) => { const m = s.materials.find(v => v.id === id)?.model; if (m?.kind !== 'constant') throw new Error('The volume of a mode needs materials with a fixed index.'); return m.n; };
/** Volume of a mode in units of (λ/n)³, n being the index where the light is strongest: the energy over the whole device divided by its highest density. The picture must reach over the device. `index` gives the index of a material. */
export function modeVolume(s: Structure, r: ModeReply, index: (material: string) => number = id => steady(s, id)): number {
  const f = r.field, m = r.modes[0]; if (!f || !m) return NaN; const dr = f.radius / f.nr, dz = f.height / f.nz; let sum = 0, most = 0, n = 1, from = 0, at = 0;
  for (let i = 0; i < f.nz; i++) { const z = (i + 0.5) * dz; while (at < s.layers.length - 1 && z > from + s.layers[at].thickness) from += s.layers[at++].thickness; const l = s.layers[at], q = l.shapes[0], [inner, outer] = [index(q?.material ?? l.material), index(l.material)];
    for (let j = 0; j < f.nr; j++) { const x = (j + 0.5) * dr, v = q && x < q.width / 2 ? inner : outer, u = v * v * f.values[i * f.nr + j]; sum += u * 2 * Math.PI * x * dr * dz; if (u > most) { most = u; n = v; } } }
  return sum / most / (m.wavelength / n) ** 3;
}
/** How much faster a source at the brightest point emits into the mode than it would in the bulk, if its line is narrow and its direction fits. */
export const purcell = (q: number, volume: number) => 3 * q / (4 * Math.PI ** 2 * volume);
