/** Keeps numbers, fields and sweeps up to date with the structure. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { blocker, getMethod } from '../../lib/workbench/methods';
import { active, problems, type Doc, type Run, type Structure } from '../../lib/workbench/model';
import { WORKERS, ask, isAbort, peek, refractiveIndex, solve, type SolveInput, type Solved } from '../../lib/workbench/engine';
import { coarseFirst, parameters, sweepPoints, sweepProblem, type Param, type SweepRange } from '../../lib/workbench/sweep';
import { fieldInput, runInput, type FieldOptions, type Picture } from '../../lib/workbench/view';

export type RunState = { status: 'waiting' | 'running' | 'done' | 'error' | 'blocked'; solved?: Solved; error?: string; /** The numbers belong to an earlier structure. */ stale?: boolean };
export type Results = Record<string, RunState>;

/** Numbers for every chosen method. Slow methods, and all of them while `auto` is off, wait for `calculate`. */
export function useResults(doc: Doc, auto: boolean) {
  const [results, setResults] = useState<Results>({}); const jobs = useRef(new Map<string, { input: string; waiting: boolean; failed?: boolean; control?: AbortController }>());
  const start = useCallback((method: string, delay: number) => {
    const job = jobs.current.get(method); if (!job) return; job.control?.abort(); const control = job.control = new AbortController(); job.waiting = false; job.failed = false; const mine = () => jobs.current.get(method)?.control === control;
    const run = () => { if (control.signal.aborted) return; solve(JSON.parse(job.input) as SolveInput, control.signal).then(solved => { if (mine()) setResults(r => ({ ...r, [method]: { status: 'done', solved } })); }, e => { if (mine() && !isAbort(e)) job.failed = true; if (mine() && !isAbort(e)) setResults(r => ({ ...r, [method]: { status: 'error', error: (e as Error).message } })); }); };
    if (delay) setTimeout(run, delay); else run();
  }, []);
  const { structure, runs } = doc;
  useEffect(() => {
    const bad = problems(structure)[0], wanted = new Set(runs.map(r => r.method)), patch: Results = {};
    for (const [m, job] of jobs.current) if (!wanted.has(m)) { job.control?.abort(); jobs.current.delete(m); }
    for (const r of runs) {
      const m = getMethod(r.method); if (!m) continue; const why = bad ?? blocker(m, structure), old = jobs.current.get(m.id);
      if (why) { old?.control?.abort(); jobs.current.delete(m.id); patch[m.id] = { status: 'blocked', error: why }; continue; }
      const request = runInput(structure, r), input = JSON.stringify(request), go = auto && !m.slow; if (old?.input === input && !(old.waiting && go)) continue;
      old?.control?.abort(); jobs.current.set(m.id, { input, waiting: true }); const hit = peek(request);
      if (hit) { jobs.current.get(m.id)!.waiting = false; patch[m.id] = { status: 'done', solved: hit }; } else if (go) { patch[m.id] = { status: 'running', stale: true }; start(m.id, 160); } else patch[m.id] = { status: 'waiting', stale: true };
    }
    // The last numbers stay visible, dimmed, until new ones arrive.
    setResults(old => { const next: Results = {}; for (const m of wanted) { const p = patch[m]; if (p) next[m] = p.stale && old[m]?.solved ? { ...p, solved: old[m].solved } : p; else if (old[m]) next[m] = old[m]; } return next; });
  }, [structure, runs, auto, start]);
  useEffect(() => { const all = jobs.current; return () => { for (const j of all.values()) j.control?.abort(); all.clear(); }; }, []);
  /** Starts one method that waits or has failed, or all of them. */
  const calculate = useCallback((method?: string) => { for (const [m, job] of jobs.current) if ((job.waiting || job.failed) && (!method || m === method)) { setResults(r => ({ ...r, [m]: { ...r[m], status: 'running', stale: true } })); start(m, 0); } }, [start]);
  return [results, calculate] as const;
}

