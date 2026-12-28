/** A coil with alternating current that glides over a plate with a slot, as a structure of the workbench. What runs is not time but the place of the coil.
 * From a few values in mm come the problem for the solver and the drawing. The formulas and grids are in coil.ts; the app and scripts/simulations/coil-crack.ts share both. */
import team from '../../data/team-15.json';
import type { Curve, Look, Part, Point, Quantity, Scene } from '../field3d/recording';
import { M0, mm } from './circuit';
import { PROBE, skin, slotProblem, TEAM, toneProblem, type Coil, type Grid, type Place, type Plate, type Slot } from './coil';

export type Probe = {
  /** Coil: radii, height, turns, distance to the plate, and turns of the current in a second. */ inner: number; outer: number; height: number; turns: number; lift: number; frequency: number;
  /** MS/m, and thickness of the plate. */ sigma: number; thick: number; /** Of the slot. */ length: number; depth: number; width: number; /** The scan goes from here on the left to here on the right of the middle. */ reach: number;
};
const from = (k: 0 | 1, reach: number): Probe => ({ ...TEAM.coils[k], ...TEAM.plate, ...TEAM.slot, reach });
/** The two measured experiments. */
export const LOW: Probe = from(0, 22), HIGH: Probe = from(1, 31);
/** The current in the coil at its peak. An instrument uses little, and the signal for one ampere does not depend on it. */
export const AMPERE = .01;
export const parts = (p: Probe): { coil: Coil; plate: Plate; slot: Slot } => ({ coil: { inner: p.inner, outer: p.outer, height: p.height, turns: p.turns, lift: p.lift, frequency: p.frequency }, plate: { thick: p.thick, sigma: p.sigma }, slot: { length: p.length, depth: p.depth, width: p.width } });
export const depth = (p: Probe) => { const { coil, plate } = parts(p); return skin(coil, plate); };
export interface Fineness extends Grid { places: number }
/** Places of the second method. The others are a part of them. */
export const DENSE = 89;
const neat = (v: number) => +v.toFixed(4), third = (v: number) => +v.toPrecision(3), inMetres = (l: number[]) => l.map(v => +(v * mm).toPrecision(9));
/** Places of the middle of the coil in mm, evenly from one end to the other. */
export const places = (p: Probe, many: number) => Array.from({ length: many }, (_, i) => neat(-p.reach + 2 * p.reach * i / (many - 1)));

/** Ends of the picture along the plate, on one side of the middle. */
const wide = (p: Probe) => [Math.ceil(p.reach + 1.35 * p.outer + 4), Math.ceil(1.35 * p.outer + 6)];
/** Places at which the fields are kept: close together at the slot and under the upper face. Behind y = 0 lies the mirror image. */
export function raster(p: Probe): Record<'x' | 'y' | 'z', number[]> {
  const [X, Y] = wide(p), a = p.length / 2, w = p.width / 2, tidy = (l: number[], least: number) => { const out: number[] = []; for (const v of l.toSorted((a, b) => a - b)) if (!out.length || v - out.at(-1)! > least) out.push(neat(v)); return out; }, even = (from: number, to: number, by: number) => { const n = Math.max(1, Math.round((to - from) / by)); return Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n); };
  const by = Math.max(1.4, X / 30), half = [...even(0, a - .15, Math.min(by, a / 3)), ...even(a + .15, X, by)], down: number[] = []; for (let z = .06, h = Math.min(.4, depth(p) / 5); z < p.thick - .1; z += h, h = Math.min(h * 1.25, p.thick / 8)) if (Math.abs(z - p.depth) > .3) down.push(-z);
  return { x: tidy([...half.map(v => -v), ...half], .05), y: tidy([0, .8 * w, w + .05, w + .45, w + 1.1, w + 2, ...even(w + 3.2, Y, Math.max(1.4, Y / 14))], .02), z: tidy([-p.thick - 5, -p.thick - .2, -p.thick + .1, ...down, -p.depth - .12, -p.depth + .12, .1, ...even(.9, p.lift + p.height + .5 * p.outer, 1.8)], .05) };
}
export const ends = (p: Probe) => { const r = raster(p); return { x: [r.x[0], r.x.at(-1)!], y: [0, r.y.at(-1)!], z: [r.z[0], r.z.at(-1)!] }; };

