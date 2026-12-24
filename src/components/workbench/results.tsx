/** The results panel: agreement, orders, convergence, bands and published cases. */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { blocker, getMethod, settingsFor } from '../../lib/workbench/methods';
import { absorbs, crossUnit, deviation, isAlone, isSolid, pick, problems, quantities, toScene, type Bands as BandData, type Doc, type Outcome, type Repeated, type Run, type Structure } from '../../lib/workbench/model';
import { ask, bands, isAbort, solve } from '../../lib/workbench/engine';
import type { ModeReply, Tools } from '../../lib/workbench/devices';
import { EXAMPLES, PUBLISHED_GAP, matchExample, printedAs, publishedFor, type Example } from '../../lib/workbench/published';
import { gap, verdict } from '../../lib/workbench/sweep';
import { LineChart, format, type Series } from './charts';
import { Pick, Segments } from './controls';
import { useBatch, type Results } from './hooks';
import { OrderMap } from './OrderMap';

export const shortName = (id: string) => getMethod(id)?.short ?? id;
/** Short citation and link for each source the workbench names, prepared by the page. */
export type Citations = Record<string, { label: string; href: string }>;
export const CitationContext = createContext<Citations>({});
export function Source({ id }: { id: string }) { const c = useContext(CitationContext)[id]; return c ? <a href={c.href}>{c.label}</a> : <>{id}</>; }
const usable = (doc: Doc) => doc.runs.flatMap(r => { const m = getMethod(r.method, doc.structure.kind); return m && m.kinds.includes(doc.structure.kind) && !blocker(m, doc.structure) ? [{ run: r, method: m, settings: settingsFor(m, doc.structure.kind, r.settings) }] : []; });
const Notice = ({ children }: { children: ReactNode }) => <p className="wb-warn" role="status">{children}</p>;
const Key = ({ slot }: { slot: number }) => <i className={`wb-key wb-slot-${slot % 8}`} />;
const Main = ({ children, ...p }: { children: ReactNode; disabled?: boolean; onClick: () => void }) => <button type="button" className="wb-primary" {...p}>{children}</button>;

/** Every method on the main quantities, with a sentence on how far apart they are. */
export function Agreement({ doc, results, onRun }: { doc: Doc; results: Results; onRun: (method: string) => void }) {
  const s = doc.structure, finite = isAlone(s.kind), unit = crossUnit(s.kind), cols: [string, string][] = finite ? [['sca', `Scattering, ${unit}`], ['abs', `Absorption, ${unit}`]] : [['R', 'Reflected'], ['T', 'Transmitted'], ['A', '1 − R − T'], ...(s.circular ? [['H', 'Handedness changed'] as [string, string]] : [])]; const ref = results[doc.reference]?.stale ? undefined : results[doc.reference]?.solved?.outcome, fresh = doc.runs.flatMap(r => { const v = results[r.method]; return v?.solved && !v.stale ? [{ id: r.method, name: shortName(r.method), outcome: v.solved.outcome }] : []; });
  const busy = doc.runs.some(r => results[r.method]?.status === 'running'), text = ref && !busy ? verdict(s.kind, { name: shortName(doc.reference), outcome: ref }, fresh.filter(f => f.id !== doc.reference)) : ''; const example = matchExample(s), printed = publishedFor(example, s);
  return <div className="wb-stack"><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Method</th>{cols.map(c => <th key={c[0]} scope="col">{c[1]}</th>)}<th scope="col" title="Largest difference from the reference over every quantity both methods report">Distance</th></tr></thead>
    <tbody>{doc.runs.map(r => { const v = results[r.method], o = v?.solved?.outcome, d = o && ref && r.method !== doc.reference ? deviation(o, ref, s.kind) : null; return <tr key={r.method} data-stale={v?.stale ? '' : undefined}><th scope="row"><Key slot={r.slot} />{shortName(r.method)}</th>
      {o ? <>{cols.map(c => <td key={c[0]}>{format(pick(o, c[0]))}</td>)}<td>{r.method === doc.reference ? 'Reference' : v?.stale || d === null ? '–' : finite ? `${gap(100 * d)} %` : gap(d)}</td></> : <td colSpan={cols.length + 1} className="wb-reason">{v?.status === 'waiting' ? <button type="button" className="wb-action" onClick={() => onRun(r.method)}>Run</button> : v?.error ?? 'Calculating…'}</td>}</tr>; })}</tbody></table></div>
    {text && <p className="wb-verdict">{text}{!finite && fresh.some(f => absorbs(f.outcome)) ? ' Only reflected light is compared, because the substrate absorbs.' : ''}</p>}
    {example?.published && printed.length > 0 && <p>Published in <Source id={example.published.source} />, {example.published.locator}: {printed.map((v, i) => { const c = ref ? printedAs(ref, v) : null; return <span key={i}>{i ? '; ' : ''}{v.label.toLowerCase()} <b>{v.value}</b>{c !== null && <> (here {format(c)})</>}</span>; })}. {example.published.note}</p>}
    <Notes doc={doc} results={results} /></div>;
}
function Notes({ doc, results }: { doc: Doc; results: Results }) {
  const s = doc.structure; const used = new Set([s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])]); const assumed = s.materials.filter(m => used.has(m.id) && m.model.kind === 'sellmeier').map(m => m.name);
  const notes = new Map<string, string[]>(); for (const r of doc.runs) for (const n of results[r.method]?.solved?.outcome.notes ?? []) notes.set(n, [...(notes.get(n) ?? []), shortName(r.method)]); if (!notes.size && !assumed.length) return null;
  return <ul className="wb-notes">{assumed.map(n => <li key={n}><strong>{n}:</strong> the source gives no absorption, so k = 0 is assumed.</li>)}{[...notes].map(([n, who]) => <li key={n} data-warn={/^(Energy|R \+ T exceeds|Round walls|The solver stopped|The amplitudes had not settled)/.test(n) ? '' : undefined}><strong>{who.length === doc.runs.length ? 'All methods' : who.join(', ')}:</strong> {n}</li>)}</ul>;
}

