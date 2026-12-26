/** Results of a structure in time: starts and stops the solver, and keeps what it has found so far. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { load, type Recording } from '../../lib/field3d/recording';
import { isAbort } from '../../lib/workbench/engine';
import { runSpace, sizeOf, type Report, type Size } from '../../lib/space/engine';
import { FORMS, LEVELS, getWay, issues, keyOf, type Detail, type SpaceDoc } from '../../lib/space/model';

export interface Found { key: string; status: 'running' | 'done' | 'error'; share: number; ms: number; rec?: Recording; report?: Report; /** Calculated before, on another computer. */ stored?: boolean; error?: string }
export type AllFound = Record<string, Found>;
/** Nanoseconds for one cell and step in this browser: a first guess, then what the last run needed. */
const pace = new Map<string, number>(); export const guess = (s: Size | undefined, doc: SpaceDoc) => { const { kind } = FORMS[doc.form]; return s && s.steps ? s.cells * s.steps * (pace.get(kind.main) ?? kind.pace) / 1e6 : undefined; };
export function useSpaceRuns(doc: SpaceDoc) {
  const [found, setFound] = useState<AllFound>({}), [version, setVersion] = useState(0), running = useRef(new Map<string, AbortController>()), live = useRef(doc); live.current = doc;
  const put = useCallback((id: string, f: Found) => { setFound(all => ({ ...all, [id]: f })); setVersion(v => v + 1); }, []);
  const stop = useCallback((id?: string) => { for (const [k, c] of running.current) if (!id || k === id) { c.abort(); running.current.delete(k); } setFound(all => Object.fromEntries(Object.entries(all).flatMap(([k, f]) => f.status !== 'running' || (id && k !== id) ? [[k, f]] : f.rec ? [[k, { ...f, status: 'done' as const }]] : []))); }, []);
  const run = useCallback((id: string) => {
    const d = live.current, key = keyOf(d); if (getWay(id)?.formula || issues(d).length) return; running.current.get(id)?.abort(); const c = new AbortController(); running.current.set(id, c); put(id, { key, status: 'running', share: 0, ms: 0 });
    runSpace(d, id, c.signal, p => { if (running.current.get(id) === c) put(id, { key, status: p.share >= 1 ? 'done' : 'running', share: p.share, ms: p.ms, ...(!getWay(id)?.blind && { rec: p.live.rec }), report: p.live.report }); })
      .then(p => { const r = p.live.report!; if (r.steps && id === FORMS[d.form].kind.main) pace.set(id, p.ms * 1e6 / r.cells / r.steps); }).catch(e => { if (!isAbort(e)) put(id, { key, status: 'error', share: 0, ms: 0, error: (e as Error).message }); }).finally(() => { if (running.current.get(id) === c) running.current.delete(id); });
  }, [put]);
  const recall = useCallback(async (url: string, d: SpaceDoc, signal: AbortSignal) => { const main = FORMS[d.form].kind.main; try { const rec = await load(url); if (!signal.aborted && !running.current.has(main)) put(main, { key: keyOf(d), status: 'done', share: 1, ms: 0, rec, stored: true }); } catch { if (!signal.aborted && !running.current.has(main)) put(main, { key: keyOf(d), status: 'error', share: 0, ms: 0, error: 'The stored calculation could not be loaded. Choose Calculate to run it here.' }); } }, [put]);
  useEffect(() => { const all = running.current; return () => { for (const c of all.values()) c.abort(); all.clear(); }; }, []);
  const clear = useCallback(() => { stop(); setFound({}); }, [stop]);
  return { found, version, run, stop, recall, clear, busy: Object.values(found).some(f => f.status === 'running') };
}
/** Cells and steps of every grid that can be chosen. */
export function useSizes(doc: SpaceDoc) {
  const [sizes, setSizes] = useState<Partial<Record<Detail, Size>>>({}), key = JSON.stringify([doc.form, doc.values]);
  useEffect(() => { const c = new AbortController(), t = setTimeout(() => { if (issues(doc).length) return setSizes({}); void Promise.all((Object.keys(LEVELS) as Detail[]).map(async detail => [detail, await sizeOf({ ...doc, detail }, FORMS[doc.form].kind.main, c.signal)] as const)).then(l => { if (!c.signal.aborted) setSizes(Object.fromEntries(l)); }, () => {}); }, 150); return () => { clearTimeout(t); c.abort(); }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return sizes;
}