export type FieldState = { picture?: Picture; /** The picture belongs to an earlier structure. */ stale?: boolean; busy?: boolean; waiting?: boolean; error?: string };
const toPicture = (s: Solved): Picture | undefined => s.field && s.outcome.field ? { info: s.outcome.field, data: s.field } : undefined;
/** Fields of the methods on screen. The last picture stays, dimmed, until the next is ready. */
export function useFields(s: Structure, runs: Run[], options: FieldOptions, auto: boolean, request: number): Record<string, FieldState> {
  const [fields, setFields] = useState<Record<string, FieldState>>({}), asked = useRef(request); const bad = problems(s)[0];
  const list = JSON.stringify(runs.map(r => { const m = getMethod(r.method)!, why = bad ?? blocker(m, s); return { method: r.method, slow: !!m.slow, why, input: why ? null : fieldInput(s, r, options) }; }));
  useEffect(() => {
    const jobs = JSON.parse(list) as { method: string; slow: boolean; why: string | null; input: SolveInput | null }[], c = new AbortController(), forced = asked.current !== request; asked.current = request; const start: typeof jobs = [];
    const first = new Map(jobs.map(j => { if (!j.input) return [j.method, { error: j.why! } as FieldState]; const hit = peek(j.input); if (hit) return [j.method, { picture: toPicture(hit) } as FieldState]; const go = forced || (auto && !j.slow); if (go) start.push(j); return [j.method, { stale: true, busy: go, waiting: !go } as FieldState]; }));
    setFields(old => Object.fromEntries([...first].map(([m, f]) => [m, f.stale ? { ...f, picture: old[m]?.picture } : f])));
    const t = setTimeout(() => { for (const j of start) solve(j.input!, c.signal).then(v => setFields(f => ({ ...f, [j.method]: { picture: toPicture(v) } })), e => { if (!isAbort(e)) setFields(f => ({ ...f, [j.method]: { error: (e as Error).message } })); }); }, start.length ? 90 : 0);
    return () => { clearTimeout(t); c.abort(); };
  }, [list, auto, request]);
  return fields;
}