/** Diffraction orders method by method, or the angular pattern of one object. */
export function Orders({ doc, results, height }: { doc: Doc; results: Results; height: number }) {
  const [map, setMap] = useState(false), [method, setMethod] = useState('');
  const s = doc.structure; const have = doc.runs.flatMap(r => { const o = results[r.method]?.solved?.outcome; return o ? [{ r, o }] : []; }); if (!have.length) return <p className="wb-empty">Waiting for a result.</p>;
  const old = (r: Run) => results[r.method]?.stale ? '' : undefined, late = have.filter(h => results[h.r.method]?.stale).map(h => shortName(h.r.method)), note = late.length > 0 && <Notice>{`${late.join(', ')}: these numbers belong to an earlier structure.`}</Notice>;
  if (isAlone(s.kind)) { const per = s.kind === 'body' ? 'nm²/sr' : 'nm/rad', part = (k: 'up' | 'down'): Series[] => have.flatMap(({ r, o }) => o.scattering?.[k].length ? [{ name: shortName(r.method), slot: r.slot, points: o.scattering[k].map(([x, y]) => ({ x, y })) }] : []);
    return <div className="wb-stack">{note}<div className="wb-pair"><LineChart title="Scattered back, above the object" xLabel="Direction (°)" yLabel={`Scattering per angle (${per})`} height={height} series={part('up')} /><LineChart title="Scattered forward, below the object" xLabel="Direction (°)" yLabel={`Scattering per angle (${per})`} height={height} series={part('down')} /></div></div>; }
  const rows = quantities(s.kind, have.map(h => h.o)).slice(3); const ang = (id: string) => { const [side, key] = id.split(':'); for (const { o } of have) { const q = o.orders.find(v => `${v.m},${v.n}` === key); const a = q && (side === 'r' ? q.angleR : q.angleT); if (a !== null && a !== undefined) return a; } return null; };
  const now = have.find(h => h.r.method === method) ?? have.find(h => h.r.method === doc.reference) ?? have[0], look = <Segments label="Orders as" value={map ? 'map' : 'table'} options={[{ value: 'table', label: 'Table' }, { value: 'map', label: 'Map' }]} onChange={v => setMap(v === 'map')} />;
  if (map) return <div className="wb-stack" data-stale={old(now.r)}><OrderMap orders={now.o.orders} square={s.kind === 'crossed'}>{look}<Pick label="Method" value={now.r.method} onChange={setMethod}>{have.map(({ r }) => <option key={r.method} value={r.method}>{shortName(r.method)}</option>)}</Pick></OrderMap></div>;
  return <div className="wb-stack">{note}<div className="wb-bar">{look}</div><div className="wb-scroll"><table className="wb-t"><thead><tr><th>Order</th><th>Angle</th>{have.map(({ r }) => <th key={r.method} data-stale={old(r)}><Key slot={r.slot} />{shortName(r.method)}</th>)}</tr></thead>
    <tbody>{rows.map(q => { const a = ang(q.id); return <tr key={q.id}><th scope="row">{q.label}</th><td>{a === null ? '–' : `${a.toFixed(1).replace('-', '−')}°`}</td>{have.map(({ r, o }) => <td key={r.method} data-stale={old(r)}>{format(pick(o, q.id))}</td>)}</tr>; })}</tbody></table></div></div>;
}

