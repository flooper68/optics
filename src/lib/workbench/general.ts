/**
 * The general solver: finds a result for any structure without being told a method.
 *
 * It climbs two ladders at a time. On each rung of a ladder one method calculates the structure with every setting finer than before.
 * A ladder has settled when its last three rungs agree. The result counts as confirmed when two ladders of different kinds settle on the same values.
 */
import { blocker, getMethod, methodsFor, most, settingsFor, type Method } from './methods';
import { absorbs, deviation, isAlone, isFlat, isSolid, pick, quantities, type MaterialModel, type Outcome, type Settings, type Structure } from './model';

/** Methods of one group share their main error, so they cannot confirm each other. */
const GROUP: Record<string, string> = { li: 'Fourier', normal: 'Fourier', adaptive: 'Fourier', differential: 'Fourier', exponential: 'Fourier', chandezon: 'coordinates', aperiodic: 'Fourier', eme: 'layer modes', fem: 'elements', fdfd: 'differences', fdtd: 'differences', multipole: 'series', boundary: 'surfaces', volume: 'dipoles' };
export const groupOf = (id: string) => GROUP[id] ?? id;

/** Rough index at the wavelength, only to tell metals from the rest. */
function metal(m: MaterialModel, nm: number): boolean {
  if (m.kind === 'constant') return m.k > m.n; if (m.kind === 'sellmeier') return false;
  if (m.kind === 'tabulated-nk') { const near = m.samples.reduce((a, b) => Math.abs(b[0] - nm) < Math.abs(a[0] - nm) ? b : a); return near[2] > near[1]; }
  return m.terms.some(t => !t.off && t.omega0 === 0 && t.strength > 0);
}
export type Traits = { flat: boolean; metal: boolean; round: boolean; sloped: boolean; solid: boolean; alone: boolean };
export function traits(s: Structure): Traits {
  const shapes = s.layers.flatMap(l => l.shapes), inside = new Set(s.layers.flatMap(l => l.shapes.length ? [l.material, ...l.shapes.map(q => q.material)] : [])), solid = isSolid(s.kind);
  return { flat: isFlat(s), solid, alone: isAlone(s.kind), metal: s.materials.some(m => inside.has(m.id) && metal(m.model, s.wavelength)), round: solid && shapes.some(q => q.plan !== 'rectangle' || !!q.turn), sloped: shapes.some(q => q.profile !== 'trapezoid' || q.width !== q.topWidth || q.skew !== 0 || solid && q.depth !== q.topDepth) };
}
/** The methods worth trying, best first. */
export function candidates(s: Structure): string[] {
  const t = traits(s), order = t.flat ? ['li', 'fem', 'eme']
    : t.alone ? ['multipole', ...(t.solid ? ['boundary', 'aperiodic', 'fem', 'volume', 'fdfd'] : ['boundary', 'fem', 'aperiodic', 'fdfd', 'volume'])]
    : t.solid ? (t.sloped ? ['chandezon', 'differential', 'fem', 'normal', 'fdfd'] : t.round ? ['normal', 'fem', 'eme', 'differential', 'fdfd'] : t.metal ? ['adaptive', 'fem', 'eme', 'li', 'fdfd'] : ['li', 'eme', 'fem', 'normal', 'fdfd'])
    : t.sloped ? ['chandezon', 'fem', 'differential', 'li', 'fdfd'] : t.metal && s.polarization === 'TM' ? ['adaptive', 'fem', 'li', 'eme', 'fdfd'] : ['li', 'fem', 'eme', 'adaptive', 'fdfd'];
  const open = new Set(methodsFor(s.kind).filter(m => !blocker(m, s)).map(m => m.id)); return order.filter(id => open.has(id));
}
/** Settings of every rung. All of them get finer together, so that none can hide behind another. */
export function ladder(m: Method, s: Structure): Settings[] {
  const base = settingsFor(m, s.kind), t = traits(s), uses = (k: keyof Settings) => m.uses.includes(k), solid = isSolid(s.kind); if (!m.uses.length || t.flat && m.id !== 'fem') return [base];
  const main = m.uses[0], top = most(m, s.kind, main), steps = m.steps.length ? m.steps.filter(v => v <= top) : [base[main]], extra = !solid && main === 'harmonics' ? [50, 70, 100].filter(v => v <= top && v > steps.at(-1)!) : !solid && m.id === 'fem' ? [54] : [];
  return [...steps, ...extra].map((v, i) => { const q = { ...base, [main]: v }; if (uses('slices') && t.sloped) q.slices = Math.min(solid ? 48 : 240, Math.round((solid ? 6 : 12) * 1.55 ** i)); if (uses('padding')) q.padding = Number((base.padding * (1 + 0.15 * i)).toFixed(3)); if (uses('pml')) q.pml = Number((base.pml * (1 + 0.12 * i)).toFixed(3)); return q; });
}

