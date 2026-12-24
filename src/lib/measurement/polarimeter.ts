/** A polarimeter as a set of linear equations: every reading is one row of the analyzer times the unknown light. */
import { apply, chain, muellerOf, polarizer, retarder, type Mueller, type Stokes } from './polarization';
export type Setting = { /** Fast axis of the retarder. */ plate: number; /** Direction that the polarizer lets through. */ polarizer: number };
export type Instrument = { delay: number; /** Share of the crossed polarization that still passes. */ leak: number; /** Error of every plate angle in degrees. */ tilt: number };
export const ideal = (delay = 90): Instrument => ({ delay, leak: 0, tilt: 0 });
/** The first row of the matrix of plate and polarizer: what the detector reads for each part of the light. */
export const reads = (s: Setting, q: Instrument): number[] => chain(muellerOf(polarizer(s.polarizer, q.leak)), muellerOf(retarder(q.delay, s.plate + q.tilt))).slice(0, 4);
/** Plate angles in equal steps over half a turn, behind them a fixed polarizer. */
export const turning = (count: number): Setting[] => Array.from({ length: count }, (_, i) => ({ plate: 180 * i / count, polarizer: 0 }));
/** The four plate angles that spread the four readings most evenly for a delay near 132°. */
export const four: Setting[] = [-51.7, -15.1, 15.1, 51.7].map(plate => ({ plate, polarizer: 0 }));
export type Plan = 'best' | 'quarter' | 'eight' | 'blind';
/** Sets of plate angles in use. The last one cannot tell right-handed from left-handed light. */
export const PLANS: Record<Plan, { name: string; delay: number; set: Setting[] }> = {
  best: { name: 'Four angles, plate of 132°', delay: 132, set: four }, quarter: { name: 'Four angles, quarter-wave plate', delay: 90, set: [-90, -45, 30, 60].map(plate => ({ plate, polarizer: 0 })) },
  eight: { name: 'Eight even steps, quarter-wave plate', delay: 90, set: turning(8) }, blind: { name: 'Polarizer only, turned four times', delay: 0, set: [0, 45, 90, 135].map(polarizer => ({ plate: 0, polarizer })) } };
/** Singular values, largest first, and the least-squares inverse. Directions that the readings do not contain are left at zero. */
export function inverse(w: number[][], cut = 1e-9): { singular: number[]; rank: number; condition: number; inverse: number[][] } {
  const n = w[0].length, a = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => w.reduce((t, r) => t + r[i] * r[j], 0))), v = a.map((_, i) => a.map((_, j) => +(i === j)));
  for (let sweep = 0; sweep < 60; sweep++) { let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { off += a[p][q] ** 2; if (Math.abs(a[p][q]) < 1e-300) continue; const t0 = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(t0 || 1) / (Math.abs(t0) + Math.hypot(t0, 1)), k = 1 / Math.hypot(t, 1), s = t * k;
    for (let i = 0; i < n; i++) { const x = a[i][p], y = a[i][q]; a[i][p] = k * x - s * y; a[i][q] = s * x + k * y; } for (let i = 0; i < n; i++) { const x = a[p][i], y = a[q][i]; a[p][i] = k * x - s * y; a[q][i] = s * x + k * y; const u = v[i][p], z = v[i][q]; v[i][p] = k * u - s * z; v[i][q] = s * u + k * z; } } if (off < 1e-28) break; }
  const values = a.map((r, i) => Math.sqrt(Math.max(0, r[i]))), top = Math.max(...values), kept = values.map(s => s > Math.max(cut, 1e-7) * top), at = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => values.reduce((t, s, m) => t + (kept[m] ? v[i][m] * v[j][m] / (s * s) : 0), 0)));
  const singular = [...values].sort((x, y) => y - x), rank = kept.filter(Boolean).length; return { singular, rank, condition: rank < n ? Infinity : singular[0] / singular[n - 1], inverse: at.map(r => w.map(row => r.reduce((t, x, j) => t + x * row[j], 0))) };
}
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((t, x, i) => t + x * b[i], 0);
/** Readings of one state of light. */
export const readings = (s: Stokes, set: Setting[], q: Instrument) => set.map(v => dot(reads(v, q), s));
/** The light that explains the readings best, for an instrument that is believed to be `q`. */
export function recover(values: number[], set: Setting[], q: Instrument) { const w = set.map(v => reads(v, q)), s = inverse(w), stokes = s.inverse.map(r => dot(r, values)) as unknown as Stokes; return { ...s, stokes, left: Math.sqrt(values.reduce((t, v, i) => t + (v - dot(w[i], stokes)) ** 2, 0) / values.length) }; }
/** Light behind a polarizer at 0° and a turned plate, for a lamp without polarization. */
export const made = (s: Setting, q: Instrument): Stokes => apply(chain(muellerOf(retarder(q.delay, s.plate + q.tilt)), muellerOf(polarizer(s.polarizer, q.leak))), [2, 0, 0, 0]);
/** Readings for all pairs of made light (columns) and analyzer settings (rows). */
export const table = (m: Mueller, make: Setting[], read: Setting[], q: Instrument) => { const lights = make.map(v => apply(m, made(v, q))); return read.map(v => { const row = reads(v, q); return lights.map(s => dot(row, s)); }); };
export function recoverMatrix(values: number[][], make: Setting[], read: Setting[], q: Instrument) {
  const w = inverse(read.map(v => reads(v, q))), g = inverse(make.map(v => [...made(v, q)])), half = w.inverse.map(r => values[0].map((_, j) => r.reduce((t, x, i) => t + x * values[i][j], 0))); return { m: half.flatMap(r => g.inverse.map(x => dot(x, r))) as Mueller, condition: w.condition * g.condition, rank: w.rank * g.rank };
}
/** Which of I, Q, U, V the readings determine. The others are not zero but unknown. */
export function known(set: Setting[], q: Instrument): boolean[] { const w = set.map(v => reads(v, q)), back = inverse(w).inverse; return [0, 1, 2, 3].map(i => Math.abs(back[i].reduce((t, x, r) => t + x * w[r][i], 0) - 1) < 1e-6); }
/** Errors that the calibration does not know about: degrees of the plate, degrees of its delay, and the leak of the polarizers. */
export type Faults = { tilt: number; delay: number; leak: number };
/** A sample measured with all pairs of settings, and the matrix that an instrument without faults would conclude from them. */
export function measure(m: Mueller, plan: Plan, f: Faults, disturb: (reading: number) => number = v => v) {
  // Without a plate there is nothing whose angle or delay could be wrong.
  const { set, delay } = PLANS[plan], plate = plan !== 'blind', believed = ideal(delay), values = table(m, set, set, { delay: delay + (plate ? f.delay : 0), tilt: plate ? f.tilt : 0, leak: f.leak }).map(r => r.map(disturb)); return { values, known: known(set, believed), ...recoverMatrix(values, set, set, believed) };
}