const Progress = ({ left, total, onStop }: { left: number; total: number; onStop: () => void }) => left > 0 ? <span className="wb-progress" role="status"><progress max={total} value={total - left} aria-label="Calculations done" />{total - left} of {total}<button type="button" className="wb-action" onClick={onStop}>Stop</button></span> : null;

/** Error against the work done, as each method is refined. */
export function Convergence({ doc, height }: { doc: Doc; height: number }) {
  const s = doc.structure, list = usable(doc).filter(v => v.method.steps.length && (!v.method.slow || !isSolid(s.kind))); const batch = useBatch<{ method: string; step: number }>(), results = batch.data.flatMap(d => d.solved ? [d.solved.outcome] : []); const [chosen, setAgainst] = useState('reference'), [axis, setAxis] = useState<'unknowns' | 'time'>('unknowns');
  const key = JSON.stringify([toScene(s), doc.runs]); const [ran, setRan] = useState(''); const steps = (v: (typeof list)[number]) => v.method.steps; const bad = problems(s)[0];
  const extra = usable(doc).filter(v => !v.method.steps.length); const go = () => { setRan(key); batch.start([...extra.map(v => ({ key: { method: v.method.id, step: 0 }, input: { scene: toScene(s), method: v.method.id, settings: v.settings } })), ...list.flatMap(v => steps(v).map(step => ({ key: { method: v.method.id, step }, input: { scene: toScene(s), method: v.method.id, settings: { ...v.settings, [v.method.uses[0]]: step } } })))]); };
  const example = matchExample(s), published = publishedFor(example, s).filter(v => !results.length || results.some(o => printedAs(o, v) !== null)), against = chosen === 'published' && !published.length ? 'reference' : chosen; const best = (m: string) => batch.data.filter(d => d.key.method === m && d.solved).sort((a, b) => b.key.step - a.key.step)[0]; const refBest = best(doc.reference);
  const error = (o: Outcome, method: string) => { if (against === 'published') return Math.max(...published.map(v => { const u = printedAs(o, v); return u === null ? NaN : Math.abs(u - v.value); })); const r = against === 'self' ? best(method) : refBest; return r?.solved && r.solved.outcome !== o ? deviation(o, r.solved.outcome, s.kind) : null; };
  const series = doc.runs.filter(r => batch.data.some(d => d.key.method === r.method && d.solved)).map(r => ({ name: shortName(r.method), slot: r.slot, points: batch.data.filter(d => d.key.method === r.method && d.solved).sort((a, b) => a.key.step - b.key.step).map(d => ({ x: axis === 'time' ? Math.max(0.05, d.solved!.ms) : d.solved!.outcome.unknowns, y: error(d.solved!.outcome, r.method) })).filter(q => q.y !== null && q.y > 1e-14) })).filter(v => v.points.length);
  const failed = batch.data.filter(d => d.error);
  return <div className="wb-stack"><div className="wb-bar"><Main disabled={!!bad || !list.length || batch.left > 0} onClick={go}>Refine every method</Main><Pick label="Error against" value={against} onChange={setAgainst}><option value="reference">{shortName(doc.reference)} at its finest</option><option value="self">Each method’s own finest</option>{published.length > 0 && <option value="published">Published values</option>}</Pick><Segments label="Across" value={axis} options={[{ value: 'unknowns', label: 'Unknowns' }, { value: 'time', label: 'Time' }]} onChange={setAxis} /></div>
    <Progress left={batch.left} total={batch.total} onStop={batch.stop} />{ran && ran !== key && batch.data.length > 0 && <Notice>The structure or methods changed after this study. Run it again to update.</Notice>}
    {batch.data.length ? <LineChart title="Error as each method is refined" xLabel={axis === 'time' ? 'Time (ms)' : 'Unknowns'} yLabel={isAlone(s.kind) ? 'Relative error of the scattering' : 'Largest error of any quantity'} series={series} xLog yLog markers height={height} /> : <p className="wb-empty">Refines harmonics or resolution step by step and shows how fast each method settles.</p>}
    {batch.data.length > 0 && <p className="wb-verdict">{against === 'self' ? 'Settling on one’s own value does not prove it is the right one.' : against === 'published' ? 'Printed values carry four or five digits, so errors below about 1e−4 mean nothing here.' : 'When every other method levels off at the same error, that error may belong to the reference.'}{failed.length ? ` ${failed.length} runs failed, first: ${failed[0].error}` : ''}</p>}</div>;
}

