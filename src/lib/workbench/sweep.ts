/** What a sweep can vary, and the range it starts with. */
import { crossUnit, deviation, isAlone, isSolid, pick, quantities, type Outcome, type Structure } from './model';
import { grows, isRound, isSphere, setDiameter, setEnds } from './edit';

export type Param = { id: string; label: string; unit: string; get: number; set: (s: Structure, v: number) => Structure; /** Values the structure allows. */ limits: [number, number] };
export type SweepRange = { param: string; from: number; to: number; step: number };
export const MAX_POINTS = 201;

export function parameters(s: Structure): Param[] {
  const widest = Math.max(1, ...s.layers.flatMap(l => l.shapes.map(q => Math.max(q.width, q.profile === 'trapezoid' ? q.topWidth : 0))));
  const list: Param[] = [
    { id: 'wavelength', label: 'Wavelength', unit: 'nm', get: s.wavelength, limits: [1, 1e7], set: (t, wavelength) => ({ ...t, wavelength }) },
    { id: 'theta', label: 'Angle', unit: '°', get: s.theta, limits: [-89, 89], set: (t, theta) => ({ ...t, theta }) },
  ];
  if (isSolid(s.kind)) list.push({ id: 'phi', label: 'Azimuth', unit: '°', get: s.phi, limits: [-180, 180], set: (t, phi) => ({ ...t, phi }) });
  if (!isAlone(s.kind)) list.push({ id: 'period', label: s.kind === 'crossed' ? 'Period x' : 'Period', unit: 'nm', get: s.period, limits: [widest, 1e6], set: (t, period) => ({ ...t, period }) });
  s.layers.forEach((l, i) => {
    list.push({ id: `t:${l.id}`, label: `Layer ${i + 1} thickness`, unit: 'nm', get: l.thickness, limits: [0, 1e6], set: (t, thickness) => ({ ...t, layers: t.layers.map(q => q.id === l.id ? { ...q, thickness } : q) }) });
    // The top follows in proportion. Rounding the ratio gives the same one back at every step of the sweep.
    if (isSolid(s.kind)) l.shapes.forEach((q, j) => { const name = `Layer ${i + 1}, shape ${j + 1}`;
      // A shape that cannot push its layer up stays a little lower than the layer, so that its height remains a value of its own.
      const free = grows(s, l), top = l.thickness - 0.05, held = isSphere(q, l.thickness) && !free && !(l.shapes.length === 1 && q.height === undefined);
      if (isRound(q)) list.push({ id: `d:${q.id}`, label: `${name} diameter`, unit: 'nm', get: q.width, limits: [1, Math.min(s.kind === 'body' ? 1e5 : Math.min(s.period, s.periodY), held ? Math.max(q.width, top) : 1e5)], set: (t, v) => setDiameter(t, q.id, v) });
      if (q.height !== undefined || (free && l.shapes.length > 1)) list.push({ id: `h:${q.id}`, label: `${name} height`, unit: 'nm', get: q.height ?? l.thickness, limits: [1, free ? 1e5 : Math.max(1, top)], set: (t, height) => setEnds(t, q.id, { height }) });
      if (q.plan !== 'ellipse') list.push({ id: `a:${q.id}`, label: `${name} rotation`, unit: '°', get: q.turn ?? 0, limits: [-180, 180], set: (t, turn) => ({ ...t, layers: t.layers.map(a => ({ ...a, shapes: a.shapes.map(b => b.id === q.id ? { ...b, turn: turn || undefined } : b) })) }) }); });
    l.shapes.forEach((q, j) => { const ratio = q.width > 0 ? Number((q.topWidth / q.width).toFixed(5)) : 0; if (q.width > 0) list.push({ id: `w:${q.id}`, label: `Layer ${i + 1}, shape ${j + 1} width`, unit: 'nm', get: q.width, limits: [0, s.period / Math.max(1, ratio)], set: (t, width) => ({ ...t, layers: t.layers.map(a => ({ ...a, shapes: a.shapes.map(b => b.id === q.id ? { ...b, width, topWidth: Number((width * ratio).toFixed(4)) } : b) })) }) }); });
  });
  return list;
}
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return Number(((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p).toPrecision(3)); };
/** About 33 points around the present value, on round numbers. */
export function defaultSweep(s: Structure, id = 'wavelength'): SweepRange {
  const list = parameters(s), p = list.find(v => v.id === id) ?? list[0]; let range: [number, number, number];
  if (p.id === 'theta') range = [Math.min(0, Math.floor(p.get / 10) * 10), Math.max(60, Math.min(88, Math.ceil(p.get / 10) * 10)), 2];
  else if (p.unit === '°') range = [Math.floor(p.get / 10) * 10 - 40, Math.floor(p.get / 10) * 10 + 50, 5];
  else { const step = nice(Math.max(p.get, 10) * (p.id === 'wavelength' ? 0.13 : 0.3) / 16), mid = Math.round(p.get / step) * step; range = [mid - 16 * step, mid + 16 * step, step]; }
  let [from, to, step] = range; if (p.id === 'wavelength') for (const m of s.materials) if (m.range && s.wavelength >= m.range[0] && s.wavelength <= m.range[1]) { from = Math.max(from, m.range[0]); to = Math.min(to, m.range[1]); }
  from = Math.max(from, p.limits[0]); to = Math.min(to, p.limits[1]);
  // Cut ends move inwards to a whole step, so the grid still meets the present value.
  const mid = Math.round(p.get / step) * step; from = mid - Math.floor((mid - from) / step + 1e-9) * step; to = mid + Math.floor((to - mid) / step + 1e-9) * step;
  // A value at its limit is often not round: the grid then starts or ends at the value itself.
  if (p.get < from) from = Math.ceil(p.get * 1e4) / 1e4; if (p.get > to) { const end = Math.floor(p.get * 1e4) / 1e4; from = end - Math.floor((end - from) / step + 1e-9) * step; to = end; }
  if (!(to > from)) { from = Math.max(p.limits[0], p.get - step); to = Math.min(p.limits[1], p.get + step); }
  return { param: p.id, from: Number(from.toFixed(4)), to: Number(to.toFixed(4)), step };
}
/** A narrower or wider range around the present value, with enough points to follow a sharp line. */
export function zoomSweep(r: SweepRange, p: Param, factor: number): SweepRange {
  const span = Math.min(p.limits[1] - p.limits[0], Math.max(0.02, (r.to - r.from) * factor)), step = Math.max(1e-4, Number((span / (MAX_POINTS - 1)).toPrecision(2))), side = Math.min((MAX_POINTS - 1) / 2, Math.floor(span / 2 / step + 1e-6)), below = Math.min(side, Math.floor((p.get - p.limits[0]) / step + 1e-6)), above = Math.min(side, Math.floor((p.limits[1] - p.get) / step + 1e-6));
  return { param: r.param, from: Number((p.get - below * step).toFixed(4)), to: Number((p.get + above * step).toFixed(4)), step };
}
/** Whether a value lies outside the range by more than rounding. */
export const outside = (r: SweepRange, v: number) => v < r.from - 1e-3 || v > r.to + 1e-3;
export function sweepPoints(r: SweepRange): number[] {
  const n = Math.floor((r.to - r.from) / r.step + 1e-6) + 1; return n >= 2 && r.step > 0 ? Array.from({ length: Math.min(MAX_POINTS, n) }, (_, i) => Number((r.from + i * r.step).toFixed(4))) : [];
}
export function sweepProblem(r: SweepRange, p: Param): string | null {
  if (!(r.step > 0)) return 'The step must be positive.'; if (!(r.to > r.from)) return 'The end must be larger than the start.';
  if ((r.to - r.from) / r.step + 1 > MAX_POINTS + 1e-6) return `At most ${MAX_POINTS} points: use a larger step.`; if ((r.to - r.from) / r.step < 1) return 'The step is larger than the range.';
  if (r.from < p.limits[0] - 1e-9) return `The start must be at least ${Number(p.limits[0].toFixed(2))}.`; if (r.to > p.limits[1] + 1e-9) return `The end must be at most ${Number(p.limits[1].toFixed(2))}.`; return null;
}
/** Coarse points first, so the curve takes shape early. */
export const coarseFirst = (n: number) => { const all = Array.from({ length: n }, (_, i) => i); return [...all.filter(i => i % 4 === 0), ...all.filter(i => i % 4 === 2), ...all.filter(i => i % 2)]; };

