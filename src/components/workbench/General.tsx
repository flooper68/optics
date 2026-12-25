/** The general solver: asks for an accuracy instead of a method, and shows how it got there. */
import { useEffect, useRef, useState } from 'react';
import { solve } from '../../lib/workbench/engine';
import { candidates, solveGenerally, type Answer, type Ladder } from '../../lib/workbench/general';
import { crossUnit, isAlone, problems, toScene, type Doc, type Run } from '../../lib/workbench/model';
import { getMethod } from '../../lib/workbench/methods';
import { gap } from '../../lib/workbench/sweep';
import { LineChart, format } from './charts';
import { Pick } from './controls';
import { shortName } from './results';

const GOALS = [[0.03, '3 %'], [0.01, '1 %'], [0.003, '0.3 %'], [0.001, '0.1 %'], [0.0001, '0.01 %']] as const, TIMES = [[15, '15 seconds'], [60, '1 minute'], [300, '5 minutes']] as const;
const STATE: Record<Ladder['state'], string> = { climbing: 'Calculating…', settled: 'Settled', top: 'Did not settle', time: 'Out of time', spare: 'Not needed any more', failed: 'Failed' };
/** Two digits, rounded up, so that a small error never looks like none. */
export const tight = (v: number) => { if (!(v > 0)) return '0'; const p = 10 ** (Math.floor(Math.log10(v)) - 1), up = Math.ceil(v / p - 1e-9) * p; return up < 1e-6 ? '0.000001' : up < 1e4 ? String(Number(up.toPrecision(2))) : format(up, 2); };
const setting = (l: Ladder) => { const m = getMethod(l.method), s = l.rungs.at(-1)?.settings; return m && s ? m.uses.slice(0, 2).map(k => `${k} ${s[k]}`).join(', ') || 'none needed' : '–'; };
function verdict(a: Answer, goal: number, alone: boolean): string {
  const share = (v: number) => alone ? `${gap(100 * v)} %` : gap(v), first = shortName(a.best), second = a.second && shortName(a.second);
  if (a.state === 'exact') return `${first} has no grid or series to refine here.${second && a.apart !== null ? a.ladders.find(l => l.method === a.second)?.state === 'settled' ? ` ${second} comes within ${share(a.apart)} of it.` : ` ${second} was still moving when it was compared, ${share(a.apart)} away.` : ''}`;
  if (a.state === 'confirmed') return `Confirmed: ${first} and ${second} work in different ways, and they agree within ${share(a.apart!)}.`;
  if (a.state === 'alone') return a.apart !== null ? `${first} settled. ${second} is ${share(a.apart)} away, but it was still moving, so this is not a full check.` : `${first} settled, but no second method could check it. The error is only what is left of its own movement.`;
  if (a.second && a.apart !== null && [a.best, a.second].every(m => a.ladders.find(l => l.method === m)?.state === 'settled')) return `Not settled: ${first} and ${second} both stopped moving, but they are ${share(a.apart)} apart. Choose a smaller error to refine them further, or accept a larger one.`;
  // More time helps only a method that ran out of it.
  const advice = a.ladders.some(l => l.state === 'time' || l.state === 'climbing') ? 'Allow more time, or accept a larger error.' : 'More time does not help here, because every method reached its finest settings. Accept a larger error.';
  return a.second && a.apart !== null ? `Not settled: the error is still larger than ${share(goal)}. The two best methods are ${share(a.apart)} apart. ${advice}` : `Not settled yet. ${advice}`;
}
export function General({ doc, height, onUse }: { doc: Doc; height: number; onUse: (runs: Run[], reference: string) => void }) {
  const s = doc.structure, alone = isAlone(s.kind), key = JSON.stringify(toScene(s)), bad = problems(s)[0], list = bad ? [] : candidates(s);
  const [goal, setGoal] = useState(0.01), [time, setTime] = useState(60), [answer, setAnswer] = useState<Answer | null>(null), [ladders, setLadders] = useState<Ladder[]>([]), [busy, setBusy] = useState(false), [ran, setRan] = useState({ key: '', goal: 0 }), control = useRef<AbortController | null>(null); useEffect(() => () => control.current?.abort(), []);
  // Another structure makes the climb pointless.
  useEffect(() => { if (busy && ran.key !== key) { control.current?.abort(); setBusy(false); } }, [busy, ran.key, key]);
  const go = async () => { control.current?.abort(); const c = control.current = new AbortController(), scene = JSON.parse(key); setAnswer(null); setLadders([]); setBusy(true); setRan({ key, goal });
    await solveGenerally(s, goal, 1000 * time, (method, settings, signal) => solve({ scene, method, settings }, signal, true), (a, l) => { if (!c.signal.aborted) { setAnswer(a); setLadders(l); } }, c.signal); if (control.current === c) setBusy(false); };
  const use = () => { if (!answer) return; const pick = [answer.best, answer.second].filter((m): m is string => !!m); onUse(pick.map((method, slot) => ({ method, slot, settings: answer.ladders.find(l => l.method === method)!.rungs.at(-1)!.settings })), answer.best); };
  const old = answer && ran.key !== key, main = alone ? answer?.lines : answer?.lines.filter(l => ['R', 'T', 'A', 'H'].includes(l.id)), rest = alone ? [] : answer?.lines.filter(l => !['R', 'T', 'A', 'H'].includes(l.id) && l.value > 1e-6) ?? [], unit = alone ? ` ${crossUnit(s.kind)}` : '';
  const row = (l: Answer['lines'][number]) => <tr key={l.id}><th scope="row">{l.label}</th><td>{format(l.value)}{unit}</td><td>{l.error === null ? 'not known yet' : answer!.state === 'exact' ? 'rounding only' : `± ${tight(l.error)}${unit}`}</td></tr>;
  const series = ladders.filter(l => l.rungs.length > 1).map((l, i) => ({ name: shortName(l.method), slot: i, points: l.rungs.map(r => ({ x: Math.max(0.05, r.ms), y: (alone ? r.outcome.scattering?.scattering : r.outcome.reflected) ?? null })) })).filter(v => v.points.some(p => p.y !== null));
  return <div className="wb-stack"><div className="wb-bar"><button type="button" className="wb-primary" disabled={!busy && (!!bad || !list.length)} onClick={busy ? () => { control.current?.abort(); setBusy(false); } : go}>{busy ? 'Stop' : 'Find the answer'}</button>
    <Pick label="Error up to" value={String(goal)} onChange={v => setGoal(+v)}>{GOALS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Pick><Pick label="Time" value={String(time)} onChange={v => setTime(+v)}>{TIMES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Pick>
    {busy && <span className="wb-progress" role="status">Calculating…</span>}{answer && !busy && !old && <button type="button" className="wb-action" onClick={use}>Use these methods in the editor</button>}</div>
    {bad && <p className="wb-warn" role="status">{bad}</p>}{old && <p className="wb-warn" role="status">The structure changed. These numbers belong to the earlier one.</p>}
    {!ladders.length && !busy ? <p className="wb-empty">You say how exact the result must be. The solver picks methods for this structure, makes them finer until nothing moves, and lets a second method check the first.{alone ? '' : ' Errors count in shares of the incoming light.'}{list.length > 1 ? ` It would start with ${shortName(list[0])} and ${shortName(list.find(m => m !== list[0])!)}.` : ''}</p> : <>
      {!answer && !busy && ladders.some(l => l.state === 'climbing') && <p className="wb-warn" role="status">Stopped before the first result.</p>}
      {!answer && !busy && !ladders.some(l => l.state === 'climbing') && <p className="wb-warn" role="status">No method gave a result that can be used. The reasons are in the table. A longer time or a smaller structure may help{s.kind === 'body' ? '; for the resonances of a whole device use the Modes tab' : ''}.</p>}
      {answer && <p className="wb-verdict" role={busy ? undefined : 'status'}>{busy ? 'So far: ' : ''}{verdict(answer, ran.goal, alone)}</p>}
      {answer && main && <div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Result</th><th scope="col">Value</th><th scope="col">Error</th></tr></thead><tbody>{main.map(row)}{rest.map(row)}</tbody></table></div>}
      {answer?.lossy && <p>The substrate absorbs. How much light is left in it depends on the depth, so only the reflected light has one answer.</p>}
      <div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Method</th><th scope="col">Steps</th><th scope="col">Last settings</th><th scope="col">Still moves by</th><th scope="col">State</th></tr></thead><tbody>{ladders.map(l => { const q = l.rungs.at(-1)?.spread; return <tr key={l.method}><th scope="row">{shortName(l.method)}</th><td>{l.rungs.length}</td><td>{setting(l)}</td><td>{q === null || q === undefined ? '–' : !Number.isFinite(q) ? 'energy is not kept' : alone ? `${gap(100 * q)} %` : gap(q)}</td><td>{!busy && l.state === 'climbing' ? 'Stopped' : STATE[l.state]}{l.reason ? `: ${l.reason}` : ''}</td></tr>; })}</tbody></table></div>
      {series.length > 0 && <LineChart title="Each step on the way" xLabel="Time of the step (ms)" yLabel={alone ? `Scattering cross section (${crossUnit(s.kind)})` : 'Total reflection'} series={series} xLog markers height={Math.max(170, height - 120)} />}</>}</div>;
}