export type Track = { key: string; xs: number[]; points: (Solved | null)[]; left: number; stale?: boolean; error?: string };
export type SweepState = { param: Param; params: Param[]; xs: number[]; problem: string | null; tracks: Record<string, Track>; busy: boolean; /** Methods that are not calculated without asking, with the expected seconds. */ held: Record<string, number | null>; run: (method?: string) => void; stop: () => void };
/** Longest sweep, in seconds, that a method starts on its own. */
const PATIENCE = 12;
export function useSweep(doc: Doc, range: SweepRange, hidden: Record<string, boolean>, results: Results, auto: boolean): SweepState {
  const s = doc.structure, params = useMemo(() => parameters(s), [s]), param = params.find(p => p.id === range.param) ?? params[0], xs = useMemo(() => sweepPoints(range), [range]), problem = sweepProblem(range, param);
  const [tracks, setTracks] = useState<Record<string, Track>>({}), jobs = useRef(new Map<string, { key: string; control?: AbortController }>()), latest = useRef<Record<string, Track>>({}), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), cost = useRef<Record<string, number>>({});
  for (const r of doc.runs) { const v = results[r.method]; if (v?.solved && !v.stale) cost.current[r.method] = v.solved.ms; }
  const flush = useCallback((now = false) => { if (now) { clearTimeout(timer.current); timer.current = undefined; setTracks({ ...latest.current }); } else timer.current ??= setTimeout(() => { timer.current = undefined; setTracks({ ...latest.current }); }, 90); }, []);
  const start = useCallback((run: Run, structure: Structure, p: Param, points: number[], key: string, delay: number) => {
    const m = run.method; jobs.current.get(m)?.control?.abort(); const control = new AbortController(); jobs.current.set(m, { key, control });
    const go = () => {
      if (control.signal.aborted) return; const old = latest.current[m]; const track: Track = old?.key === key ? { ...old, points: [...old.points], stale: false } : { key, xs: points, points: points.map(() => null), left: 0 }; const todo: { i: number; input: SolveInput }[] = [];
      for (const i of coarseFirst(points.length)) { if (track.points[i]) continue; const at = p.set(structure, points[i]); const why = problems(at)[0] ?? blocker(getMethod(m)!, at); if (why) { track.error = why; continue; } const input = runInput(at, run), hit = peek(input); if (hit) track.points[i] = hit; else todo.push({ i, input }); }
      track.left = todo.length; latest.current = { ...latest.current, [m]: track }; flush(true);
      for (const { i, input } of todo) solve(input, control.signal, true).then(v => { track.points[i] = v; }, e => { if (!isAbort(e)) track.error = (e as Error).message; }).then(() => { if (jobs.current.get(m)?.control !== control || control.signal.aborted) return; track.left--; latest.current = { ...latest.current, [m]: { ...track } }; flush(); });
    };
    if (delay) setTimeout(go, delay); else go();
  }, [flush]);
  // The key leaves out the swept value itself, so moving the playhead keeps the curves. Both ends are part of it: at a width of zero, for example, the slope of the walls does not show.
  const base = useMemo(() => problem ? null : param.set(s, range.from), [problem, param, s, range.from]), last = useMemo(() => problem ? null : param.set(s, range.to), [problem, param, s, range.to]); const keys: Record<string, string> = {}, held: Record<string, number | null> = {};
  if (base && last) for (const r of doc.runs) {
    const m = getMethod(r.method)!; keys[r.method] = JSON.stringify([runInput(base, r), runInput(last, r), range]); if (hidden[r.method] || results[r.method]?.status === 'blocked') continue; const t = tracks[r.method]; if (t?.key === keys[r.method] && !t.stale) continue;
    const ms = cost.current[r.method], seconds = ms === undefined ? null : ms * xs.length / 1000 / Math.max(1, WORKERS - 1); if (!auto || m.slow || seconds === null || seconds > PATIENCE) held[r.method] = seconds;
  }
  const signature = JSON.stringify([keys, held, hidden]);
  useEffect(() => {
    for (const m of [...jobs.current.keys()]) if (!keys[m]) { jobs.current.get(m)!.control?.abort(); jobs.current.delete(m); }
    let changed = false; const next: Record<string, Track> = {};
    for (const r of doc.runs) { const m = r.method, key = keys[m], t = latest.current[m]; if (t) { next[m] = t.key === key ? t : { ...t, stale: true, left: 0 }; if (next[m] !== t && !t.stale) changed = true; }
      if (!key || jobs.current.get(m)?.key === key || hidden[m] || results[m]?.status === 'blocked') continue; jobs.current.get(m)?.control?.abort(); jobs.current.delete(m); if (!(m in held)) start(r, s, param, xs, key, 450); }
    if (changed || Object.keys(next).length !== Object.keys(latest.current).length) { latest.current = next; flush(true); }
  }, [signature, start, flush]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const all = jobs.current; return () => { for (const j of all.values()) j.control?.abort(); all.clear(); clearTimeout(timer.current); timer.current = undefined; }; }, []);
  const run = (method?: string) => { if (base) for (const r of doc.runs) if (method ? r.method === method : !hidden[r.method] && !getMethod(r.method)!.slow && results[r.method]?.status !== 'blocked' && (held[r.method] ?? 0) < 60) { const t = latest.current[r.method]; if (t?.key === keys[r.method] && (t.left > 0 || t.points.every(Boolean))) continue; start(r, s, param, xs, keys[r.method], 0); } };
  const stop = () => { const next = { ...latest.current }; for (const [m, j] of jobs.current) if (next[m]?.left) { j.control?.abort(); next[m] = { ...next[m], left: 0 }; } latest.current = next; flush(true); };
  return { param, params, xs, problem, tracks, busy: Object.values(tracks).some(t => t.left > 0), held, run, stop };
}

