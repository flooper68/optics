/** The kinds of structures in a box, behind one interface: what the solver gets, what the picture shows, and which numbers come out. A new kind is a new entry. */
import type { Curve, Look, Part, Point, Quantity, Scene } from '../field3d/recording';
import * as C from './circuit';
import * as D from './drive';
import * as S from './scan';
import { SIGNS } from './pictures';
import type { Report } from './engine';

export type Values = Record<string, number>;
export type Detail = 'draft' | 'medium' | 'fine' | 'finest';
export const LEVELS: Record<Detail, string> = { draft: 'Draft', medium: 'Medium', fine: 'Fine', finest: 'Finest' };
export type Triple = Record<'x' | 'y' | 'z', number[]>;
/** `flat`: the second form of the kind, a circuit on straight wires or a plate. */
export interface Kind {
  id: 'circuit' | 'magnet' | 'coil'; /** The picture follows a coil from place to place, and not time. The places in mm, one for each step of the solver. */ scan?: (v: Values, detail: Detail) => number[]; /** Seconds in one unit of time. */ tick: number; /** The method whose fields are shown. */ main: string; /** The two quantities, and what turns the numbers of the solver into the units of the picture. */ shows: [string, string]; factors: [number, number];
  /** Nanoseconds for one cell and step in a browser, before the first run. */ pace: number; /** Without it, steps are counted by the solver. */ steps?: (v: Values, detail: Detail) => number;
  mirror: (flat: boolean) => [boolean, boolean, boolean]; signs: [Point, Point, Point][]; /** The scale of a quantity grows with the largest value. */ grows?: number;
  faults(v: Values, flat: boolean): string[]; problem(v: Values, flat: boolean, detail: Detail, method: string, wanted: { moments?: number[]; every?: number }): object;
  moments(v: Values, flat: boolean, detail: Detail): { list: number[]; parts: Part[] }; ends(v: Values, flat: boolean): Triple; scene(v: Values, flat: boolean): Scene; looks(v: Values, flat: boolean): Look[]; scales(v: Values, flat: boolean): Quantity[];
  arrows(v: Values, flat: boolean): { at: Triple; long: number; tight?: { cut: 'y' | 'z'; from: Point; to: Point; long: number } };
  /** Everything that is known at each time, in the units of the picture. The first entry belongs to the time 0. */ curves(v: Values, flat: boolean, r: Report): Curve[]; /** Fills what the drawing needs from the same report. */ fill(v: Values, flat: boolean, r: Report, scene: Scene): void;
  /** Size of the cells, in words. */ cells(v: Values, flat: boolean, detail: Detail): string;
}
const taken = (r: Report) => (probe: number, factor: number) => [0, ...r.probes[probe].values.map(v => v * factor)], plain = (v: number) => String(+v.toPrecision(3));

export const GRIDS: Record<Detail, C.Grid> = { draft: { cell: .8, across: 3 }, medium: { cell: .5, across: 5 }, fine: { cell: .35, across: 7 }, finest: { cell: .25, across: 10 } };
const circuit: Kind = {
  id: 'circuit', tick: 1e-12, main: 'waves', shows: ['Electric field', 'Magnetic field'], factors: [1, 1e9], pace: 18, mirror: () => [false, true, true], signs: SIGNS!,
  faults: (v, flat) => C.faults(v as C.Circuit, flat), problem: (v, flat, detail, method, wanted) => (method === 'still' ? C.rest : C.problem)(v as C.Circuit, flat, GRIDS[detail], { every: 2, ...wanted }), moments: (v, flat) => C.moments(v as C.Circuit, flat),
  ends(v, flat) { const c = v as C.Circuit, b = Math.max(c.radius, c.height / 2) + c.room; return flat ? { x: [-c.can, c.can], y: [.05, c.can], z: [.05, c.height / 2] } : { x: [-b, c.width + b - 8], y: [.05, b], z: [.05, b] }; },
  scene: (v, flat) => ({ ...C.scene(v as C.Circuit, flat), along: flat ? [[0]] : C.places(v as C.Circuit).map(() => [0]) }), looks: (v, flat) => C.looks(v as C.Circuit, flat), scales: (v, flat) => C.scales(v as C.Circuit, flat),
  arrows(v, flat) { const c = v as C.Circuit, g = c.gap / 2; return { at: C.arrows(c, flat), long: 2.1, tight: { cut: 'y', from: [-c.radius, -c.radius, -g], to: [c.radius, c.radius, g], long: .85 * c.gap } }; },
  curves(_, flat, r) { const take = taken(r), P = C.PROBE; return flat ? [{ name: 'Voltage between the plates', unit: 'V', values: take(0, 1) }, { name: 'Current in the wires', unit: 'mA', values: take(1, -1e3) }] : [{ name: 'Voltage between the plates', unit: 'V', values: take(P.middle, 1) }, { name: 'Current from the source', unit: 'mA', values: take(P.source, 1e3) }, { name: 'Charge on the upper plate', unit: 'pC', values: take(P.charge, 1e12) }]; },
  fill(v, flat, r, scene) { const take = taken(r); scene.along = flat ? [take(1, -1e3)] : C.signs(v as C.Circuit).map((s, k) => take(C.PROBE.places + k, s)); },
  cells: (_, __, detail) => `${GRIDS[detail].across} cells from plate to plate`,
};

