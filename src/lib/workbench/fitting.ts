/** Fits a structure to measured readings: which sizes and indices explain them best, and how well the readings pin them down. */
import { invert } from '../measurement/fit';
import { anglesOf, jonesOfOrder, pairOf, polarized } from '../measurement/response';
import { gauss, random } from '../measurement/signal';
import { EV_NM, isAlone, isFlat, isSolid, pick, problems, type Outcome, type Structure } from './model';
import { parameters } from './sweep';

/** What a column of readings can hold. `light` is the polarization to calculate; without it the structure keeps its own. */
export type Kind = 'R' | 'T' | 'A' | 'R0' | 'T0' | 'Rp' | 'Rs' | 'Tp' | 'Ts' | 'psi' | 'delta' | 'sca' | 'abs' | 'ext';
export const KINDS: Record<Kind, { label: string; unit: string; noise: number }> = {
  R: { label: 'Reflection', unit: '', noise: 0.005 }, T: { label: 'Transmission', unit: '', noise: 0.005 }, R0: { label: 'Reflection like a mirror', unit: '', noise: 0.005 }, T0: { label: 'Transmission straight through', unit: '', noise: 0.005 }, A: { label: 'Absorption', unit: '', noise: 0.005 },
  Rp: { label: 'Reflection of p light', unit: '', noise: 0.005 }, Rs: { label: 'Reflection of s light', unit: '', noise: 0.005 }, Tp: { label: 'Transmission of p light', unit: '', noise: 0.005 }, Ts: { label: 'Transmission of s light', unit: '', noise: 0.005 },
  psi: { label: 'Ψ', unit: '°', noise: 0.1 }, delta: { label: 'Δ', unit: '°', noise: 0.3 },
  sca: { label: 'Scattering cross section', unit: 'own', noise: 0 }, abs: { label: 'Absorption cross section', unit: 'own', noise: 0 }, ext: { label: 'Extinction cross section', unit: 'own', noise: 0 },
};
const NAMES: [RegExp, Kind][] = [[/^(r|r_?tot(al)?|reflect\w*)$/, 'R'], [/^(t|t_?tot(al)?|transm\w*)$/, 'T'], [/^(r_?0|specular\w*)$/, 'R0'], [/^(t_?0|direct\w*)$/, 'T0'], [/^(a|abs|absorp\w*|absorbed)$/, 'A'], [/^(r_?p|r_?tm)$/, 'Rp'], [/^(r_?s|r_?te)$/, 'Rs'], [/^(t_?p|t_?tm)$/, 'Tp'], [/^(t_?s|t_?te)$/, 'Ts'], [/^(psi|ψ)$/, 'psi'], [/^(delta|del|δ)$/, 'delta']];
const OBJECTS: [RegExp, Kind][] = [[/^(sca\w*|csca)$/, 'sca'], [/^(a|abs\w*|cabs)$/, 'abs'], [/^(e|ext\w*|cext)$/, 'ext']];