/** n and k of each material at the present wavelength. */
export function useIndices(materials: { id: string; model: Structure['materials'][number]['model']; range?: [number, number] }[], wavelength: number): Record<string, [number, number] | null> {
  const [values, setValues] = useState<Record<string, [number, number] | null>>({}); const key = JSON.stringify(materials.map(m => [m.id, m.model, m.range]));
  useEffect(() => { const c = new AbortController(), list = JSON.parse(key) as [string, Structure['materials'][number]['model'], [number, number] | null][];
    for (const [id, given, range] of list) { const model = active(given); if (range && (wavelength < range[0] || wavelength > range[1])) { setValues(v => ({ ...v, [id]: null })); continue; } if (model.kind === 'constant') { setValues(v => ({ ...v, [id]: [model.n, model.k] })); continue; } refractiveIndex(model, [wavelength], c.signal).then(r => setValues(v => ({ ...v, [id]: r[0] })), e => { if (!isAbort(e)) setValues(v => ({ ...v, [id]: null })); }); }
    return () => c.abort(); }, [key, wavelength]);
  return values;
}

/** One question to the core, asked again a moment after it changes. The last answer stays until the next one. */
export function useAnswer<T>(task: Parameters<typeof ask>[0], request: unknown, delay = 120) {
  const [state, setState] = useState<{ data: T | null; error: string; busy: boolean }>({ data: null, error: '', busy: true }), key = request === null ? null : JSON.stringify(request);
  useEffect(() => { if (key === null) return; const c = new AbortController(); setState(v => ({ ...v, busy: true })); const t = setTimeout(() => ask<T>(task, JSON.parse(key), c.signal).then(data => setState({ data, error: '', busy: false }), e => { if (!isAbort(e)) setState({ data: null, error: (e as Error).message, busy: false }); }), delay); return () => { clearTimeout(t); c.abort(); }; }, [task, key, delay]);
  return state;
}
/** The same question at every point of a sweep, coarse points first. */
export function useAnswers<T>(task: Parameters<typeof ask>[0], requests: unknown[] | null) {
  const [state, setState] = useState<{ data: (T | null)[]; left: number; error: string }>({ data: [], left: 0, error: '' }), key = requests && JSON.stringify(requests);
  useEffect(() => {
    if (!key) return; const list = JSON.parse(key) as unknown[], c = new AbortController(), data: (T | null)[] = list.map(() => null); let left = list.length, error = '', timer: ReturnType<typeof setTimeout> | undefined; const show = () => { timer = undefined; setState({ data: [...data], left, error }); };
    const wait = setTimeout(() => { for (const i of coarseFirst(list.length)) ask<T>(task, list[i], c.signal, true).then(v => { data[i] = v; }, e => { if (!isAbort(e)) error = (e as Error).message; }).then(() => { if (c.signal.aborted) return; left--; timer ??= setTimeout(show, 90); }); }, 350);
    setState(v => ({ ...v, left })); return () => { clearTimeout(wait); clearTimeout(timer); c.abort(); };
  }, [task, key]);
  return state;
}

/** Runs a list of calculations and reports each result as it arrives. */
export function useBatch<K>() {
  const [data, setData] = useState<{ key: K; solved?: Solved; error?: string }[]>([]), [left, setLeft] = useState(0), [total, setTotal] = useState(0); const control = useRef<AbortController | null>(null); useEffect(() => () => control.current?.abort(), []);
  const start = (jobs: { key: K; input: SolveInput }[]) => { control.current?.abort(); const c = control.current = new AbortController(); setData([]); setLeft(jobs.length); setTotal(jobs.length); for (const j of jobs) solve(j.input, c.signal, true).then(solved => ({ key: j.key, solved }), e => ({ key: j.key, error: (e as Error).message })).then(r => { if (control.current !== c || c.signal.aborted) return; setData(d => [...d, r]); setLeft(n => n - 1); }); };
  const stop = () => { control.current?.abort(); setLeft(0); }; return { data, left, total, start, stop };
}
export function useSize<T extends HTMLElement>(w = 800, h = 460) {
  const ref = useRef<T>(null), [size, setSize] = useState({ w, h });
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => { const { width, height } = e.contentRect; if (width > 0 && height > 0) setSize({ w: width, h: height }); }); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, size] as const;
}