export type Rung = { settings: Settings; outcome: Outcome; ms: number; /** Largest difference among the last three rungs; null before the third. */ spread: number | null };
export type Ladder = { method: string; rungs: Rung[]; state: 'climbing' | 'settled' | 'top' | 'time' | 'spare' | 'failed'; reason?: string };
export type Line = { id: string; label: string; value: number; /** Null while too little is known. */ error: number | null };
export type Answer = { ladders: Ladder[]; best: string; second: string | null; /** Largest difference between the two ladders. */ apart: number | null; state: 'exact' | 'confirmed' | 'alone' | 'open'; outcome: Outcome; lines: Line[]; /** The substrate absorbs, so only reflection has a value that all methods share. */ lossy: boolean; ms: number };
/** Warnings of the core that make a result worthless as a rung. */
const BROKEN = /^(Energy|R \+ T exceeds|The solver stopped|The amplitudes had not settled)/;
/** The core kept its grid at the largest size it allows, whatever the settings ask for. */
const LIMITED = /coarsened|enlarged|raised to|was limited/;
const broken = (o: Outcome) => o.notes.some(n => BROKEN.test(n)), limited = (o: Outcome) => o.notes.some(n => LIMITED.test(n));
/**
 * How far two results are apart. For a repeating structure it is the largest difference in any share of the light.
 * For an object on its own every cross section is measured against the whole extinction: a tiny absorption has its own error in the answer.
 */
export function distance(a: Outcome, b: Outcome, s: Structure): number | null {
  if (!isAlone(s.kind)) return deviation(a, b, s.kind); const u = a.scattering, v = b.scattering, all = v && Math.abs(v.extinction); if (!u || !v || !all) return null;
  return Math.max(...(['scattering', 'absorption', 'extinction'] as const).map(k => Math.abs(u[k] - v[k]) / all));
}
/** Largest difference among the last three rungs. Two can agree by chance while a method still swings. */
export function spread(list: Outcome[], s: Structure): number | null {
  if (list.length < 3) return null; const l = list.slice(-3); if (l.some(broken)) return Infinity; const d = [[0, 1], [1, 2], [0, 2]].map(([a, b]) => distance(l[a], l[b], s)); return d.some(v => v === null) ? null : Math.max(...d as number[]);
}
/** One calculation is all there is: the method has no setting that matters for this structure. */
const single = (m: Method, s: Structure) => !m.uses.length || isFlat(s) && m.id !== 'fem';
/** Nothing is cut off. Several spheres or cylinders couple through a series that has to end somewhere, so they do not count. */
const exact = (m: Method, s: Structure) => single(m, s) && (m.id !== 'multipole' || new Set(s.layers.flatMap((l, i) => l.shapes.map(q => `${i} ${q.x} ${q.y ?? 0} ${((q.bottom ?? 0) + (q.height ?? l.thickness) / 2).toFixed(3)}`))).size < 2);
const last = (l: Ladder) => l.rungs.at(-1)!;
const loose = (l: Ladder) => l.state === 'settled' && last(l).spread === null ? 0 : last(l)?.spread ?? Infinity;

/**
 * The error is this many times the largest difference seen, among the last rungs and between the two methods.
 * With it, 103 of 104 values from 32 structures with a known answer lay within the error; the last one was 3 % outside.
 */
export const SAFETY = 2;
/** What the ladders say together. Null before the first result. */
export function conclude(ladders: Ladder[], s: Structure, goal: number, ms: number): Answer | null {
  const have = ladders.filter(l => l.rungs.length && l.state !== 'failed' && !broken(last(l).outcome)).sort((a, b) => +(b.state === 'settled') - +(a.state === 'settled') || loose(a) - loose(b)); if (!have.length) return null;
  let pair: [Ladder, Ladder] | null = null, apart: number | null = null;
  // The two that agree best among those that settled. One that is still moving can only add doubt.
  const settled = have.filter(l => l.state === 'settled'), pool = settled.length > 1 ? settled : have, lone = settled.length === 1 ? settled[0] : null;
  for (const a of pool) for (const b of pool) { if (a === b || lone && a !== lone || groupOf(a.method) === groupOf(b.method) || !lone && loose(a) > loose(b)) continue; const d = distance(last(a).outcome, last(b).outcome, s); if (d !== null && (apart === null || d < apart)) { pair = [a, b]; apart = d; } }
  const best = pair?.[0] ?? have[0], second = pair?.[1] ?? null, o = last(best).outcome, near = best.rungs.slice(-3).map(r => r.outcome), given = best.state === 'settled' && exact(getMethod(best.method, s.kind)!, s) && (!second || (apart ?? 0) <= Math.max(goal, loose(second)));
  const lossy = have.some(l => absorbs(last(l).outcome)), lines = quantities(s.kind, [o]).flatMap(q => { if (lossy && !/^(R$|r:)/.test(q.id)) return []; // Light inside an absorbing substrate depends on the depth where a method takes it.
    const value = pick(o, q.id); if (value === null) return []; const other = second ? pick(last(second).outcome, q.id) : null, moves = near.map(v => pick(v, q.id)).filter((v): v is number => v !== null); const error = given ? 0 : best.rungs.length < 3 && (best.state !== 'settled' || !second) ? null : SAFETY * Math.max(other === null ? 0 : Math.abs(value - other), ...moves.map(v => Math.abs(v - value))); return [{ id: q.id, label: q.label, value, error }]; });
  const sure = best.state === 'settled' && second?.state === 'settled' && apart !== null && SAFETY * apart <= goal;
  return { ladders, best: best.method, second: second?.method ?? null, apart, outcome: o, lines, lossy, ms, state: given ? 'exact' : sure ? 'confirmed' : best.state === 'settled' && (!second || second.state !== 'settled') ? 'alone' : 'open' };
}

