/** Materials workspace: n and k against wavelength for one material. */
import { useEffect, useState } from 'react';
import { selectionName } from '../../lib/workbench/edit';
import { isAbort, refractiveIndex } from '../../lib/workbench/engine';
import type { Material, Selection, Structure } from '../../lib/workbench/model';
import { LineChart, format, plain } from './charts';
import { useSize } from './hooks';
import { Glyph } from './icons';
import type { LibraryEntry } from './library';

type Shown = { name: string; model: Material['model']; range?: [number, number]; entry?: LibraryEntry; inStructure: boolean };
export function MaterialsView({ structure: s, shown, index, target, region, onUse, onAdd }: { structure: Structure; shown: Shown; index?: [number, number] | null; /** The part last worked on. */ target: Selection | null; region?: { from: number; to: number }; onUse: () => void; onAdd: () => void }) {
  const [ref, size] = useSize<HTMLDivElement>(900, 440), [data, setData] = useState<{ x: number; n: number | null; k: number | null }[]>([]), [error, setError] = useState(''); const lo = shown.range?.[0] ?? 1, hi = shown.range?.[1] ?? 1e7, from = Math.max(lo, Math.min(300, s.wavelength * 0.6)), to = Math.max(from * 1.1, Math.min(hi, Math.max(1200, s.wavelength * 1.5))), key = JSON.stringify(shown.model);
  useEffect(() => { const c = new AbortController(), xs = Array.from({ length: 181 }, (_, i) => Number((from + (to - from) * i / 180).toFixed(2))); refractiveIndex(JSON.parse(key), xs, c.signal).then(r => { setError(''); setData(xs.map((x, i) => ({ x, n: r[i]?.[0] ?? null, k: r[i]?.[1] ?? null }))); }, e => { if (!isAbort(e)) setError((e as Error).message); }); return () => c.abort(); }, [key, from, to]);
  return <div className="wb-material"><div className="wb-hd wb-wraps"><Glyph name="curve" /><h2>{shown.name}</h2>{shown.entry && <span className="wb-dim">Measured {plain(Number(shown.entry.range[0].toPrecision(3)))}–{plain(Math.round(shown.entry.range[1]))} nm</span>}<span className="wb-gap" />
      <span className="wb-dim">At {plain(s.wavelength)} nm</span><span className="wb-read"><i className="wb-key wb-slot-0" />n <b>{index ? format(index[0], 3) : '–'}</b></span><span className="wb-read"><i className="wb-key wb-slot-1" />k <b>{index ? format(index[1], 3) : '–'}</b></span>
      {target && <button type="button" className="wb-action" onClick={onUse}>Use for {selectionName(s, target)}</button>}{!shown.inStructure && <button type="button" className="wb-action" onClick={onAdd}>Add to structure</button>}</div>
    <div ref={ref} className="wb-material-body">{error ? <p className="wb-warn" role="alert">{error}</p> : <LineChart title="Index n and loss k" xLabel="Wavelength (nm)" yLabel="" height={Math.max(220, size.h - 76)} table={false} mark={s.wavelength} region={region && { ...region, label: 'Sweep range' }} series={[{ name: 'n', slot: 0, points: data.map(d => ({ x: d.x, y: d.n })) }, { name: 'k', slot: 1, points: data.map(d => ({ x: d.x, y: d.k })) }]} />}</div>
    {index === null && <p className="wb-warn">No data at {plain(s.wavelength)} nm. Values are never extrapolated.</p>}{shown.entry && <p className="wb-source">{shown.entry.source}. <a href="/experiments/material-library/">Source and licence</a></p>}</div>;
}
export type { Shown as ShownMaterial };
