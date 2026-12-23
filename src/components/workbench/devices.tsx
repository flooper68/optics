/** Results for whole devices: the modes of a laser and the current of a solar cell. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { SPECTRA, SUN, absorbed, current, photons, type ModeReply, type Spectrum } from '../../lib/workbench/devices';
import { getMethod, settingsFor } from '../../lib/workbench/methods';
import { isSolid, problems, toScene, type Doc, type Structure } from '../../lib/workbench/model';
import { paint, type Picture } from '../../lib/workbench/view';
import { LineChart, format, plain, useLightTheme } from './charts';
import { Num, Pick, Segments } from './controls';
import { useAnswer, useBatch } from './hooks';

const Notice = ({ children }: { children: string }) => <p className="wb-warn" role="status">{children}</p>;
const names = (s: Structure) => s.materials.filter(m => s.layers.some(l => l.material === m.id || l.shapes.some(q => q.material === m.id)));
/** Only a part that absorbs can turn light into a current. */
export const canAbsorb = (s: Structure) => s.materials.some(m => (s.substrate === m.id || names(s).includes(m)) && (m.model.kind === 'constant' ? m.model.k > 0 : m.model.kind !== 'sellmeier'));
/** The thinnest part that holds light in a laser is its quantum well. */
const well = (s: Structure) => { const l = s.layers.filter(v => v.thickness > 0).reduce((a, b) => b.thickness < a.thickness ? b : a, s.layers[0]); return l ? l.shapes[0]?.material ?? l.material : ''; };

/** |E|² on a plane through the axis. The core gives one side of it. */
function ModePicture({ field: f }: { field: NonNullable<ModeReply['field']> }) {
  const ref = useRef<HTMLCanvasElement>(null), light = useLightTheme();
  useEffect(() => {
    const nx = 2 * f.nr, data = new Float32Array(2 * nx * f.nz); for (let z = 0; z < f.nz; z++) for (let r = 0; r < f.nr; r++) for (const x of [f.nr + r, f.nr - 1 - r]) data[2 * (z * nx + x)] = f.values[z * f.nr + r];
    const p: Picture = { info: { nx, nz: f.nz, x0: -f.radius, x1: f.radius, z0: 0, z1: f.height }, data }; paint(ref.current!, p, undefined, 'abs', 1, light, 0, 0, 0);
  }, [f, light]);
  return <figure className="wb-mode"><canvas ref={ref} role="img" style={{ aspectRatio: `${2 * f.radius} / ${f.height}` }} aria-label="Intensity of the mode on a plane through the axis" /><figcaption>|E|² on a plane through the axis, {(2 * f.radius / 1000).toFixed(1)} µm wide and {(f.height / 1000).toFixed(1)} µm deep</figcaption></figure>;
}