export function BandStructure({ structure: s, height }: { structure: Structure; height: number }) {
  const scene = JSON.stringify(toScene(s)); const [data, setData] = useState<BandData | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false); const bad = problems(s)[0];
  useEffect(() => { if (bad) return; const c = new AbortController(); setBusy(true); const t = setTimeout(() => bands(JSON.parse(scene), 5, 8, 12, c.signal).then(d => { setData(d); setError(''); setBusy(false); }).catch(e => { if (!isAbort(e)) { setError(e.message); setData(null); setBusy(false); } }), 300); return () => { clearTimeout(t); c.abort(); }; }, [scene, bad]);
  const gaps = (rows: number[][]) => { const n = rows[0]?.length ?? 0; return Array.from({ length: Math.max(0, n - 1) }, (_, i) => ({ from: Math.max(...rows.map(r => r[i])), to: Math.min(...rows.map(r => r[i + 1])) })).filter(g => g.to - g.from > 0.002).map(g => ({ ...g, label: g.to - g.from > 0.06 ? `Gap ${g.from.toFixed(3)}–${g.to.toFixed(3)}` : '' })); };
  const chart = (title: string, rows: number[][]) => <LineChart title={title} xLabel="Wave vector" yLabel="Frequency, a/λ" ticks={data!.ticks} bands={gaps(rows)} height={height} legend={false} series={rows[0].map((_, i) => ({ name: `Band ${i + 1}`, slot: 0, points: data!.distance.map((x, j) => ({ x, y: rows[j][i] })) }))} table={false} />;
  if (error || bad) return <Notice>{error || bad}</Notice>; if (!data) return <p className="wb-empty">Calculating bands…</p>; const known = matchExample(s)?.id === 'crystal'; const g = known ? gaps(data.tm)[0] : undefined;
  return <div className="wb-stack" data-stale={busy ? '' : undefined}><div className="wb-pair">{chart('Electric field along the rods (TM)', data.tm)}{chart('Magnetic field along the rods (TE)', data.te)}</div>
    {g && <p>Published TM gap: {PUBLISHED_GAP.lower.toFixed(4)} to {PUBLISHED_GAP.upper.toFixed(4)} (<Source id={PUBLISHED_GAP.source} />, 32 × 32 grid). Calculated here: {g.from.toFixed(4)} to {g.to.toFixed(4)}.</p>}
    <p>These are the bands of the pattern in the first patterned layer, extended without end along z. The rest of the editor uses the real thickness. Plane waves: {data.unknowns}.</p></div>;
}

