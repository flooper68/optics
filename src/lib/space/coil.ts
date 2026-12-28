/** A coil with alternating current above a metal plate with a slot. From a few sizes in mm come the problem for the solver, the signal that an instrument reads, and the way back from a signal to the length and depth of the slot.
 * The scripts, the tests and later the app share it. */
import type { Report } from './engine';
import { M0, mm } from './circuit';

/** Sizes in mm, frequency in Hz. `lift`: from the plate to the lower face of the coil. */
export interface Coil { inner: number; outer: number; height: number; turns: number; lift: number; frequency: number }
/** Sizes in mm, MS/m. `half`: half the length and width of the plate. */
export interface Plate { thick: number; sigma: number; half?: number }
export interface Slot { length: number; depth: number; width: number }
/** The middle of the coil beside the middle of the slot, in mm: along the slot, and across it. */
export type Place = [number, number];
/** The change that the slot makes in the impedance, in ohms: resistance, and 2π · frequency · inductance. */
export type Signal = [number, number][];

/** TEAM problem 15, both experiments, with the sizes as they are printed. */
export const TEAM: { plate: Plate; slot: Slot; coils: [Coil, Coil] } = {
  plate: { thick: 12.22, sigma: 30.6 }, slot: { length: 12.6, depth: 5, width: .28 },
  coils: [{ inner: 6.15, outer: 12.4, height: 6.15, turns: 3790, lift: .88, frequency: 900 }, { inner: 9.34, outer: 18.4, height: 9, turns: 408, lift: 2.03, frequency: 7000 }],
};
/** Depth in mm at which the current has fallen to about a third. */
export const skin = (c: Coil, p: Plate) => 1e3 / Math.sqrt(Math.PI * c.frequency * M0 * p.sigma * 1e6);
export const PROBE = { resistance: 0, inductance: 1, /** Of plate and slot together. */ whole: 2, wholeInductance: 3, heat: 4 };

/** Half the size of a plate whose edges do not matter: the currents fade before they reach them, wherever the coil stands and however long the slot is. */
export const wideEnough = (c: Coil, p: Plate, s: Slot | null, places: Place[]) => { const most = Math.max(s?.length ?? 0, s?.width ?? 0), fade = 4 * skin(c, p); return Math.max(2.7 * c.outer, Math.max(...places.flatMap(q => q.map(Math.abs))) + c.outer + fade, most, most / 2 + fade); };

type Fine = [axis: number, from: number, to: number, cell: number];
/** Cells of the method `tone`. `scale` is the size of all cells, 1 for those of the comparison; `far` moves the walls of the box away. */
export interface Grid { scale: number; far?: number; /** How much larger the cells of the plate away from the slot and the coil are, and how fast cells may grow. For quick runs. */ loose?: number; growth?: number }
/** What both methods need, in metres. The plate lies below z = 0. */
function common(c: Coil, p: Plate, s: Slot | null, places: Place[], half: number) {
  const z = (c.lift + c.height / 2) * mm, block = (from: number[], to: number[]) => ({ block: { from: from.map(v => v * mm), to: to.map(v => v * mm) } });
  return {
    fill: [{ shape: block([-half, -half, -p.thick], [half, half, 0]), hold: p.sigma * 1e6 }, ...s ? [{ shape: block([-s.length / 2, -s.width / 2, -s.depth], [s.length / 2, s.width / 2, 0]), flaw: true }] : []],
    magnets: [{ body: { coil: { center: [0, 0, z], inner: c.inner * mm, outer: c.outer * mm, length: c.height * mm, turns: c.turns, current: { wave: { value: 1, turns: c.frequency } } } } }],
    scan: places.map(([x, y]) => [x * mm, y * mm, z]), probes: [...s ? [{ resistance: { flaw: true } }, { inductance: { flaw: true } }] : [], { resistance: {} }, { inductance: {} }] as object[],
  };
}
/** Cells only inside the slot. The plate is a formula without edges, so a small one is refused. `scale` as above. */
export function slotProblem(c: Coil, p: Plate, s: Slot, places: Place[], scale = 1) {
  const deep = skin(c, p), half = p.half ?? Math.max(100, 1.01 * wideEnough(c, p, s, places)), most = Math.min(2, s.length / 6, 2 * deep) * scale, first = Math.min(.8, s.depth / 6, s.length / 12, .75 * deep) * scale, fine: Fine[] = [[0, 0, 1, first], [1, 0, 1, s.width / 2], [2, 0, 1, first]];
  return { method: 'slot', space: { from: [-half, -half, -half].map(v => v * mm), to: [half, half, half].map(v => v * mm), cell: most * mm, growth: 1.7, fine: fine.map(([a, from, to, h]) => [a, from * mm, to * mm, h * mm]) }, ...common(c, p, s, places, half) };
}

