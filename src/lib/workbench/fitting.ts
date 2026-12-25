/** Fits a structure to measured readings: which sizes and indices explain them best, and how well the readings pin them down. */
import { invert } from '../measurement/fit';
import { anglesOf, jonesOfOrder, pairOf, polarized } from '../measurement/response';
import { gauss, random } from '../measurement/signal';
import { isAlone, isFlat, pick, type Outcome, type Structure } from './model';
import { parameters } from './sweep';

/** What a column of readings can hold. `light` is the polarization to calculate; without it the structure keeps its own. */
export type Kind = 'R' | 'T' | 'A' | 'Rp' | 'Rs' | 'Tp' | 'Ts' | 'psi' | 'delta' | 'sca' | 'abs' | 'ext';
export const KINDS: Record<Kind, { label: string; unit: string; noise: number }> = {
  R: { label: 'Reflection', unit: '', noise: 0.005 }, T: { label: 'Transmission', unit: '', noise: 0.005 }, A: { label: 'Absorption', unit: '', noise: 0.005 },
  Rp: { label: 'Reflection of p light', unit: '', noise: 0.005 }, Rs: { label: 'Reflection of s light', unit: '', noise: 0.005 }, Tp: { label: 'Transmission of p light', unit: '', noise: 0.005 }, Ts: { label: 'Transmission of s light', unit: '', noise: 0.005 },
  psi: { label: 'Ψ', unit: '°', noise: 0.1 }, delta: { label: 'Δ', unit: '°', noise: 0.3 },
  sca: { label: 'Scattering cross section', unit: 'own', noise: 0 }, abs: { label: 'Absorption cross section', unit: 'own', noise: 0 }, ext: { label: 'Extinction cross section', unit: 'own', noise: 0 },
};
const NAMES: [RegExp, Kind][] = [[/^(r|reflect\w*|reflectance|reflectivity|reflected)$/, 'R'], [/^(t|transm\w*)$/, 'T'], [/^(a|absorptance|absorption|absorbed)$/, 'A'], [/^(rp|r_p|rtm|r_tm)$/, 'Rp'], [/^(rs|r_s|rte|r_te)$/, 'Rs'], [/^(tp|t_p|ttm|t_tm)$/, 'Tp'], [/^(ts|t_s|tte|t_te)$/, 'Ts'], [/^(psi|ψ)$/, 'psi'], [/^(delta|del|δ)$/, 'delta'], [/^(sca\w*|csca|qsca)$/, 'sca'], [/^(abs|cabs|cabs_)$/, 'abs'], [/^(ext\w*|cext)$/, 'ext']];