/** Device figures need many calculations each, so the examples follow one another. */
function useDevices() {
  const [data, setData] = useState<Record<string, { values?: Record<string, number>; error?: string }>>({}), [left, setLeft] = useState(0), [total, setTotal] = useState(0), control = useRef<AbortController | null>(null); useEffect(() => () => control.current?.abort(), []);
  const start = async (list: Example[]) => {
    control.current?.abort(); const c = control.current = new AbortController(); setData({}); setLeft(list.length); setTotal(list.length);
    for (const e of list) {
      const m = getMethod(e.reference)!, tools: Tools = { solve: async s => (await solve({ scene: toScene(s), method: m.id, settings: settingsFor(m, s.kind, s.kind === 'crossed' ? { harmonics: 5 } : {}) }, c.signal, true)).outcome, modes: r => ask<ModeReply>('cavity', { ...r, scene: toScene(e.structure) }, c.signal, true), pair: (s, wavelengths) => ask<Repeated>('repeat', { scene: toScene(s), first: 0, count: 2, wavelengths }, c.signal, true) };
      const r = await e.published!.derive!(tools, e.structure).then(values => ({ values }), (error: Error) => ({ error: error.message })); if (c.signal.aborted) return; setData(d => ({ ...d, [e.id]: r })); setLeft(n => n - 1);
    }
  };
  return { data, left, total, start, stop: () => { control.current?.abort(); setLeft(0); } };
}
type Check = { example: string; quantity: string; pol: string };
/** Recalculates every published case with its reference method. */
export function Published({ onLoad }: { onLoad: (id: string) => void }) {
  const cases = EXAMPLES.filter(e => e.published); const device = useDevices(); const batch = useBatch<Check>(); const [asked, setAsked] = useState(false);
  const jobs = cases.filter(e => !e.published!.derive).flatMap(e => [...new Set(e.published!.values.map(v => v.polarization ?? ''))].map(pol => { const m = getMethod(e.reference)!; const s = pol ? { ...e.structure, polarization: pol as 'TE' | 'TM' } : e.structure; return { key: { example: e.id, quantity: '', pol }, input: { scene: toScene(s), method: e.reference, settings: settingsFor(m, s.kind, s.kind === 'crossed' ? { harmonics: 6, slices: 12 } : s.kind === 'body' ? {} : m.uses[0] === 'harmonics' ? { harmonics: 30 } : { resolution: 36 }) } }; }));
  const get = (e: string, pol: string) => batch.data.find(d => d.key.example === e && d.key.pol === pol);
  return <div className="wb-stack"><div className="wb-bar"><Main disabled={batch.left + device.left > 0} onClick={() => { setAsked(true); batch.start(jobs); device.start(cases.filter(e => e.published!.derive)); }}>Recalculate all</Main><Progress left={batch.left + device.left} total={batch.total + device.total} onStop={() => { batch.stop(); device.stop(); }} /></div>
    <p>Printed results from the literature, recalculated in your browser with the method named above each table.</p>
    {cases.map(e => <section key={e.id} className="wb-case"><header><h3>{e.title}</h3><p><Source id={e.published!.source} />, {e.published!.locator}. Method: {e.published!.derive && e.id === 'vcsel' ? '' : `${getMethod(e.reference)!.name}${e.published!.how ? ', ' : ''}`}{e.published!.how}.</p><button type="button" className="wb-action" onClick={() => onLoad(e.id)}>Open</button></header>
      <div className="wb-scroll"><table className="wb-t"><thead><tr><th>Quantity</th><th>Published</th><th>Calculated</th><th>Difference</th></tr></thead><tbody>{e.published!.values.map((v, i) => { const d = device.data[e.id], r = e.published!.derive ? d : get(e.id, v.polarization ?? ''), c = d?.values ? d.values[v.quantity] ?? null : r && 'solved' in r && r.solved ? printedAs(r.solved.outcome, v) : null; const cell: ReactNode = r?.error ?? (c !== null ? format(c) : asked && batch.left + device.left > 0 ? '…' : '–'); return <tr key={i}><th scope="row">{v.label}{v.polarization ? `, ${v.polarization}` : ''}{v.note && <small>{v.note}</small>}</th><td>{String(v.value).replace('-', '−')}</td><td>{cell}</td><td>{c !== null ? gap(Math.abs(c - v.value)) : '–'}</td></tr>; })}</tbody></table></div>{e.published!.note && <p>{e.published!.note}</p>}</section>)}</div>;
}