/** Cells in the plate, the slot and the air between. They are smallest at the ends and at the bottom of the slot, where the currents turn sharply. Without a slot, only the plate is calculated. */
export function toneProblem(c: Coil, p: Plate, s: Slot | null, places: Place[], { scale, far = 1, loose = 1, growth = 1.35 }: Grid = { scale: 1 }) {
  const deep = skin(c, p), half = p.half ?? wideEnough(c, p, s, places), cut = s ?? TEAM.slot, [a, w, d] = [cut.length / 2, cut.width / 2, cut.depth], edge = .1, wide = .6 * half, beyond = Math.min(3, c.outer / 4) * loose, by = Math.min(6, c.outer / 2);
  const layer = Math.min(deep / 4, .6, d / 8) * 1.5 * scale, beside = Math.min(2, c.outer / 6) * 1.5 * scale, close = Math.min(.6, c.outer / 20) * 1.5 * scale, both = (axis: number, from: number, to: number, cell: number): Fine[] => [[axis, from, to, cell], [axis, -to, -from, cell]];
  const fine: Fine[] = [...both(0, a + edge, wide, beside), ...both(0, wide, half, beyond), [0, -a + edge, a - edge, a / 6 * 1.5 * scale], ...both(0, a - edge, a + edge, 2 * edge), [1, -w, w, w], ...both(1, w, by, close), ...both(1, by, 1.1 * c.outer, 2.5 * close), ...both(1, 1.1 * c.outer, half, beyond), [2, -d + edge, 0, layer], [2, -d - edge, -d + edge, 2 * edge], ...d + edge < p.thick ? [[2, -p.thick, -d - edge, 2 * layer] as Fine] : []], box = 4 * half * far;
  return { method: 'tone', space: { from: [-box, -box, -.85 * box].map(v => v * mm), to: [box, box, .8 * box].map(v => v * mm), cell: .8 * half * mm, growth, fine: fine.map(([i, from, to, h]) => [i, from * mm, to * mm, h * mm]) }, ...common(c, p, s, places, half) };
}

/** The signal from what the solver says. */
export const signal = (c: Coil, r: Pick<Report, 'probes'>): Signal => r.probes[PROBE.resistance].values.map((v, i) => [v, 2 * Math.PI * c.frequency * r.probes[PROBE.inductance].values[i]]);
export const largest = (s: Signal) => Math.max(...s.map(([r, x]) => Math.hypot(r, x)));
/** How far a signal is from the wanted one at each place, as a share of the largest change that was wanted. */
export const misses = (got: Signal, want: Signal) => { const most = largest(want); return want.map(([r, x], i) => Math.hypot(got[i][0] - r, got[i][1] - x) / most); };

/** Readings of one coil. */
export interface Scan { coil: Coil; places: Place[]; signal: Signal }
export interface Found { length: number; depth: number; /** Mean difference that is left, as a share of the largest change. */ left: number; /** How many slots were calculated. */ tried: number }
/** The limits of the search, in mm. */
export const RANGE = { length: [3, 30], depth: [.5, 11] } as const;
/** The length and depth of a slot of known width whose signals come closest to the readings. All scans count alike.
 * It first tries slots all over the range, because a long shallow slot and a short deep one can look alike, and then improves the best three step by step (Levenberg and Marquardt). */
export async function find(scans: Scan[], thick: number, calculate: (length: number, depth: number, scan: number) => Promise<Signal>): Promise<Found> {
  const most = scans.map(s => largest(s.signal)), count = scans.reduce((n, s) => n + s.places.length, 0), deepest = Math.min(RANGE.depth[1], .9 * thick), low = [RANGE.length[0], RANGE.depth[0]].map(Math.log), high = [RANGE.length[1], deepest].map(Math.log); let tried = 0;
  // Sizes are searched on a scale of ratios, so none becomes negative.
  const miss = async (q: number[]) => { tried++; const all = await Promise.all(scans.map((_, k) => calculate(Math.exp(q[0]), Math.exp(q[1]), k))); return scans.flatMap((s, k) => s.signal.flatMap((want, i) => [0, 1].map(j => (all[k][i][j] - want[j]) / (most[k] * Math.sqrt(count))))); }, square = (r: number[]) => r.reduce((a, v) => a + v * v, 0);
  const starts: { q: number[]; r: number[] }[] = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const q = [i, j].map((n, a) => low[a] + (high[a] - low[a]) * (n + .5) / 5); starts.push({ q, r: await miss(q) }); }
  let best = { q: [0, 0], r: [Infinity] };
  for (let { q, r } of starts.toSorted((a, b) => square(a.r) - square(b.r)).slice(0, 3)) {
    let hold = 1e-3; for (let round = 0; round < 20; round++) {
      const h = .02, slope = await Promise.all([0, 1].map(async a => { const step = q[a] + h > high[a] ? -h : h, up = await miss(q.map((v, b) => v + (a === b ? step : 0))); return up.map((v, i) => (v - r[i]) / step); })), dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
      const [a, b, d, e, f] = [dot(slope[0], slope[0]), dot(slope[0], slope[1]), dot(slope[1], slope[1]), -dot(slope[0], r), -dot(slope[1], r)]; let moved = 0;
      for (let k = 0; k < 8 && !moved; k++) { const [u, w] = [a * (1 + hold), d * (1 + hold)], det = u * w - b * b, next = [q[0] + (e * w - b * f) / det, q[1] + (u * f - b * e) / det].map((v, i) => Math.min(high[i], Math.max(low[i], v))), left = await miss(next); if (square(left) < square(r)) { moved = Math.max(...next.map((v, i) => Math.abs(v - q[i]))); q = next; r = left; hold /= 5; } else hold *= 5; }
      if (moved < 1e-3) break;
    }
    if (square(r) < square(best.r)) best = { q, r };
  }
  return { length: Math.exp(best.q[0]), depth: Math.exp(best.q[1]), left: Math.sqrt(square(best.r)), tried };
}