export const FINENESS: Record<Detail, D.Fineness> = { draft: { ball: 12, along: 20, through: 3, steps: 32, loose: 1.6 }, medium: { ball: 16, along: 30, through: 4, steps: 64, loose: 1.3 }, fine: { ball: 24, along: 40, through: 6, steps: 128 }, finest: { ball: 32, along: 60, through: 8, steps: 256 } };
const magnet: Kind = {
  id: 'magnet', tick: 1e-3, main: 'spread', shows: ['Current', 'Magnetic field'], factors: [1e-6, 1e3], pace: 4000, steps: (v, detail) => v.turns * FINENESS[detail].steps, mirror: flat => [false, flat, false], signs: D.MIRROR, grows: 0,
  faults: (v, flat) => D.faults(v as D.Drive, flat), problem: (v, flat, detail, method, wanted) => D.problem(v as D.Drive, flat, FINENESS[detail], method, wanted), moments: (v, _, detail) => D.moments(v as D.Drive, detail === 'finest' ? 64 : 32), ends: (v, flat) => D.ends(v as D.Drive, flat), scene: (v, flat) => D.scene(v as D.Drive, flat), looks: (v, flat) => D.looks(v as D.Drive, flat), scales: (v, flat) => D.scales(v as D.Drive, flat),
  arrows(v, flat) { const d = v as D.Drive, r = D.raster(d, flat), size = flat ? d.length : 3.4 * d.radius, every = (l: number[], by: number) => l.filter((x, i) => !i || i === l.length - 1 || Math.floor((x - l[0]) / by) > Math.floor((l[i - 1] - l[0]) / by)); return { at: flat ? { x: every(r.x, 6), y: every(r.y, 6), z: r.z } : { x: every(r.x, 6), y: every(r.y, 6), z: every(r.z, 6) }, long: +(size / 17).toPrecision(3) }; },
  curves(v, flat, r) { const d = v as D.Drive, u = D.units(flat), all = r.times.map((_, i) => D.said(d, flat, r.probes.map(p => p.values[i]))), row = (f: (s: D.Said) => number) => [0, ...all.map(f)]; return [{ name: D.CURVES.away, unit: u.force, values: row(s => s.away * u.scale.force) }, { name: D.CURVES.along, unit: u.force, values: row(s => s.along * u.scale.force) }, { name: D.CURVES.torque, unit: u.torque, values: row(s => s.torque * u.scale.torque) }, { name: D.CURVES.heat, unit: u.heat, values: row(s => s.heat * u.scale.heat) }]; },
  fill(_, __, r, scene) { const take = taken(r), three = (from: number) => [0, 1, 2].map(a => take(from + a, 1)); if (scene.push) { scene.push.force = three(D.READ.force); scene.push.torque = three(D.READ.torque); } },
  cells(v, flat, detail) { const d = v as D.Drive, g = FINENESS[detail]; return flat ? `cells of ${plain(d.length / g.along)} mm along the plate and ${plain(d.thick / g.through)} mm through it, ${g.steps} steps for each turn` : `cells of ${plain(2 * d.radius / g.ball)} mm, ${g.steps} steps for each turn`; },
};
export const SCANS: Record<Detail, S.Fineness> = { draft: { scale: 3, loose: 3, growth: 1.7, places: 23 }, medium: { scale: 2, loose: 2, growth: 1.5, places: 23 }, fine: { scale: 1.5, places: 45 }, finest: { scale: 1, places: 89 } };
const coil: Kind = {
  id: 'coil', tick: 1, main: 'tone', shows: ['Current', 'Magnetic field'], factors: [1e-6, 1e3], pace: 6e4, steps: (_, detail) => SCANS[detail].places, scan: (v, detail) => S.places(v as S.Probe, SCANS[detail].places), mirror: () => [false, true, false], signs: D.MIRROR, grows: 0,
  faults: v => S.faults(v as S.Probe), problem: (v, _, detail, method, { moments }) => S.problem(v as S.Probe, SCANS[detail], method, !!moments), moments: (v, _, detail) => ({ list: Array.from({ length: SCANS[detail].places }, (_, i) => i + 1), parts: S.stretch(v as S.Probe) }), ends: v => S.ends(v as S.Probe), scene: v => S.scene(v as S.Probe), looks: v => S.looks(v as S.Probe), scales: v => S.scales(v as S.Probe), arrows: v => S.arrows(v as S.Probe),
  curves: (v, _, r) => S.curves(v as S.Probe, r.probes), fill() {},
  cells(v, _, detail) { const g = SCANS[detail], p = v as S.Probe; return `about ${plain(Math.min(S.depth(p) / 4, .6, p.depth / 8) * 1.5 * g.scale)} mm under the surface, ${g.places} places of the coil`; },
};
export const KINDS = { circuit, magnet, coil };