/** Differences keep two significant digits, so a small one never reads as zero. */
export const gap = (v: number) => v === 0 ? '0' : v < 1e-6 ? '< 0.000001' : v.toFixed(Math.max(2, 1 - Math.floor(Math.log10(v))));
/** The largest distance still called agreement. */
const CLOSE = 0.02;
/** One sentence on how far the methods are from the reference. */
export function verdict(kind: Structure['kind'], reference: { name: string; outcome: Outcome }, others: { name: string; outcome: Outcome }[]): string {
  const far = others.flatMap(o => { const d = deviation(o.outcome, reference.outcome, kind); return d === null ? [] : [{ name: o.name, d }]; }).sort((a, b) => b.d - a.d); if (!far.length) return '';
  const show = (d: number) => isAlone(kind) ? `${gap(100 * d)} %` : gap(d); const [worst, second] = far;
  if (far.length === 1 && worst.d <= CLOSE) return `${worst.name} agrees with ${reference.name} to ${worst.d > 0 && worst.d < 1e-6 && !isAlone(kind) ? 'better than 0.000001' : show(worst.d)}.`;
  if (far.length === 1 || worst.d > 10 * second.d) return `${worst.name} is ${show(worst.d)} away from ${reference.name}.${second ? far.length === 2 ? ` ${second.name} agrees to ${show(second.d)}.` : ` The others agree to ${show(second.d)}.` : ''}`;
  return worst.d > CLOSE ? `The methods differ from ${reference.name} by up to ${show(worst.d)}.` : `All ${far.length + 1} methods agree to ${show(worst.d)}.`;
}

/** One row per point and method, one column per quantity that any of them reports. */
export function sweepCsv(p: Param, kind: Structure['kind'], tracks: { name: string; xs: number[]; outcomes: (Outcome | null)[] }[]): string {
  const cell = (v: string | number | null) => v === null ? '' : typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : String(v), columns = quantities(kind, tracks.flatMap(t => t.outcomes.filter(o => o !== null)));
  return [[`${p.label} (${p.unit})`, 'Method', ...columns.map(q => q.label + (isAlone(kind) ? ` (${crossUnit(kind)})` : ''))], ...tracks.flatMap(t => t.xs.flatMap((x, i) => { const o = t.outcomes[i]; return o ? [[x, t.name, ...columns.map(q => pick(o, q.id))]] : []; }))].map(r => r.map(cell).join(',')).join('\n') + '\n';
}
