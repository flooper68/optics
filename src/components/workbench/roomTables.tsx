/** The numbers under the rooms: both side by side, the eighteen rooms of the standard, and how the day was calculated. */
import { useEffect, useState } from 'react';
import { ask, isAbort } from '../../lib/workbench/engine';
import { ROOMS, isoName, isoRoom, keyOf, toProblem, type Room, type RoomDoc } from '../../lib/room/model';
import { LIMIT, WARM, against, balance, layersOf, stored, summary, type Day, type Report } from '../../lib/room/read';
import { plain } from './charts';

export const hour = (h: number) => { const m = Math.round(h * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }, degrees = (v: number) => `${v.toFixed(1)} °C`, signed = (v: number) => `${v < -.005 ? '−' : '+'}${Math.abs(v).toFixed(2)}`;
export interface Solved { key: string; report?: Report; ms: number; error?: string }
/** The day of each room in the document. While a new one is calculated, the last one stays with its old key. */
export function useRooms(doc: RoomDoc, ready: boolean): Solved[] {
  const [found, setFound] = useState<Solved[]>([]), keys = doc.rooms.map(keyOf);
  useEffect(() => {
    if (!ready) return; const c = new AbortController(), t = setTimeout(() => doc.rooms.forEach((r, i) => { const start = performance.now(), put = (s: Solved) => { if (!c.signal.aborted) setFound(all => { const next = all.slice(0, doc.rooms.length); next[i] = s; return next; }); };
      ask<Report>('room', toProblem(r, true), c.signal).then(report => put({ key: keyOf(r), report, ms: performance.now() - start }), e => { if (!isAbort(e)) put({ key: keyOf(r), ms: 0, error: (e as Error).message }); }); }), 60); return () => { clearTimeout(t); c.abort(); };
  }, [keys.join(), ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}
interface TableProps { doc: RoomDoc; days: (Solved | undefined)[]; names: string[] }
const EMPTY = 'The rooms are not calculated yet.';
export function Both({ doc, days, names }: TableProps) {
  const list = doc.rooms.map((r, i) => { const v = days[i]?.report; return v ? { r, v, day: summary(v), iso: isoName(r) } : null; }); if (list.every(l => !l)) return <p className="wb-note">{days.find(d => d?.error)?.error ?? EMPTY}</p>;
  const keeps = (r: Room, v: Report, side: 'ceiling' | 'floor') => { const s = v.surfaces.find(s => s.side === side && !s.window); return s?.places ? stored(s, layersOf(r, side)) : NaN; }, row = (name: string, f: (d: { r: Room; v: Report; day: Day; iso?: string }) => string) => <tr key={name}><th scope="row">{name}</th>{list.map((l, i) => <td key={i}>{l ? f(l) : '–'}</td>)}</tr>, [a, b] = list;
  return <div className="wb-stack"><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Felt temperature</th>{names.map((n, i) => <th key={i} scope="col"><i className={`wb-key wb-slot-${1 - i}`} /> {n}</th>)}</tr></thead><tbody>
    {row('Highest', l => `${degrees(l.day.high)} at ${hour(l.day.when)}`)}{row('Average', l => degrees(l.day.mean))}{row('Lowest', l => degrees(l.day.low))}{row(`Warmer than ${WARM} °C`, l => `${plain(+l.day.warm.toFixed(1))} h a day`)}{row('Heat the ceiling takes in and gives back', l => `${keeps(l.r, l.v, 'ceiling').toFixed(1)} kWh`)}{row('The same for the floor', l => `${keeps(l.r, l.v, 'floor').toFixed(1)} kWh`)}{row('Room of ISO 13791', l => l.iso ?? 'None')}</tbody></table></div>
    {a && b && <p className="wb-verdict">At its hottest, {a.day.high > b.day.high ? 'the first' : 'the second'} room is {Math.abs(a.day.high - b.day.high).toFixed(1)} °C warmer. The averages differ by {Math.abs(a.day.mean - b.day.mean).toFixed(1)} °C.</p>}<p className="wb-verdict">The felt temperature lies halfway between that of the air and the average of all surfaces.</p></div>;
}
let eighteen: Promise<Record<string, Day>> | undefined;
/** All rooms of the standard, calculated in this browser when somebody opens the table. */
export function Eighteen({ onOpen }: { onOpen: (id: string) => void }) {
  const [days, setDays] = useState<Record<string, Day>>({}), [error, setError] = useState(''); useEffect(() => { let here = true; eighteen ??= Promise.all(ROOMS.map(async id => [id, summary(await ask<Report>('room', toProblem(isoRoom(id))))] as const)).then(Object.fromEntries); eighteen.then(d => { if (here) setDays(d); }, e => { eighteen = undefined; if (here) setError((e as Error).message); }); return () => { here = false; }; }, []);
  const list = Object.entries(days).map(([id, d]) => ({ id, d, off: against(d, id) })), all = list.flatMap(l => l.off.map(Math.abs)); if (error) return <p className="wb-note" role="alert">{error}</p>; if (!list.length) return <p className="wb-note" role="status">Calculating eighteen rooms…</p>;
  return <div className="wb-stack"><p className="wb-verdict">{all.filter(v => v <= LIMIT).length} of 54 values lie within {LIMIT} °C of the published ones. On average they differ by {(all.reduce((s, v) => s + v, 0) / all.length).toFixed(2)} °C. Choose a room to open it.</p><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Room</th><th scope="col">Highest</th><th scope="col">Average</th><th scope="col">Lowest</th></tr></thead><tbody>{list.map(({ id, d, off }) => <tr key={id}><th scope="row"><button type="button" className="wb-action" onClick={() => onOpen(id)}>{id}</button></th>{[d.high, d.mean, d.low].map((v, i) => <td key={i}>{v.toFixed(1)} <small className={Math.abs(off[i]) > LIMIT ? 'wb-room-off' : undefined}>({signed(off[i])})</small></td>)}</tr>)}</tbody></table></div><p className="wb-verdict">In °C. In brackets: the difference from the reference values of ISO 13791, as published in the test report of the program Tas.</p></div>;
}
export function Counted({ doc, days, names }: TableProps) {
  const cell = (f: (r: Report, i: number) => string) => doc.rooms.map((_, i) => <td key={i}>{days[i]?.report ? f(days[i]!.report!, i) : '–'}</td>);
  return <div className="wb-stack"><div className="wb-scroll"><table className="wb-t"><thead><tr><th scope="col">Method: cells in the walls</th>{names.map((n, i) => <th key={i} scope="col">{n}</th>)}</tr></thead><tbody><tr><th scope="row">Points in walls and glass</th>{cell(r => String(r.cells))}</tr><tr><th scope="row">Steps in a day</th>{cell(r => `${r.times.length}, each 10 min`)}</tr><tr><th scope="row">Rounds until the day repeats</th>{cell(r => String(r.rounds))}</tr><tr><th scope="row">Time in this browser</th>{cell((_, i) => `${Math.max(1, Math.round(days[i]!.ms))} ms`)}</tr><tr><th scope="row">Average, balance of a day by hand</th>{doc.rooms.map((r, i) => <td key={i}>{degrees(balance(r))}</td>)}</tr></tbody></table></div>
    <p className="wb-verdict">The balance by hand takes the room as equally warm all day. It gives no highest temperature, and with a window open only at night it is about 1.5 to 2.5 °C too low.</p></div>;
}
