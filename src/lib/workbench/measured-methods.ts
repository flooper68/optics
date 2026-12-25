/** The structures on which the method pages compare the methods. scripts/measure-methods.ts runs them and stores the results. */
import { getMethod, settingsFor } from './methods';
import { absorbs, toScene, type Outcome, type Settings, type Structure } from './model';
import { EXAMPLES } from './published';

export type CaseId = 'cylinder' | 'sphere' | 'metal' | 'rods' | 'sine' | 'pyramid';
/** `error` is the larger difference in scattering or absorption for single objects, as a share of all the light they remove, and the largest difference of any order for gratings. `coarsened`: the program lowered the setting to save memory. */
export type Point = { setting: number | null; error: number; ms: number; unknowns: number | null; coarsened: boolean };
export type Case = { id: CaseId; title: string; structure: Structure; methods: string[]; reference: { method: string; settings: Partial<Settings> }; check?: { method: string; settings: Partial<Settings> }; fixed?: Record<string, Partial<Settings>>; steps?: Record<string, number[]> };
const example = (id: string) => EXAMPLES.find(e => e.id === id)!.structure;
export const CASES: Case[] = [
  { id: 'cylinder', title: 'Absorbing cylinder', structure: example('cylinder'), methods: ['multipole', 'boundary', 'volume', 'aperiodic', 'fem', 'fdfd'], reference: { method: 'multipole', settings: {} } },
  { id: 'sphere', title: 'Glass sphere, one wavelength across', structure: (() => { const s = structuredClone(example('ball')); s.layers[0].thickness = 600; Object.assign(s.layers[0].shapes[0], { width: 600, depth: 600 }); return s; })(), methods: ['multipole', 'volume', 'boundary', 'fem', 'fdfd', 'fdtd', 'aperiodic', 'beam'], reference: { method: 'multipole', settings: {} } },
  { id: 'metal', title: 'Deep metal grating', structure: example('lamellar'), methods: ['li', 'laurent', 'adaptive', 'exponential', 'differential', 'eme', 'fem', 'fdfd', 'fdtd'], reference: { method: 'adaptive', settings: { harmonics: 60 } }, check: { method: 'fem', settings: { resolution: 40 } } },
  { id: 'rods', title: 'Elliptic glass rods', structure: { ...example('rods'), polarization: 'TM' }, methods: ['li', 'laurent', 'exponential', 'differential', 'eme', 'fem', 'fdfd', 'fdtd'], reference: { method: 'fem', settings: { resolution: 40 } }, check: { method: 'differential', settings: { harmonics: 25, slices: 60 } } },
  { id: 'sine', title: 'Aluminium sine surface', structure: { ...example('sine'), polarization: 'TM' }, methods: ['chandezon', 'li', 'differential', 'fem', 'fdfd'], reference: { method: 'chandezon', settings: { harmonics: 24 } }, check: { method: 'fem', settings: { resolution: 34 } }, steps: { fem: [8, 12, 18, 26, 34] } },
  { id: 'pyramid', title: 'Glass pyramids', structure: example('pyramid'), methods: ['normal', 'li', 'laurent', 'exponential', 'differential', 'chandezon', 'adaptive', 'eme', 'fem', 'fdfd', 'fdtd'], reference: { method: 'differential', settings: { harmonics: 6, slices: 24 } }, check: { method: 'fem', settings: { resolution: 40 } }, steps: { fem: [8, 12, 20, 28, 40], fdfd: [8, 11, 15, 20, 28] } },
];
export function seriesOf(id: string, c: Case): { value: number | null; settings: Partial<Settings> }[] {
  const m = getMethod(id, c.structure.kind)!, key = m.uses[0], steps = c.steps?.[id] ?? m.steps; return steps.length && key ? steps.map(value => ({ value, settings: { ...c.fixed?.[id], [key]: value } })) : [{ value: null, settings: {} }];
}
type Solve = (json: string) => { json: string; free(): void };
export function solveCase(solve: Solve, c: Case, id: string, settings: Partial<Settings>, clock = () => performance.now()): { out: Outcome; ms: number } {
  const text = JSON.stringify({ scene: toScene(c.structure), method: id, settings: settingsFor(getMethod(id, c.structure.kind)!, c.structure.kind, settings) }), t = clock(), r = solve(text), ms = clock() - t, v = JSON.parse(r.json); r.free();
  if (v.error) throw new Error(`${c.id}, ${id}: ${v.error}`); return { out: v.ok, ms };
}
/** Single objects: error of the scattered or the absorbed light, whichever is larger, as a share of both together. Scattering alone hides a wrong absorption. Gratings: largest error of any reflected or transmitted order, as a share of the incident light.
 * Light that enters an absorbing substrate gets weaker with depth, and the methods read it at different depths, so only the reflected orders count there. */
export function difference(a: Outcome, b: Outcome): number {
  if (b.scattering && a.scattering) { const [p, q] = [a.scattering, b.scattering]; return Math.max(Math.abs(p.scattering - q.scattering), Math.abs(p.absorption - q.absorption)) / (q.scattering + q.absorption); }
  return Math.max(...b.orders.map(o => { const q = a.orders.find(v => v.m === o.m && v.n === o.n); return Math.max(Math.abs((q?.r ?? 0) - o.r), absorbs(b) ? 0 : Math.abs((q?.t ?? 0) - o.t)); }));
}