export function Modes({ structure: s, height }: { structure: Structure; height: number }) {
  const round = s.kind === 'body', wide = round ? 0.005 : 0.1, [range, setRange] = useState<[number, number] | null>(null), [order, setOrder] = useState(1), [chosen, setChosen] = useState<string | null>(null), [row, setRow] = useState(0);
  const [from, to] = range ?? [s.wavelength * (1 - wide), s.wavelength * (1 + wide)].map(v => Number(v.toFixed(1))), used = names(s), gain = chosen !== null && (chosen === '' || used.some(m => m.id === chosen)) ? chosen : well(s), bad = problems(s)[0] ?? (to > from ? null : 'The range ends before it starts.');
  const ask = { scene: toScene(s), gain: gain || undefined, order: round ? order : 1, from, to, count: 3 }, { data, error, busy } = useAnswer<ModeReply>('cavity', bad ? null : ask, 400);
  const modes = data?.modes ?? [], at = modes[Math.min(row, modes.length - 1)], w = at?.wavelength, near = w ? w * 1e-5 : 0;
  const seen = useAnswer<ModeReply>('cavity', bad || busy || !w ? null : { ...ask, gain: undefined, from: w - near, to: w + near, count: 1, field: [round ? 60 : 4, 480] }, 0), field = seen.data?.field;
  const depth = useMemo(() => field ? Array.from({ length: field.nz }, (_, i) => ({ x: field.height * (i + 0.5) / field.nz, y: Math.max(...field.values.slice(i * field.nr, (i + 1) * field.nr)) })) : [], [field]);
  return <div className="wb-stack"><div className="wb-bar"><Num label="From" unit="nm" width={56} value={from} min={1} step={1} onChange={v => setRange([v, to])} /><Num label="To" unit="nm" width={56} value={to} min={1} step={1} onChange={v => setRange([from, v])} />{round && <Num label="Turns" hint="How often the field turns on the way around the axis. The main mode of a laser has 1." width={24} value={order} min={0} max={12} onChange={v => setOrder(Math.round(v))} />}<Pick label="Gain in" value={gain} onChange={setChosen}><option value="">No gain</option>{used.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</Pick></div>
    {bad || error ? <Notice>{bad || error}</Notice> : !data ? <p className="wb-empty">{`Looking for modes…${round ? ' A whole laser takes about ten seconds.' : ''}`}</p> : <div data-stale={busy ? '' : undefined} className="wb-stack">
      {modes.length > 0 && <div className="wb-scroll"><table className="wb-t"><thead><tr><th>Mode, nm</th><th title="Wavelength over line width">Quality Q</th><th>Light lives for</th>{gain && <><th title="Gain of the material at which the light no longer decays">Threshold gain</th><th>Lases at, nm</th></>}</tr></thead><tbody>{modes.map((m, i) => <tr key={i}><th scope="row"><button type="button" className="wb-link" aria-pressed={m === at} onClick={() => setRow(i)}>{m.wavelength.toFixed(3)}</button></th><td>{plain(Math.round(m.q))}</td><td>{plain(m.q * m.wavelength / (2 * Math.PI * 299792.458))} ps</td>{gain && <><td>{m.threshold ? `${plain(Math.round(m.threshold.gain))} cm⁻¹` : 'Not found'}</td><td>{m.threshold ? m.threshold.wavelength.toFixed(3) : '–'}</td></>}</tr>)}</tbody></table></div>}
      {data.notes.map(n => <p key={n}>{n}</p>)}
      {at && (field ? <div className="wb-pair" data-stale={seen.busy ? '' : undefined}>{round && <ModePicture field={field} />}<LineChart title={`|E|² with depth, mode at ${at.wavelength.toFixed(2)} nm`} xLabel="Depth (nm)" yLabel="" height={height} table={false} series={[{ name: '|E|²', slot: 0, points: depth }]} /></div> : <p className="wb-empty">{seen.error || 'Calculating the field…'}</p>)}
      <p>{!round && s.theta !== 0 ? 'These modes run straight up and down; the angle of the light is not used. ' : ''}Light in a mode stays without any light from outside, and decays as it leaks out or is absorbed. Threshold gain is what one material has to give so that it stops decaying. Heat, current and output power are not modelled.</p></div>}</div>;
}

type Point = { w: number; pol: 0 | 1 };
export function Sunlight({ doc, height }: { doc: Doc; height: number }) {
  const s = doc.structure, limits = names(s).reduce<[number, number]>(([a, b], m) => m.range ? [Math.max(a, m.range[0]), Math.min(b, m.range[1])] : [a, b], [SUN.from, 1100]);
  const [range, setRange] = useState<[number, number] | null>(null), [step, setStep] = useState(10), [spectrum, setSpectrum] = useState<Spectrum>('global'), batch = useBatch<Point>(), [asked, setAsked] = useState('');
  const [from, to] = range ?? limits, method = getMethod(doc.reference, s.kind)!, run = doc.runs.find(r => r.method === doc.reference), n = Math.max(1, Math.min(400, Math.round((to - from) / step))), list = Array.from({ length: n + 1 }, (_, i) => Number((from + (to - from) * i / n).toFixed(3)));
  // Sunlight has no polarization, so two directions are averaged.
  const jobs = list.flatMap(w => ([0, 1] as const).map(pol => ({ key: { w, pol }, at: { ...s, wavelength: w, circular: undefined, ...(isSolid(s.kind) ? { psi: pol * 90 } : { polarization: pol ? 'TM' as const : 'TE' as const }) } }))), bad = !(to > from) ? 'The range ends before it starts.' : from < SUN.from || to > SUN.to ? `The spectrum is stored from ${SUN.from} to ${SUN.to} nm.` : problems(jobs[0].at)[0] ?? problems(jobs.at(-1)!.at)[0];
  const inputs = bad ? [] : jobs.map(j => ({ key: j.key, input: { scene: toScene(j.at), method: method.id, settings: settingsFor(method, s.kind, run?.settings) } })), key = JSON.stringify([inputs[0]?.input, from, to, step]), stale = asked !== key, failed = batch.data.find(d => d.error)?.error;
  const share = useMemo(() => { const m = new Map<number, number[]>(); for (const d of batch.data) if (d.solved) m.set(d.key.w, [...(m.get(d.key.w) ?? []), absorbed(d.solved.outcome)]); return [...m].filter(v => v[1].length === 2).map(([w, v]): [number, number] => [w, (v[0] + v[1]) / 2]).sort((a, b) => a[0] - b[0]); }, [batch.data]);
  const back = useMemo(() => { const m = new Map<number, number>(); for (const d of batch.data) if (d.solved) m.set(d.key.w, (m.get(d.key.w) ?? 0) + (d.solved.outcome.reflected ?? 0) / 2); return [...m].sort((a, b) => a[0] - b[0]); }, [batch.data]);
  const done = batch.left === 0 && share.length > 1 && !failed, all = done ? current([[share[0][0], 1], [share.at(-1)![0], 1]], spectrum) : 0, got = done ? current(share, spectrum) : 0, lost = done ? current(back, spectrum) : 0;
  return <div className="wb-stack"><div className="wb-bar"><Num label="From" unit="nm" width={48} value={from} min={SUN.from} max={SUN.to} step={10} onChange={v => setRange([v, to])} /><Num label="To" unit="nm" width={48} value={to} min={SUN.from} max={SUN.to} step={10} onChange={v => setRange([from, v])} /><Num label="Step" unit="nm" width={32} value={step} min={1} max={50} onChange={setStep} /><Segments label="Sunlight" value={spectrum} options={SPECTRA.map(v => ({ value: v.id, label: v.name }))} onChange={setSpectrum} />
      <button type="button" className="wb-primary" disabled={!!bad || batch.left > 0} onClick={() => { setAsked(key); batch.start(inputs); }}>Calculate</button>{batch.left > 0 && <span className="wb-progress" role="status"><progress max={batch.total} value={batch.total - batch.left} aria-label="Calculations done" />{batch.total - batch.left} of {batch.total}<button type="button" className="wb-action" onClick={batch.stop}>Stop</button></span>}</div>
    {bad || failed ? <Notice>{(bad || failed)!}</Notice> : share.length < 2 ? <p>Gives the current of a solar cell that turns every absorbed photon into one electron. Absorption is calculated with {method.name} at {list.length} wavelengths and weighted with the standard spectrum of sunlight.</p> : <div className="wb-stack" data-stale={stale ? '' : undefined}>
      {done && <><p className="wb-verdict">{format(got, 2)} mA/cm² of {format(all, 2)} mA/cm², {(100 * got / all).toFixed(1)} % of the photons between {plain(share[0][0])} and {plain(share.at(-1)![0])} nm.</p>
        <div className="wb-scroll"><table className="wb-t"><thead><tr><th>Photons</th><th>Current, mA/cm²</th><th>Share</th></tr></thead><tbody>{([['Absorbed', got], ['Reflected', lost], ['Transmitted', all - got - lost]] as const).map(([name, v]) => <tr key={name}><th scope="row">{name}</th><td>{format(Math.max(0, v), 2)}</td><td>{(100 * Math.max(0, v) / all).toFixed(1)} %</td></tr>)}</tbody></table></div></>}
      <LineChart title="Current per nm of the spectrum, µA/cm²" xLabel="Wavelength (nm)" yLabel="" height={height} table={false} series={[{ name: 'All photons', slot: 1, points: share.map(([x]) => ({ x, y: 1000 * photons(x, spectrum) })) }, { name: 'Absorbed', slot: 0, points: share.map(([x, a]) => ({ x, y: 1000 * a * photons(x, spectrum) })) }]} />
      <p>Every part that absorbs is counted, metals too. Real cells lose some electrons on the way to the contacts.</p></div>}</div>;
}