/** The problem of the solver, in SI units. With `pictures`, the fields are kept at every place. */
export function problem(p: Probe, g: Fineness, method: string, pictures = false) {
  const { coil, plate, slot } = parts(p), at = places(p, method === 'slot' ? DENSE : g.places).map((x): Place => [x, 0]), all = method === 'slot' ? slotProblem(coil, plate, slot, at) : toneProblem(coil, plate, slot, at, g), r = pictures && raster(p);
  return { ...all, magnets: all.magnets.map(m => ({ body: { coil: { ...m.body.coil, current: { wave: { ...m.body.coil.current.wave, value: AMPERE } } } } })), ...(r && { frames: { times: at.map((_, i) => i + 1), quantities: ['current', 'magnetic'], x: inMetres(r.x), y: inMetres(r.y), z: inMetres(r.z) } }) };
}
/** What is wrong with the values, in words. */
export function faults(p: Probe): string[] {
  const out: string[] = []; if (p.outer < p.inner + .5) out.push('The coil has no room for its wire. Make its outer radius larger or its inner one smaller.');
  if (p.depth > p.thick - .5) out.push('The slot goes through the plate. Make it less deep, or the plate thicker.'); if (p.width > p.length / 2) out.push('This is a hole and not a slot. Make it narrower or longer.');
  return out;
}
/** Metals to choose from, with the one of the measurement. */
export const METALS: [number, string][] = [[58, 'Copper'], [30.6, 'Aluminium of the measurement'], [14, 'Brass'], [1.4, 'Stainless steel'], [.58, 'Titanium alloy']];
export const COIL = 0xc9743c;
const color = (p: Probe) => { const n = METALS.reduce((b, m) => Math.abs(Math.log(m[0] / p.sigma)) < Math.abs(Math.log(b[0] / p.sigma)) ? m : b)[1]; return n === 'Copper' ? 0xc9743c : n === 'Brass' ? 0xc2a24a : 0xa9b9c4; };

export const CURVES = { inductance: 'Inductance from the slot', resistance: 'Resistance from the slot', size: 'Size of the signal', plateL: 'Inductance from the plate', plateR: 'Resistance from the plate' };
/** A coil with many turns has millihenries, one with few only microhenries. The unit may not jump during a scan, so it follows from the coil. */
export const henry = (p: Probe): { unit: 'mH' | 'µH'; scale: number } => M0 * p.turns ** 2 * p.outer * mm > .03 ? { unit: 'mH', scale: 1e3 } : { unit: 'µH', scale: 1e6 };
/** Curves from the numbers of the solver, in SI units: one list for each probe. */
export function curves(p: Probe, probes: { values: number[] }[]): Curve[] {
  const [r, l, all, allL] = [PROBE.resistance, PROBE.inductance, PROBE.whole, PROBE.wholeInductance].map(k => probes[k].values), { unit, scale } = henry(p), w = 2 * Math.PI * p.frequency;
  return [{ name: CURVES.inductance, unit, values: l.map(v => v * scale) }, { name: CURVES.resistance, unit: 'Ω', values: [...r] }, { name: CURVES.size, unit: 'Ω', values: r.map((v, i) => Math.hypot(v, w * l[i])) }, { name: CURVES.plateL, unit, values: allL.map((v, i) => (v - l[i]) * scale) }, { name: CURVES.plateR, unit: 'Ω', values: all.map((v, i) => v - r[i]) }];
}
/** The measured scan, when the values are those of one of the two experiments. The coil was measured on one side of the middle; the other side is its mirror image. */
export function measured(p: Probe, curve: string): { at: number[]; values: number[]; unit: string } | null {
  const k = [LOW, HIGH].findIndex(q => (Object.keys(q) as (keyof Probe)[]).every(n => n === 'reach' || q[n] === p[n])); if (k < 0) return null; const { rows } = team.experiments[k], { unit, scale } = henry(p), own = { mH: 1e-3, 'µH': 1e-6 }[team.experiments[k].unit as 'mH' | 'µH'], w = 2 * Math.PI * p.frequency;
  const read = { [CURVES.inductance]: ([, l]: number[]) => l * own * scale, [CURVES.resistance]: ([, , r]: number[]) => r, [CURVES.size]: ([, l, r]: number[]) => Math.hypot(r, w * l * own) }[curve]; return read ? { at: rows.map(r => r[0]), values: rows.map(read), unit: curve === CURVES.inductance ? unit : 'Ω' } : null;
}