export type Column = { kind: Kind; values: (number | null)[]; percent: boolean };
export type Readings = { axis: 'wavelength' | 'theta'; x: number[]; columns: Column[]; notes: string[] };
export const MAX_READINGS = 400;
const cells = (line: string) => (/[;\t]/.test(line) ? line.split(/[;\t]/) : line.includes(',') ? line.split(',') : line.trim().split(/\s+/)).map(v => v.trim().replace(/^"|"$/g, ''));
/** A comma stands for the decimal point only where another sign separates the columns. */
const number = (v: string, comma: boolean) => { const t = (comma ? v.replace(',', '.') : v).replace('−', '-').replace(/%$/, ''); return t === '' ? NaN : Number(t); };
/** Reads a table with one row per wavelength or angle. The first line may name the columns. Throws a sentence for people. */
export function readTable(text: string, s: Structure): Readings {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^[#%!]/.test(l)); if (!lines.length) throw new Error('Paste a table with one row for each wavelength or angle.');
  const comma = lines.some(l => /[;\t]/.test(l) && /\d,\d/.test(l)), rows = lines.map(cells), wordy = (r: string[]) => !Number.isFinite(number(r[0], comma)), head = wordy(rows[0]) ? rows.shift()! : null, notes: string[] = [];
  const values = rows.map(r => r.map(v => number(v, comma))).filter(r => Number.isFinite(r[0])); if (rows.length > values.length) notes.push(`${rows.length - values.length} line${rows.length - values.length > 1 ? 's' : ''} without a number at the start left out.`);
  if (values.length < 2) throw new Error('At least two rows with numbers are needed.'); if (values.length > MAX_READINGS) throw new Error(`At most ${MAX_READINGS} rows fit. Leave out every second one, or more.`);
  const width = Math.max(...values.map(r => r.length)), first = head?.[0].toLowerCase() ?? '', axis = /angle|theta|θ|deg|°/.test(first) ? 'theta' as const : 'wavelength' as const, clean = (v: string) => v.toLowerCase().replace(/[([].*$/, '').trim().replace(/[\s-]+/g, '_');
  let x = values.map(r => r[0]); if (axis === 'wavelength') { if (/ev\b/.test(first)) { x = x.map(v => 1239.841984 / v); notes.push('Energies in eV became wavelengths.'); } else if (/[µμu]m\b|micro/.test(first) || !/nm/.test(first) && Math.max(...x) < 50) { x = x.map(v => 1000 * v); notes.push('Wavelengths read as µm.'); } }
  const usual: Kind[] = isAlone(s.kind) ? ['ext', 'sca', 'abs'] : ['R', 'T'], columns: Column[] = [];
  for (let c = 1; c < width; c++) { const name = head?.[c] ? clean(head[c]) : '', kind = head ? NAMES.find(([re]) => re.test(name))?.[1] : usual[c - 1]; if (!kind) { notes.push(`Column ${c + 1}${head?.[c] ? ` (${head[c]})` : ''} left out: its meaning is not known.`); continue; } if (columns.some(q => q.kind === kind)) { notes.push(`Column ${c + 1} left out: there is already one for ${KINDS[kind].label}.`); continue; }
    if (isAlone(s.kind) !== ['sca', 'abs', 'ext'].includes(kind)) { notes.push(`Column ${c + 1} left out: ${KINDS[kind].label} is not calculated for this structure.`); continue; }
    let v = values.map(r => Number.isFinite(r[c]) ? r[c] : null); const share = /^[RTA]/.test(kind), percent = share && (/%|percent/.test(head?.[c] ?? '') || Math.max(...v.map(q => q ?? 0)) > 1.5); if (percent) v = v.map(q => q === null ? null : q / 100); columns.push({ kind, values: v, percent }); }
  if (columns.some(c => c.percent)) notes.push('Values in percent became shares.'); if (!columns.length) throw new Error(`No column is known. Name them in the first line, for example: ${isAlone(s.kind) ? 'wavelength, extinction' : 'wavelength, R, T'} or ${isAlone(s.kind) ? 'wavelength, scattering' : 'wavelength, psi, delta'}.`);
  if (axis === 'theta' && x.some(v => Math.abs(v) >= 90)) throw new Error('Angles must be below 90°.'); if (axis === 'wavelength' && x.some(v => !(v > 0))) throw new Error('Wavelengths must be above zero.');
  return { axis, x, columns, notes };
}

export type Unknown = { id: string; label: string; unit: string; get: number; set: (s: Structure, v: number) => Structure; limits: [number, number] };
/** Everything a fit may change: sizes, the angle, and the index of materials with one fixed value. */
export function unknowns(s: Structure, axis: Readings['axis']): Unknown[] {
  const used = new Set([s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])]), out: Unknown[] = parameters(s).filter(p => p.id !== 'wavelength' && p.id !== axis && p.id !== 'phi' && !(p.id === 'period' && isFlat(s))).map(p => ({ ...p }));
  if (axis === 'wavelength') { const at = out.findIndex(p => p.id === 'theta'); if (at >= 0) out.push(...out.splice(at, 1)); } else out.push({ id: 'tilt', label: 'Error of the angle', unit: '°', get: 0, limits: [-5, 5], set: (t, v) => ({ ...t, theta: t.theta + v }) });
  for (const m of s.materials) if (used.has(m.id) && m.model.kind === 'constant' && !(m.model.n === 1 && !m.model.k)) for (const part of ['n', 'k'] as const) out.push({ id: `${part}:${m.id}`, label: `${part === 'n' ? 'Index n' : 'Absorption k'} of ${m.name.replace(/, n = .*$/, '')}`, unit: '', get: m.model[part], limits: part === 'n' ? [0.05, 10] : [0, 20], set: (t, v) => ({ ...t, materials: t.materials.map(q => q.id === m.id && q.model.kind === 'constant' ? { ...q, model: { ...q.model, [part]: v } } : q) }) });
  return out;
}
/** A range to search when the person gives none: a quarter to both sides, or a fixed width for angles and small indices. */
export const around = (u: Unknown): [number, number] => { const w = u.id === 'tilt' ? 1 : u.unit === '°' ? 5 : u.id.startsWith('n:') ? 0.15 * u.get : u.id.startsWith('k:') ? Math.max(0.05, 0.5 * u.get) : Math.max(5, 0.25 * u.get); const r = (v: number) => Number(v.toPrecision(4)); return [r(Math.max(u.limits[0], u.get - w)), r(Math.min(u.limits[1], u.get + w))]; };

/** One calculation that the fit needs. */
export type Task = { structure: Structure; key: string };
export type Solver = (s: Structure, signal?: AbortSignal) => Promise<Outcome>;
const two = (kind: Kind) => !['R', 'T', 'A', 'sca', 'abs', 'ext'].includes(kind);
/** What the instrument would read at one point, for every column. */
async function read(s: Structure, columns: Column[], turn: boolean, solve: Solver, signal?: AbortSignal): Promise<(number | null)[]> {
  const both = columns.some(c => two(c.kind)), own = columns.some(c => !two(c.kind)), [o, p, q] = await Promise.all([own ? solve(s, signal) : null, both ? solve(polarized(s, 'p'), signal) : null, both ? solve(polarized(s, 's'), signal) : null]);
  const zero = (v: Outcome | null) => v?.orders.find(r => r.m === 0 && r.n === 0), jones = p && q ? jonesOfOrder(zero(p), zero(q), 'reflected') : null, angles = jones ? anglesOf(pairOf(jones)) : null;
  return columns.map(c => c.kind === 'Rp' ? p!.reflected : c.kind === 'Rs' ? q!.reflected : c.kind === 'Tp' ? p!.transmitted : c.kind === 'Ts' ? q!.transmitted : c.kind === 'psi' ? angles?.psi ?? null : c.kind === 'delta' ? angles?.delta == null ? null : turn ? (360 - angles.delta) % 360 : angles.delta : c.kind === 'A' ? 1 - (o!.reflected ?? NaN) - (o!.transmitted ?? NaN) : pick(o!, c.kind));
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
  const { structure, readings, free } = q, n = free.length, cols = readings.columns, w = cols.map((c, i) => q.noise[i] > 0 ? q.noise[i] : 0.01 * Math.max(...c.values.map(v => Math.abs(v ?? 0)), 1e-12)); let solves = 0;
  if (!n) throw new Error('Choose at least one value to fit.'); if (n > MAX_FREE) throw new Error(`At most ${MAX_FREE} values can be fitted together.`); const bad = free.find(f => !(f.to > f.from)); if (bad) throw new Error(`The range of ${bad.unknown.label} is empty.`);
  const total = cols.reduce((t, c) => t + c.values.filter(v => v !== null).length, 0); if (total <= n) throw new Error('There must be more readings than values to fit.');
  const count: Solver = (s, g) => { solves++; return solve(s, g); }, stop = () => { if (signal?.aborted) throw new DOMException('Stopped', 'AbortError'); };
  const put = (u: number[], x: number) => free.reduce((s, f, i) => f.unknown.set(s, f.from + u[i] * (f.to - f.from)), { ...structure, [readings.axis]: x } as Structure);
  type Point = { u: number[]; model: (number | null)[][]; r: number[]; chi: number };
  const all = readings.x.map((_, i) => i), sparse = all.length <= 24 ? all : Array.from({ length: 24 }, (_, i) => Math.round(i * (all.length - 1) / 23));
  /** Misses at the given rows, each in units of its noise. A point without a result counts as far off. */
  const at = async (u: number[], rows = all): Promise<Point> => { stop(); const list = await Promise.all(rows.map(i => read(put(u, readings.x[i]), cols, !!q.turn, count, signal))); stop();
    const r: number[] = []; rows.forEach((i, a) => cols.forEach((c, j) => { const have = c.values[i] ?? null, got = list[a][j]; if (have === null) return; r.push(got === null || !Number.isFinite(got) ? 1e3 : (c.kind === 'delta' ? turned(got - have) : got - have) / w[j]); })); return { u, model: cols.map((_, j) => list.map(v => v[j])), r, chi: r.reduce((t, v) => t + v * v, 0) }; };
  const clamp = (v: number) => Math.min(1, Math.max(0, v)), here = free.map(f => clamp((f.unknown.get - f.from) / (f.to - f.from)));
  const starts = [here, ...Array.from({ length: [24, 40, 60, 80, 100, 120][n - 1] }, (_, i) => PRIMES.slice(0, n).map(b => halton(i + 1, b)))], tried: Point[] = [];
  // A few places at a time keep all workers busy and can still be stopped.
  for (let i = 0; i < starts.length; i += 4) { tried.push(...await Promise.all(starts.slice(i, i + 4).map(u => at(u, sparse).catch(e => { stop(); return { u, model: [], r: [], chi: Infinity } as Point; })))); report({ stage: 'search', done: Math.min(i + 4, starts.length), of: starts.length, misfit: null }); }
  if (tried.every(p => p.chi === Infinity)) throw new Error('No place in the ranges can be calculated. Check the structure and the ranges.');
  const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))), chosen: Point[] = []; for (const p of tried.filter(p => p.chi < Infinity).sort((a, b) => a.chi - b.chi)) if (chosen.length < 4 && chosen.every(c => far(c.u, p.u) > 0.08)) chosen.push(p);
  const H = 2e-3, sum = (a: number[], b: number[]) => a.reduce((t, v, i) => t + v * b[i], 0);
  const slope = async (p: Point, h: number, rows: number[], both: boolean) => Promise.all(p.u.map(async (v, j) => { const move = (d: number) => { const u = [...p.u]; u[j] = v + d; return at(u, rows); }; const side = v + h > 1 ? -h : h; if (!both || v - h < 0 || v + h > 1) { const a = await move(side); return a.r.map((x, i) => (x - p.r[i]) / side); } const [a, b] = await Promise.all([move(h), move(-h)]); return a.r.map((x, i) => (x - b.r[i]) / (2 * h)); }));
  const climb = async (start: number[], rows: number[], steps: number): Promise<{ p: Point; settled: boolean }> => { let p = await at(start, rows), damp = 1e-3;
    for (let k = 0; k < steps; k++) { const J = await slope(p, H, rows, false), g = J.map(a => sum(a, p.r)), M = J.map(a => J.map(b => sum(a, b))); let moved = false;
      for (let t = 0; t < 9 && !moved; t++) { // A value at its limit that wants to go further is left out.
        const open = p.u.map((v, i) => !(v <= 0 && g[i] > 0 || v >= 1 && g[i] < 0)), inv = invert(M.map((row, i) => row.map((v, j) => !open[i] || !open[j] ? +(i === j) : i === j ? v * (1 + damp) + 1e-12 : v))); if (!inv) { damp *= 10; continue; }
        const next = p.u.map((v, i) => open[i] ? clamp(v - sum(inv[i], g.map((x, j) => open[j] ? x : 0))) : v), c = await at(next, rows); if (c.chi <= p.chi) { const small = far(next, p.u) < 1e-6 || p.chi - c.chi < 1e-6 * (p.chi + 1e-9); p = c; damp = Math.max(1e-9, damp / 10); moved = true; if (small) return { p, settled: true }; } else damp *= 6; }
      if (!moved) return { p, settled: true }; } return { p, settled: false }; };
  const found: { p: Point; settled: boolean }[] = []; for (const [i, c] of chosen.entries()) { report({ stage: 'refine', done: i, of: chosen.length + 1, misfit: found.length ? Math.sqrt(Math.min(...found.map(f => f.p.chi)) / total) : null }); const f = await climb(c.u, sparse, 14), full = sparse === all ? f : await climb(f.p.u, all, 8); if (found.every(o => far(o.p.u, full.p.u) > 0.01)) found.push(full); }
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