export type Solve = (method: string, settings: Settings, signal: AbortSignal) => Promise<{ outcome: Outcome; ms: number }>;
/** Climbs until two ladders agree within `goal`, or until the time in ms is used up. `report` is told after every rung. */
export async function solveGenerally(s: Structure, goal: number, time: number, solve: Solve, report: (a: Answer | null, ladders: Ladder[]) => void, signal?: AbortSignal, now: () => number = () => performance.now()): Promise<Answer | null> {
  const start = now(), waiting = candidates(s), ladders: Ladder[] = [], stop = new AbortController(), end = () => stop.abort(); signal?.addEventListener('abort', end, { once: true }); if (signal?.aborted) end();
  const spent = () => now() - start, tell = () => { const a = conclude(ladders, s, goal, spent()); report(a, ladders.map(l => ({ ...l, rungs: [...l.rungs] }))); return a; }, done = () => { const a = conclude(ladders, s, goal, spent()); return a?.state === 'confirmed' || a?.state === 'exact' && !!a.second; };
  let late = false; const timer = setTimeout(() => { late = true; end(); }, time), halted = (): Ladder['state'] => late || signal?.aborted ? 'time' : 'spare';
  const climb = async (id: string) => {
    const m = getMethod(id, s.kind)!, steps = ladder(m, s), l: Ladder = { method: id, rungs: [], state: 'climbing' }; ladders.push(l);
    for (const [i, settings] of steps.entries()) {
      // The next rung takes longer than the last one by at least as much as the last one did.
      const [a, b] = l.rungs.slice(-2).map(r => r.ms), guess = b === undefined ? a ?? 0 : b * Math.max(1.5, Math.min(8, b / Math.max(a, 1))); if (i && spent() + guess > time) { l.state = 'time'; break; }
      try { const r = await solve(id, settings, stop.signal), before = l.rungs.at(-1)?.outcome, same = !!before?.unknowns && !!r.outcome.unknowns && r.outcome.unknowns <= before.unknowns;
        // Rounding and size limits can turn finer settings into the same calculation. Its result agrees with itself and proves nothing.
        // At the size limit the count can still creep up, because the margins grow while the cells do not get smaller. So only the first limited rung counts.
        if (before && limited(r.outcome) && (same || limited(before))) { l.state = 'top'; l.reason = 'a finer grid would be too large'; break; } if (same) continue;
        l.rungs.push({ settings, outcome: r.outcome, ms: r.ms, spread: null }); last(l).spread = spread(l.rungs.map(v => v.outcome), s); }
      catch (e) { if (stop.signal.aborted) { l.state = halted(); break; } l.state = l.rungs.length ? 'top' : 'failed'; l.reason = (e as Error).message; break; }
      if (single(m, s) ? !broken(last(l).outcome) : SAFETY * (last(l).spread ?? Infinity) <= goal) { l.state = 'settled'; break; }
      tell(); if (stop.signal.aborted) { l.state = halted(); break; }
    }
    if (l.state === 'climbing') { l.state = 'top'; l.reason = 'these are its finest settings'; } tell(); if (done()) end(); // No need to finish a third method.
  };
  /** The best method left, of a group that is not on a ladder that works. */
  const next = () => { const busy = new Set(ladders.filter(l => l.state === 'climbing' || l.state === 'settled').map(l => groupOf(l.method))), i = waiting.findIndex(id => !busy.has(groupOf(id))); return i < 0 ? undefined : waiting.splice(i, 1)[0]; };
  const worker = async () => { for (let id = next(); id && !done() && !stop.signal.aborted; id = next()) await climb(id); };
  await Promise.all([worker(), worker()]); clearTimeout(timer); signal?.removeEventListener('abort', end); if (signal?.aborted) return null; return tell();
}