export type Column = { kind: Kind; values: (number | null)[]; percent: boolean };
export type Readings = { axis: 'wavelength' | 'theta'; x: number[]; columns: Column[]; notes: string[] };
export const MAX_READINGS = 400;
const clean = (v: string) => v.toLowerCase().replace(/[([].*$/, '').replace(/%|\bpercent\b|\bin\b/g, '').trim().replace(/[\s-]+/g, '_');
const named = (v: string, alone: boolean) => (alone ? OBJECTS : NAMES).find(([re]) => re.test(clean(v)))?.[1];
/** Cells of one line. A quoted cell may hold the separator. */
function cells(line: string, by: string): string[] { if (by === ' ') return line.trim().split(/\s+/); const out: string[] = []; let cell = '', open = false; for (const ch of line) { if (ch === '"') open = !open; else if (ch === by && !open) { out.push(cell.trim()); cell = ''; } else cell += ch; } out.push(cell.trim()); return out; }
const DECIMAL = /^[-+−]?\d+,\d+%?$/;
/** What separates the columns, and whether a comma is the decimal point. */
function layout(lines: string[]): { by: string; comma: boolean } {
  const data = lines.filter(l => /^["\s]*[-+−]?[\d.]/.test(l)), some = data.length ? data : lines; for (const by of ['\t', ';']) if (some.every(l => l.includes(by))) return { by, comma: some.some(l => cells(l, by).some(c => DECIMAL.test(c))) && !some.some(l => /\d\.\d/.test(l)) };
  if (some.some(l => /"[^"]*\d,\d[^"]*"/.test(l))) return { by: ',', comma: true };
  // “500,0 0,312” is a table with decimal commas; “500, 0.312” and “500,0.312” are not.
  const words = some.map(l => l.trim().split(/\s+/)); if (words.every(w => w.length > 1 && w.every(c => /^[-+−]?\d+(,\d+)?%?$/.test(c))) && words.some(w => w.some(c => DECIMAL.test(c)))) return { by: ' ', comma: true };
  return { by: some.some(l => l.includes(',')) ? ',' : ' ', comma: false };
}
const number = (v: string, comma: boolean) => { const t = (comma ? v.replace(',', '.') : v).replace('−', '-').replace(/\s*%$/, ''); return t === '' ? NaN : Number(t); };
/** What the first column holds, from its name and unit. Null when the name says nothing known. */
function axisOf(name: string): { axis: Readings['axis']; unit: 'nm' | 'um' | 'ev' | 'cm' | null } | null {
  const t = name.toLowerCase(); if (/angle|theta|θ|\bdeg|°|\baoi\b|incidence/.test(t)) return { axis: 'theta', unit: null };
  if (/wave ?number|cm\s*(\^?-1|⁻¹)|1\/cm/.test(t)) return { axis: 'wavelength', unit: 'cm' }; if (/\bev\b|energy/.test(t)) return { axis: 'wavelength', unit: 'ev' }; if (/(^|[^a-z])[µμu]m\b|micro/.test(t)) return { axis: 'wavelength', unit: 'um' }; if (/\bnm\b|nano/.test(t)) return { axis: 'wavelength', unit: 'nm' };
  return /wave|lambda|λ|^wl$/.test(t) ? { axis: 'wavelength', unit: null } : null;
}
/** Reads a table with one row per wavelength or angle. The first line may name the columns. Throws a sentence for people. */
export function readTable(text: string, s: Structure): Readings {
  const alone = isAlone(s.kind), raw = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(l => /[^\s,;]/.test(l)), marked = (l: string) => /^[#%!]/.test(l), lines = raw.filter(l => !marked(l)); if (!lines.length) throw new Error('Paste a table with one row for each wavelength or angle.');
  const { by, comma } = layout(lines), rows = lines.map(l => cells(l, by)), notes: string[] = [], wordy = (r: string[]) => !Number.isFinite(number(r[0], comma)); let head = wordy(rows[0]) ? rows.shift()! : null;
  // Some programs put the names behind a comment sign.
  if (!head) for (const l of raw.slice(0, raw.indexOf(lines[0])).reverse()) { const c = cells(l.replace(/^[#%!\s]+/, ''), by === ' ' && l.includes(',') ? ',' : by); if (c.length > 1 && axisOf(c[0]) && c.slice(1).some(v => named(v, alone))) { head = c; break; } }
  // A second line can hold the units.
  if (head && rows.length && wordy(rows[0]) && rows[0].some(v => /nm|[µμu]m|ev|°|deg|%|cm/i.test(v))) { const units = rows.shift()!; head = head.map((v, i) => units[i] ? `${v} (${units[i]})` : v); }
  const good = rows.filter(r => Number.isFinite(number(r[0], comma))); if (rows.length > good.length) notes.push(`${rows.length - good.length} line${rows.length - good.length > 1 ? 's' : ''} without a number at the start left out.`);
  if (good.length < 2) throw new Error('At least two rows with numbers are needed.'); if (good.length > MAX_READINGS) throw new Error(`At most ${MAX_READINGS} rows fit. Leave out every second one, or more.`);
  const first = head ? axisOf(head[0]) : { axis: 'wavelength' as const, unit: null }; if (!first) throw new Error(`The first column is called “${head![0]}”. Name it wavelength (nm), wavelength (µm), energy (eV), wavenumber (cm-1) or angle.`);
  const { axis, unit } = first; let x = good.map(r => number(r[0], comma));
  if (axis === 'wavelength') { if (x.some(v => !(v > 0))) throw new Error('Wavelengths must be above zero.'); if (unit === 'ev') { x = x.map(v => EV_NM / v); notes.push('Energies in eV became wavelengths.'); } else if (unit === 'cm') { x = x.map(v => 1e7 / v); notes.push('Wavenumbers became wavelengths.'); } else if (unit === 'um' || !unit && Math.max(...x) < 50) { x = x.map(v => 1000 * v); notes.push('Wavelengths read as µm.'); } } else if (x.some(v => Math.abs(v) >= 90)) throw new Error('Angles must be below 90°.');
  const usual: Kind[] = alone ? ['ext', 'sca', 'abs'] : ['R', 'T'], width = Math.max(...good.map(r => r.length)), found: { kind: Kind; c: number }[] = [];
  for (let c = 1; c < width; c++) { if (good.every(r => !r[c])) continue; const kind = head ? named(head[c] ?? '', alone) : usual[c - 1]; if (!kind) notes.push(`Column ${c + 1}${head?.[c] ? ` (${head[c]})` : ''} left out: its meaning is not known.`); else if (found.some(q => q.kind === kind)) notes.push(`Column ${c + 1} left out: there is already one for ${KINDS[kind].label}.`); else found.push({ kind, c }); }
  if (!found.length) throw new Error(`No column is known. Name them in the first line, for example: ${alone ? 'wavelength, extinction or wavelength, scattering' : 'wavelength, R, T or wavelength, psi, delta'}.`);
  // One table has one habit: a column that says percent, or cannot be a share, speaks for the others that say nothing.
  const share = (k: Kind) => /^[RTA]/.test(k), says = ({ c }: { c: number }) => /%|percent/i.test(head?.[c] ?? '') || good.some(r => /%$/.test(r[c] ?? '')), large = ({ c }: { c: number }) => good.some(r => number(r[c] ?? '', comma) > 1.5), habit = found.some(q => share(q.kind) && !says(q) && large(q)) || found.some(q => share(q.kind) && says(q)) && !found.some(q => share(q.kind) && !says(q) && !large(q));
  const columns = found.map((q): Column => { const percent = share(q.kind) && (says(q) || habit); return { kind: q.kind, percent, values: good.map(r => { const v = number(r[q.c] ?? '', comma); return Number.isFinite(v) ? percent ? v / 100 : v : null; }) }; });
  if (columns.some(c => c.percent)) notes.push('Values in percent became shares.'); return { axis, x, columns, notes };
}

export type Unknown = { id: string; label: string; unit: string; get: number; set: (s: Structure, v: number) => Structure; limits: [number, number] };
/** Everything a fit may change: sizes, the angle, and the index of materials with one fixed value. */
export function unknowns(s: Structure, axis: Readings['axis'], /** Leaves out what the method cannot follow, such as an ellipse for a series that needs circles. */ allowed: (s: Structure) => boolean = () => true): Unknown[] {
  const used = new Set([s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])]), out: Unknown[] = parameters(s).filter(p => p.id !== 'wavelength' && p.id !== axis && p.id !== 'phi' && !(p.id === 'period' && isFlat(s))).map(p => ({ ...p }));
  if (axis === 'wavelength') { const at = out.findIndex(p => p.id === 'theta'); if (at >= 0) out.push(...out.splice(at, 1)); } else out.push({ id: 'tilt', label: 'Error of the angle', unit: '°', get: 0, limits: [-5, 5], set: (t, v) => ({ ...t, theta: t.theta + v }) });
  // A circle in a layer of its own keeps its shape when its size changes.
  if (!isSolid(s.kind)) s.layers.forEach((l, i) => { const q = l.shapes[0]; if (l.shapes.length === 1 && q.profile === 'ellipse' && Math.abs(q.width - l.thickness) < 1e-6) out.unshift({ id: `d:${q.id}`, label: `Layer ${i + 1}, diameter`, unit: 'nm', get: q.width, limits: [1, isAlone(s.kind) ? 1e5 : s.period], set: (t, v) => ({ ...t, layers: t.layers.map(a => a.id === l.id ? { ...a, thickness: v, shapes: a.shapes.map(b => ({ ...b, width: v, topWidth: v })) } : a) }) }); });
  for (const m of s.materials) if (used.has(m.id) && m.model.kind === 'constant' && !(m.model.n === 1 && !m.model.k)) for (const part of ['n', 'k'] as const) out.push({ id: `${part}:${m.id}`, label: `${part === 'n' ? 'Index n' : 'Absorption k'} of ${m.name.replace(/, n = .*$/, '')}`, unit: '', get: m.model[part], limits: part === 'n' ? [0.05, 10] : [0, 20], set: (t, v) => ({ ...t, materials: t.materials.map(q => q.id === m.id && q.model.kind === 'constant' ? { ...q, model: { ...q.model, [part]: v } } : q) }) });
  return out.filter(u => { const [a, b] = around(u), v = b > u.get ? u.get + 0.1 * (b - u.get) : a; return allowed(u.set(s, v)); });
}
/** The size of a round shape, or else the first thickness. */
export const likely = (list: Unknown[]) => (list.find(u => u.id.startsWith('d:')) ?? list.find(u => u.id.startsWith('t:')) ?? list[0])?.id;
/** A range to search when the person gives none: a quarter to both sides, or a fixed width for angles and small indices. */
export const around = (u: Unknown): [number, number] => { const w = u.id === 'tilt' ? 1 : u.unit === '°' ? 5 : u.id.startsWith('n:') ? 0.15 * u.get : u.id.startsWith('k:') ? Math.max(0.05, 0.5 * u.get) : Math.max(5, 0.25 * u.get); const r = (v: number) => Math.min(u.limits[1], Math.max(u.limits[0], Number(v.toPrecision(4)))); return [r(u.get - w), r(u.get + w)]; };

/** One calculation that the fit needs. */
export type Task = { structure: Structure; key: string };
export type Solver = (s: Structure, signal?: AbortSignal) => Promise<Outcome>;
const two = (kind: Kind) => !['R', 'T', 'A', 'R0', 'T0', 'sca', 'abs', 'ext'].includes(kind);
/** What the instrument would read at one point, for every column. */
async function read(s: Structure, columns: Column[], turn: boolean, solve: Solver, signal?: AbortSignal): Promise<(number | null)[]> {
  const both = columns.some(c => two(c.kind)), own = columns.some(c => !two(c.kind)), [o, p, q] = await Promise.all([own ? solve(s, signal) : null, both ? solve(polarized(s, 'p'), signal) : null, both ? solve(polarized(s, 's'), signal) : null]);
  const zero = (v: Outcome | null) => v?.orders.find(r => r.m === 0 && r.n === 0), jones = p && q ? jonesOfOrder(zero(p), zero(q), 'reflected') : null, angles = jones ? anglesOf(pairOf(jones)) : null;
  return columns.map(c => c.kind === 'Rp' ? p!.reflected : c.kind === 'Rs' ? q!.reflected : c.kind === 'Tp' ? p!.transmitted : c.kind === 'Ts' ? q!.transmitted : c.kind === 'psi' ? angles?.psi ?? null : c.kind === 'delta' ? angles?.delta == null ? null : turn ? (360 - angles.delta) % 360 : angles.delta : c.kind === 'R0' ? pick(o!, 'r:0,0') : c.kind === 'T0' ? pick(o!, 't:0,0') : c.kind === 'A' ? 1 - (o!.reflected ?? NaN) - (o!.transmitted ?? NaN) : pick(o!, c.kind));
}
/** Shortest way around the circle. */
const turned = (d: number) => ((d + 180) % 360 + 360) % 360 - 180;

export type Free = { unknown: Unknown; from: number; to: number };
export type Problem = { structure: Structure; readings: Readings; /** Noise of one reading in every column, in its unit. */ noise: number[]; free: Free[]; /** The instrument counts Δ the other way round. */ turn?: boolean };
export type Solution = { values: number[]; /** Standard error of every value. */ error: number[]; correlation: number[][]; /** Mean misfit in units of the noise: 1 means that noise explains it. */ misfit: number; /** Neighbouring readings miss in the same direction, so the rest is no noise. */ trend: boolean; /** Calculated readings, per column. */ curves: (number | null)[][]; atEdge: number[]; settled: boolean };
export type Report = { best: Solution; /** Another place in the range that explains the readings nearly as well. */ rival: Solution | null; solves: number; cancelled?: boolean };
export type Progress = { stage: 'search' | 'refine' | 'errors'; done: number; of: number; misfit: number | null };

const halton = (i: number, base: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; }, PRIMES = [2, 3, 5, 7, 11, 13];
export const MAX_FREE = PRIMES.length;

/**
 * Looks at places spread evenly over the ranges, then improves the best ones with Levenberg and Marquardt's method.
 * The starts matter: thickness fits have many valleys, and a fit walks into the nearest one.
 */
export async function fitStructure(q: Problem, solve: Solver, report: (p: Progress) => void = () => {}, signal?: AbortSignal): Promise<Report> {
  const { structure, readings, free } = q, n = free.length, cols = readings.columns, w = q.noise; let solves = 0, reason: string | null = null;
  const unsure = cols.find((_, i) => !(w[i] > 0)); if (unsure) throw new Error(`The noise of ${KINDS[unsure.kind].label} must be above zero.`);
  if (!n) throw new Error('Choose at least one value to fit.'); if (n > MAX_FREE) throw new Error(`At most ${MAX_FREE} values can be fitted together.`); const bad = free.find(f => !(f.to > f.from)); if (bad) throw new Error(`The range of ${bad.unknown.label} is empty.`);
  for (const x of readings.x) { const why = problems({ ...structure, [readings.axis]: x } as Structure)[0]; if (why) throw new Error(`At ${Number(x.toPrecision(5))} ${readings.axis === 'theta' ? '°' : 'nm'}: ${why}`); }
  const total = cols.reduce((t, c) => t + c.values.filter(v => v !== null).length, 0); if (total <= n) throw new Error('There must be more readings than values to fit.');
  const count: Solver = (s, g) => { solves++; return solve(s, g); }, stop = () => { if (signal?.aborted) throw new DOMException('Stopped', 'AbortError'); };
  const put = (u: number[], x: number) => free.reduce((s, f, i) => f.unknown.set(s, f.from + u[i] * (f.to - f.from)), { ...structure, [readings.axis]: x } as Structure);
  type Point = { u: number[]; model: (number | null)[][]; r: number[]; chi: number };
  const all = readings.x.map((_, i) => i), short = readings.axis === 'wavelength' ? Math.min(...readings.x) : structure.wavelength, long = readings.axis === 'wavelength' ? Math.max(...readings.x) : short, dense = Math.max(1.5, ...structure.materials.map(m => m.model.kind === 'constant' && m.model.k < 0.5 ? m.model.n : 1.5));
  // Every half wavelength of thickness is a valley of its own. Each needs a few starts, and enough readings to tell it from the next.
  const valleys = Math.max(1, ...free.filter(f => f.unknown.unit === 'nm').map(f => 2 * dense * (f.to - f.from) / short)), fringes = 2 * dense * structure.layers.reduce((t, l) => t + l.thickness, 0) * (1 / short - 1 / long), few = Math.min(all.length, Math.max(24, Math.ceil(5 * fringes)));
  const sparse = all.length <= few ? all : Array.from({ length: few }, (_, i) => Math.round(i * (all.length - 1) / (few - 1)));
  /** Misses at the given rows, each in units of its noise. A point without a result counts as far off. */
  const at = async (u: number[], rows = all): Promise<Point> => { stop(); const drawn = rows.map(i => put(u, readings.x[i])), bad = drawn.map(t => problems(t)[0]).find(Boolean); let list: (number | null)[][] = [];
    // A place that cannot be built or calculated is infinitely bad, so the fit turns away from it.
    try { if (bad) throw new Error(bad); list = await Promise.all(drawn.map(t => read(t, cols, !!q.turn, count, signal))); } catch (e) { stop(); reason ??= (e as Error).message; return { u, model: [], r: [], chi: Infinity }; } stop();
    const r: number[] = []; rows.forEach((i, a) => cols.forEach((c, j) => { const have = c.values[i] ?? null, got = list[a][j]; if (have === null) return; r.push(got === null || !Number.isFinite(got) ? 1e3 : (c.kind === 'delta' ? turned(got - have) : got - have) / w[j]); })); return { u, model: cols.map((_, j) => list.map(v => v[j])), r, chi: r.reduce((t, v) => t + v * v, 0) }; };
  const clamp = (v: number) => Math.min(1, Math.max(0, v)), here = free.map(f => clamp((f.unknown.get - f.from) / (f.to - f.from)));
  const starts = [here, ...Array.from({ length: Math.min(260, Math.max([24, 40, 60, 80, 100, 120][n - 1], Math.ceil(4 * valleys * (n > 1 ? 1.5 : 1)))) }, (_, i) => PRIMES.slice(0, n).map(b => halton(i + 1, b)))], tried: Point[] = [];
  // A few places at a time keep all workers busy and can still be stopped.
  for (let i = 0; i < starts.length; i += 4) { tried.push(...await Promise.all(starts.slice(i, i + 4).map(u => at(u, sparse)))); report({ stage: 'search', done: Math.min(i + 4, starts.length), of: starts.length, misfit: null }); }
  if (tried.every(p => p.chi === Infinity)) throw new Error(reason ?? 'No place in the ranges can be calculated.'); const lost = cols.findIndex((c, j) => tried.every(p => p.chi === Infinity || p.model[j].every(v => v === null))); if (lost >= 0) throw new Error(`The reference method does not calculate this column: ${KINDS[cols[lost].kind].label}.`);
  const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))), chosen: Point[] = []; for (const p of tried.filter(p => p.chi < Infinity).sort((a, b) => a.chi - b.chi)) if (chosen.length < (valleys > 6 ? 6 : 4) && chosen.every(c => far(c.u, p.u) > Math.min(0.08, 0.6 / valleys))) chosen.push(p);
  const H = 2e-3, sum = (a: number[], b: number[]) => a.reduce((t, v, i) => t + v * b[i], 0);
  const slope = async (p: Point, h: number, rows: number[], both: boolean) => Promise.all(p.u.map(async (v, j) => { const move = (d: number) => { const u = [...p.u]; u[j] = v + d; return at(u, rows); }, one = (a: Point, d: number) => a.r.map((x, i) => (x - p.r[i]) / d), up = v + h <= 1 ? await move(h) : null, ok = up && up.chi < Infinity; if (ok && !both) return one(up, h);
    const down = v - h >= 0 ? await move(-h) : null; return down && down.chi < Infinity ? ok ? up.r.map((x, i) => (x - down.r[i]) / (2 * h)) : one(down, -h) : ok ? one(up, h) : p.r.map(() => 0); }));
  const climb = async (start: number[], rows: number[], steps: number): Promise<{ p: Point; settled: boolean }> => { let p = await at(start, rows), damp = 1e-3; if (p.chi === Infinity) return { p, settled: false };
    for (let k = 0; k < steps; k++) { const J = await slope(p, H, rows, false), g = J.map(a => sum(a, p.r)), M = J.map(a => J.map(b => sum(a, b))); let moved = false;
      for (let t = 0; t < 9 && !moved; t++) { // A value at its limit that wants to go further is left out.
        const open = p.u.map((v, i) => !(v <= 0 && g[i] > 0 || v >= 1 && g[i] < 0)), inv = invert(M.map((row, i) => row.map((v, j) => !open[i] || !open[j] ? +(i === j) : i === j ? v * (1 + damp) + 1e-12 : v))); if (!inv) { damp *= 10; continue; }
        const next = p.u.map((v, i) => open[i] ? clamp(v - sum(inv[i], g.map((x, j) => open[j] ? x : 0))) : v), c = await at(next, rows); if (c.chi <= p.chi) { const small = far(next, p.u) < 1e-6 || p.chi - c.chi < 1e-6 * (p.chi + 1e-9); p = c; damp = Math.max(1e-9, damp / 10); moved = true; if (small) return { p, settled: true }; } else damp *= 6; }
      if (!moved) return { p, settled: true }; } return { p, settled: false }; };
  const found: { p: Point; settled: boolean }[] = []; for (const [i, c] of chosen.entries()) { report({ stage: 'refine', done: i, of: chosen.length + 1, misfit: found.length ? Math.sqrt(Math.min(...found.map(f => f.p.chi)) / total) : null }); const f = await climb(c.u, sparse, 14), full = sparse === all ? f : await climb(f.p.u, all, 8); if (full.p.chi < Infinity && found.every(o => far(o.p.u, full.p.u) > Math.min(0.01, 0.1 / valleys))) found.push(full); }
  if (!found.length) throw new Error(reason ?? 'No place in the ranges can be calculated.');
  found.sort((a, b) => a.p.chi - b.p.chi); report({ stage: 'errors', done: 0, of: 1, misfit: Math.sqrt(found[0].p.chi / total) });
  const finish = async ({ p, settled }: { p: Point; settled: boolean }): Promise<Solution> => {
    const J = await slope(p, H / 2, all, true), size = J.map(a => Math.sqrt(sum(a, a))), cov = size.every(v => v > 0) ? invert(J.map((a, i) => J.map((b, j) => sum(a, b) / (size[i] * size[j]))), 1e-9) : null, misfit = Math.sqrt(p.chi / (total - n)), span = free.map(f => f.to - f.from);
    // Noise that is larger than stated widens the errors. Smaller misses do not shrink them.
    const widen = Math.max(1, misfit), error = p.u.map((_, i) => cov ? widen * Math.sqrt(Math.max(0, cov[i][i])) / size[i] * span[i] : Infinity);
    const per = cols.map((c, j) => { const r = c.values.flatMap((v, i) => v === null || p.model[j][i] === null ? [] : [c.kind === 'delta' ? turned(p.model[j][i]! - v) : p.model[j][i]! - v]); return r.length < 8 ? 0 : sum(r.slice(1), r.slice(0, -1)) / Math.max(sum(r, r), 1e-300) * Math.sqrt(r.length); });
    return { values: p.u.map((v, i) => free[i].from + v * span[i]), error, correlation: p.u.map((_, i) => p.u.map((_, j) => cov ? cov[i][j] / Math.sqrt(cov[i][i] * cov[j][j]) : NaN)), misfit, trend: misfit > 1.3 && Math.max(...per) > 3, curves: p.model, atEdge: p.u.flatMap((v, i) => v < 1e-6 || v > 1 - 1e-6 ? [i] : []), settled };
  };
  const best = await finish(found[0]), close = found.slice(1).find(f => Math.sqrt(f.p.chi / (total - n)) < 1.5 * Math.max(1, best.misfit)); return { best, rival: close ? await finish(close) : null, solves };
}
export const withValues = (s: Structure, free: Free[], values: number[]) => free.reduce((t, f, i) => f.unknown.id === 'tilt' ? t : f.unknown.set(t, Number(values[i].toPrecision(6))), s);

/** Readings that this structure would give, with random noise. They are marked as made up wherever they are shown. */
export async function invent(s: Structure, axis: Readings['axis'], x: number[], kinds: Kind[], solve: Solver, seed = 1): Promise<Readings> {
  const r = random(seed), columns = kinds.map(kind => ({ kind, values: [] as (number | null)[], percent: false })), list = await Promise.all(x.map(v => read({ ...s, [axis]: v } as Structure, columns, false, solve)));
  columns.forEach((c, j) => { const top = Math.max(...list.map(v => Math.abs(v[j] ?? 0))), noise = KINDS[c.kind].noise || 0.01 * top; c.values = list.map(v => v[j] === null ? null : v[j]! + noise * gauss(r)); }); return { axis, x, columns, notes: [] };
}
export const tableOf = (q: Readings) => [[q.axis === 'theta' ? 'angle (deg)' : 'wavelength (nm)', ...q.columns.map(c => c.kind)].join(', '), ...q.x.map((x, i) => [Number(x.toFixed(3)), ...q.columns.map(c => c.values[i] === null ? '' : Number(c.values[i]!.toPrecision(5)))].join(', '))].join('\n');
