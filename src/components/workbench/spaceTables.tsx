/** The numbers under a structure in time: methods side by side, energy, and how it was calculated. Each kind of structure has its own. */
import { useMemo } from 'react';
import { read, type Curve } from '../../lib/field3d/recording';
import type { Circuit } from '../../lib/space/circuit';
import { CURVES, depth, exact, said, settled, units, type Drive, type Said } from '../../lib/space/drive';
import * as S from '../../lib/space/scan';
import { FINENESS } from '../../lib/space/kinds';
import { DETAILS, FORMS, type SpaceDoc } from '../../lib/space/model';
import { fromFormula, fromRest, fromWaves, magnetic, type Summary } from '../../lib/space/read';
import { plain } from './charts';
import type { AllFound, Found } from './spaceHooks';

export const wait = (ms: number) => ms < 90e3 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 90 * 60e3 ? `${Math.round(ms / 60e3)} min` : `${Math.round(ms / 36e5)} h`, count = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n.toLocaleString('en'), three = (v: number) => plain(+v.toPrecision(3));
export const clockPs = (ps: number) => ps < 1000 ? `${Math.round(ps)} ps` : `${(ps / 1000).toFixed(2)} ns`, clockMs = (ms: number) => ms < 10 ? `${ms.toFixed(1)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
export const clockMm = (mm: number) => `${(Math.abs(mm) < .05 ? 0 : mm).toFixed(1).replace('-', '−')} mm`;
/** How a time is written: picoseconds, milliseconds, or the place of a coil. */
export const clockOf = (doc: SpaceDoc) => { const { kind } = FORMS[doc.form]; return kind.scan ? clockMm : kind.tick === 1e-3 ? clockMs : clockPs; };
export type ResultTab = 'methods' | 'magnetic' | 'energy' | 'run';
/** What a table gets: the results that belong to the values on screen, and the moment. */
export interface TableProps { doc: SpaceDoc; results: AllFound; time: number }
const NONE = 'Calculate the waves first.', EMPTY = 'Calculate first.';

/** What the methods can answer, side by side. */
function Circuits({ doc, results }: TableProps) {
  const c = doc.values as Circuit, waves: Found | undefined = results.waves, rest: Found | undefined = results.still, straight = FORMS[doc.form].flat, formula = useMemo(() => straight ? null : fromFormula(c), [c, straight]), done = waves?.share === 1 && waves.rec, /* The table is drawn again for every moment that is played. */ ended = done ? waves.rec! : null, w: Summary | null = useMemo(() => ended && fromWaves(ended, c), [ended, c]), r = rest?.status === 'done' && rest.report ? fromRest(rest.report.probes) : null, last = done ? read(waves.rec!.curves.times, waves.rec!.curves.list[0].values, 1e9) : 0;
  if (straight) return done ? <div className="wb-stack"><table className="wb-t"><tbody><tr><th scope="row">Voltage at the end</th><td>{three(last)} V</td></tr><tr><th scope="row">Part of the source’s voltage</th><td>{Math.round(100 * last / c.volt)}%</td></tr></tbody></table></div> : <p className="wb-note">{NONE}</p>;
  const cell = (s: Summary | null, k: keyof Summary, unit: string, nothing: string) => s ? s[k] === undefined ? nothing : `${three(s[k]!)} ${unit}` : '–', rows: [string, number, Summary | null, boolean][] = [['Waves in time', 0, w, true], ['State at rest', 1, r, false], ['Simple circuit', 2, formula, true]];
  const apart = (['peak', 'period', 'farad'] as const).flatMap(k => { const list = [w, r, formula].flatMap(s => s?.[k] === undefined ? [] : [s[k]!]); return list.length > 1 ? [Math.max(...list) / Math.min(...list) - 1] : []; });
  return <div className="wb-stack"><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Method</th><th scope="col">Highest voltage</th><th scope="col">One swing</th><th scope="col">Charge for 1 V</th></tr></thead><tbody>{rows.map(([name, slot, s, timed]) => <tr key={name}><th scope="row"><i className={`wb-key wb-slot-${slot}`} /> {name}</th><td>{timed ? cell(s, 'peak', 'V', 'No swing') : 'Not known'}</td><td>{timed ? cell(s, 'period', 'ns', s?.peak ? 'Too short' : 'No swing') : 'Not known'}</td><td>{cell(s, 'farad', 'pC', 'Too short')}</td></tr>)}</tbody></table></div>
    {!!apart.length && <p className="wb-verdict">Largest difference between two methods: {plain(+(100 * Math.max(...apart)).toPrecision(2))}%.{doc.detail === 'draft' ? ' A finer grid brings the waves closer to the true value.' : ''}</p>}</div>;
}
/** Mean over the last turn. A stored result has the curves but not the report. */
export function lastTurn(doc: SpaceDoc, f?: Found): { mean: Said; change?: number } | null {
  const d = doc.values as Drive, flat = FORMS[doc.form].flat; if (!f || f.status !== 'done' || f.share < 1) return null;
  if (f.report) return settled(d, flat, f.report.probes, Math.round(1 / d.speed / f.report.dt)); if (!f.rec) return null;
  const { times, list } = f.rec.curves, u = units(flat).scale, turn = 1e3 / d.speed, end = times.at(-1)!, mean = (name: string, scale: number) => { const v = list.find(l => l.name === name)!.values.filter((_, i) => times[i] > end - turn * 1.0001 + turn / 1e4); return v.reduce((s, x) => s + x, 0) / v.length / scale; }, heat = mean(CURVES.heat, u.heat);
  return { mean: { away: mean(CURVES.away, u.force), along: mean(CURVES.along, u.force), torque: mean(CURVES.torque, u.torque), heat, work: Number(f.rec.run.work ?? heat) } };
}
function Pushes({ doc, results }: TableProps) {
  const d = doc.values as Drive, flat = FORMS[doc.form].flat, u = units(flat), a = useMemo(() => lastTurn(doc, results.spread), [doc, results.spread]), b = useMemo(() => lastTurn(doc, results.volume), [doc, results.volume]), c = useMemo(() => !flat && d.blocks === 1 ? { mean: exact(d) } : null, [d, flat]);
  const rows: [string, number, { mean: Said } | null][] = [['Fields in steps', 0, a], ['Currents alone', 1, b], ...(c ? [['Exact solution', 2, c] as [string, number, { mean: Said }]] : [])], known = rows.flatMap(r => r[2] ? [r[2].mean] : []), whole = known[0] && Math.hypot(known[0].away, known[0].along);
  // The push has two parts, and one can be close to 0. So both count as shares of the whole push.
  const apart = known.length > 1 ? Math.max(...known.flatMap((p, i) => known.slice(i + 1).flatMap(q => [Math.abs(p.away - q.away) / whole, Math.abs(p.along - q.along) / whole, Math.abs(p.heat / q.heat - 1), ...(flat ? [] : [Math.abs(p.torque - q.torque) / Math.abs(known[0].torque)])]))) : 0, g = FINENESS[doc.detail], cell = flat ? d.thick / g.through : 2 * d.radius / g.ball, deep = depth(d);
  return <div className="wb-stack"><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Method</th><th scope="col">Push away</th><th scope="col">Push along</th><th scope="col">Torque</th><th scope="col">Heat</th></tr></thead><tbody>{rows.map(([name, slot, r]) => <tr key={name}><th scope="row"><i className={`wb-key wb-slot-${slot}`} /> {name}</th>{r ? <><td>{three(r.mean.away * u.scale.force)} {u.force}</td><td>{three(r.mean.along * u.scale.force)} {u.force}</td><td>{three(r.mean.torque * u.scale.torque)} {u.torque}</td><td>{three(r.mean.heat * u.scale.heat)} {u.heat}</td></> : <><td>–</td><td>–</td><td>–</td><td>–</td></>}</tr>)}</tbody></table></div>
    {a?.change !== undefined && a.change > .02 && <p className="wb-verdict" role="status">The push still changed by {three(100 * a.change)}% in the last turn. Follow more turns.</p>}
    {known.length > 1 && <p className="wb-verdict">Largest difference between two methods{flat ? ' in push and heat' : ''}: {plain(+(100 * apart).toPrecision(2))}%.{flat && ' The torque on a plate is small and less sure, so it is not counted.'}{doc.detail === 'draft' ? ' A finer grid brings them closer together.' : ''}</p>}
    {cell > .75 * deep && <p className="wb-verdict">At this speed the current crowds into the outer {three(deep)} mm of the metal, and a cell is {three(cell)} mm. Choose a finer grid.</p>}
    <p className="wb-verdict">Mean over one turn. The torque counts about the middle of the metal. Below zero, it turns the metal the other way than the magnet turns.</p></div>;
}
function CircuitEnergy({ results, time }: TableProps) {
  const found: Found | undefined = results.waves; if (found?.stored) return <p className="wb-note">The stored result does not hold the energy. Choose another grid and then Calculate to see it.</p>; const list = found?.report?.energy; if (!list?.length) return <p className="wb-note">{NONE}</p>;
  const [t, e] = list.reduce((b, v) => Math.abs(v[0] - time * 1e-12) < Math.abs(b[0] - time * 1e-12) ? v : b), pj = (v: number) => `${three(v * 1e12)} pJ`, off = e.given ? Math.abs((e.given - e.stored - e.heat - e.left) / e.given) : 0;
  return <div className="wb-stack"><table className="wb-t"><tbody><tr><th scope="row">Given by the source</th><td>{pj(e.given)}</td></tr><tr><th scope="row">Stored in the fields</th><td>{pj(e.stored)}</td></tr><tr><th scope="row">Heat in the resistor</th><td>{pj(e.heat)}</td></tr><tr><th scope="row">Sent out as waves</th><td>{pj(e.left)}</td></tr></tbody></table><p className="wb-verdict">At {clockPs(t * 1e12)}. The last three add up to the first within {off < 1e-5 ? '0.001' : three(100 * off)}%.</p></div>;
}
function MagnetEnergy({ doc, results }: TableProps) {
  const m = useMemo(() => lastTurn(doc, results.spread), [doc, results.spread]), u = units(FORMS[doc.form].flat); if (!m) return <p className="wb-note">{EMPTY}</p>; const { work, heat } = m.mean;
  return <div className="wb-stack"><table className="wb-t"><tbody><tr><th scope="row">Work that keeps the magnet turning</th><td>{three(work * u.scale.heat)} {u.heat}</td></tr><tr><th scope="row">Heat in the metal</th><td>{three(heat * u.scale.heat)} {u.heat}</td></tr></tbody></table><p className="wb-verdict">Mean over the last turn. The metal is held still, so all the work must become heat. The two agree within {three(100 * Math.abs(heat / work - 1))}%.{Math.abs(heat / work - 1) > .02 && ' The difference comes from the length of the steps. A finer grid also has shorter steps.'}</p></div>;
}
function Magnetic({ doc, results, time }: TableProps) {
  const found: Found | undefined = results.waves, m = found?.rec && magnetic(found.rec, doc.values as Circuit, time); if (!m) return <p className="wb-note">{NONE}</p>;
  return <div className="wb-stack"><table className="wb-t"><tbody><tr><th scope="row">Calculated, {plain(m.at)} mm from the middle</th><td>{three(m.seen)} nT</td></tr><tr><th scope="row">Maxwell’s formula</th><td>{three(m.formula)} nT</td></tr></tbody></table><p className="wb-verdict">No charge moves between the plates. The formula takes only the rate at which the voltage grows. The calculated value is read from the picture, whose colours have 255 steps.</p></div>;
}
/** The scan of the second method, which gives numbers and no picture. */
export function scanOf(doc: SpaceDoc, f?: Found): { at: number[]; list: Curve[] } | null { const p = doc.values as S.Probe; if (!f?.report || f.status !== 'done' || f.share < 1) return null; return { at: S.places(p, S.DENSE), list: S.curves(p, f.report.probes) }; }
/** Largest signal of each method and of the measurement, and how far they are apart. */
function Signals({ doc, results, time }: TableProps) {
  const p = doc.values as S.Probe, grid: Found | undefined = results.tone, a = grid?.status === 'done' && grid.share === 1 && grid.rec ? grid.rec.curves : null, b = useMemo(() => scanOf(doc, results.slot), [doc, results.slot]), m = [S.CURVES.inductance, S.CURVES.resistance, S.CURVES.size].map(n => S.measured(p, n)), apart = useMemo(() => a && b ? S.apart(p, a.list, b.list) : null, [a, b, p]);
  const rows: [string, number, { at: number[]; list: { values: number[]; unit: string }[] } | null][] = [['Fields on a grid', 0, a && { at: a.times, list: a.list }], ['Cells in the slot', 1, b], ...(m[0] ? [['Measured', 2, { at: m[0].at, list: m.map(v => v!) }] as [string, number, { at: number[]; list: { values: number[]; unit: string }[] }]] : [])], deep = S.depth(p);
  return <div className="wb-stack"><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Method</th><th scope="col">Largest signal</th><th scope="col">Coil at</th><th scope="col">Inductance, now</th><th scope="col">Resistance, now</th></tr></thead><tbody>{rows.map(([name, slot, r]) => { if (!r) return <tr key={name}><th scope="row"><i className={`wb-key wb-slot-${slot}`} /> {name}</th><td>–</td><td>–</td><td>–</td><td>–</td></tr>; const most = Math.max(...r.list[2].values), at = Math.abs(r.at[r.list[2].values.indexOf(most)]), /* The other half of the measured scan is its mirror image. */ here = slot === 2 ? Math.abs(time) : time, inside = here <= r.at.at(-1)! + 1e-6, now = (k: number) => inside ? `${three(read(r.at, r.list[k].values, here))} ${r.list[k].unit}` : 'Not measured'; return <tr key={name}><th scope="row"><i className={`wb-key wb-slot-${slot}`} /> {name}</th><td>{three(most)} Ω</td><td>{at < .05 ? '0' : `±${plain(+at.toFixed(1))}`} mm</td><td>{now(0)}</td><td>{now(1)}</td></tr>; })}</tbody></table></div>
    {apart !== null && <p className="wb-verdict">Largest difference between the two methods: {plain(+(100 * apart).toPrecision(2))}% of the largest signal.{doc.detail === 'draft' || doc.detail === 'medium' ? ' A finer grid brings them closer together.' : ''}</p>}
    <p className="wb-verdict">The signal is what the slot adds to the resistance and inductance of the coil above the plate. In this metal and at this frequency, the current falls to a third {three(deep)} mm below the surface{p.depth > 2 * deep ? '. The slot is much deeper than that, so a lower frequency would say more about its depth' : ''}.</p></div>;
}
export function Calculation({ doc, found, size }: { doc: SpaceDoc; found?: Found; size?: { cells: number; steps: number } }) {
  const { kind, flat } = FORMS[doc.form], r = found?.report, stored = found?.stored ? found.rec!.run : undefined, cells = r?.cells ?? (stored?.cells as number | undefined) ?? size?.cells, steps = r?.steps ?? (stored?.steps as number | undefined) ?? size?.steps, dt = r?.dt ?? (stored?.step as number | undefined), g = DETAILS[doc.detail], words = kind.id !== 'circuit';
  return <table className="wb-t"><tbody><tr><th scope="row">Cells</th><td>{cells ? count(cells) : '–'}</td></tr>{words ? <tr><th scope="row">Grid in the metal</th><td className="wb-wrap">{kind.cells(doc.values, flat, doc.detail)}</td></tr> : <><tr><th scope="row">Cell along the plates</th><td>{g.cell} mm</td></tr><tr><th scope="row">Cell between the plates</th><td>{three(doc.values.gap / g.across)} mm</td></tr></>}{!!steps && <tr><th scope="row">{kind.scan ? 'Places of the coil' : 'Steps of time'}</th><td>{steps.toLocaleString('en')}{dt && !kind.scan ? `, each ${three(dt / kind.tick)} ${words ? 'ms' : 'ps'}` : ''}</td></tr>}<tr><th scope="row">Where it ran</th><td>{found?.stored ? 'On another computer, stored' : found?.rec ? `In this browser, ${wait(found.ms)}` : 'Not yet'}</td></tr></tbody></table>;
}
/** The tabs of a form, the tables in them, and the formula that is drawn as a broken line over a curve. */
export const tabsOf = (doc: SpaceDoc): { id: ResultTab; name: string }[] => [{ id: 'methods', name: doc.form === 'straight' ? 'Results' : 'Methods compared' }, ...(doc.form === 'straight' ? [{ id: 'magnetic' as const, name: 'Magnetic field' }] : []), ...(doc.form === 'coil' ? [] : [{ id: 'energy' as const, name: 'Energy' }]), { id: 'run', name: 'Calculation' }];
export const TABLES = { circuit: { methods: Circuits, energy: CircuitEnergy, magnetic: Magnetic }, magnet: { methods: Pushes, energy: MagnetEnergy, magnetic: Pushes }, coil: { methods: Signals, energy: Signals, magnetic: Signals } };
export const nowOf = (doc: SpaceDoc, values: number[]) => said(doc.values as Drive, FORMS[doc.form].flat, values);