export function scene(p: Probe): Scene {
  const [X, Y] = wide(p); return { bars: [], sources: [], flows: [], along: [], full: 1, travel: 1, solids: [{ block: { from: [-X, -Y, -p.thick], to: [X, Y, 0] }, color: color(p) }], coil: { inner: p.inner, outer: p.outer, from: p.lift, to: p.lift + p.height, color: COIL }, gap: { from: [-p.length / 2, -p.width / 2, -p.depth], to: [p.length / 2, p.width / 2, 0] },
    light: { quantity: 0, life: neat(p.reach / 5), near: [1.35 * p.outer, 1.35 * p.outer, neat(Math.min(p.thick, 1.5 * depth(p)))] } };
}
export function looks(p: Probe): Look[] {
  const [X, Y] = wide(p), high = p.lift + p.height, target: Point = [0, 0, neat((high - p.thick) / 2 - 1)], far = third(X * 3.5);
  return [{ name: 'Whole', cut: 'y', at: -(Y + 14), target, turn: -66, height: 30, far }, { name: 'Side', cut: 'y', at: 0, range: [-Math.floor(Y * .6), Math.floor(Y * .6)], target, turn: -84, height: 12, far: third(X * 3.4) }, { name: 'Top', cut: 'z', at: -.3, range: [neat(-p.thick * .75), 0], target: [0, 0, 0], turn: -82, height: 58, far: third(X * 3.9) }];
}
/** Colour scales. The one of the current starts low and grows with what the solver finds. */
export const scales = (p: Probe): Quantity[] => [{ name: 'Current', unit: 'A/mm²', low: 0, high: 1e-3, even: true }, { name: 'Magnetic field', unit: 'mT', low: 0, high: third(1e3 * M0 * p.turns * AMPERE / ((p.inner + p.outer) * mm) * 1.2), even: true }];
export const stretch = (p: Probe): Part[] => [{ name: 'The whole scan', from: -p.reach, to: p.reach, seconds: 10, step: neat(p.reach / 100) }];
export const arrows = (p: Probe) => { const r = raster(p), every = (l: number[], by: number) => l.filter((v, i) => !i || Math.floor((v - l[0]) / by) > Math.floor((l[i - 1] - l[0]) / by)); return { at: { x: every(r.x, 1.8), y: every(r.y, 1.6), z: r.z.filter(z => z > -p.thick && (z < -.2 || z > .5)) }, long: +(p.outer * .3).toPrecision(3) }; };
/** Two scans side by side: how far they are apart at the worst place, as a share of the largest signal of the first one. */
export function apart(p: Probe, a: Curve[], b: Curve[]): number {
  const w = 2 * Math.PI * p.frequency / henry(p).scale, of = (c: Curve[], i: number) => [c[1].values[i], w * c[0].values[i]], step = (b[0].values.length - 1) / (a[0].values.length - 1), most = Math.max(...a[2].values); return Math.max(...a[0].values.map((_, i) => { const [r, x] = of(a, i), [s, y] = of(b, Math.round(i * step)); return Math.hypot(r - s, x - y); })) / most;
}
/** The place of the coil that a scan can show. Undo can bring back a shorter scan while the coil stands beyond its end. */
export const within = (part: { from: number; to: number }, place: number) => Math.max(part.from, Math.min(part.to, place));
