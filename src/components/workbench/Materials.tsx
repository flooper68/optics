/** Materials workspace: optical constants of one material against wavelength or photon energy, and a check of its causality. */
import { useMemo } from 'react';
import { selectionName } from '../../lib/workbench/edit';
import { EV_NM, type Causality, type Material, type Selection, type Structure } from '../../lib/workbench/model';
import { LineChart, format, plain, type Series } from './charts';
import { Num, Pick, Segments } from './controls';
import { useAnswer, useSize } from './hooks';
import { Glyph } from './icons';
import { LIBRARY, type LibraryEntry } from './library';

type Shown = { name: string; model: Material['model']; range?: [number, number]; entry?: LibraryEntry; inStructure: boolean };
/** What the workspace shows. `from` and `to` belong to the chosen axis; without them the range follows the material. */
export type Look = { show: 'index' | 'epsilon' | 'causality'; axis: 'wavelength' | 'energy'; against?: string; from?: number; to?: number; /** Window of the causality check in eV. */ window?: [number, number]; intervals: number; /** Share of the model's absorption supplied outside the window. */ tails: number | null };
export const LOOK: Look = { show: 'index', axis: 'wavelength', intervals: 512, tails: null };
type Values = ([number, number] | null)[];
const POINTS = 401, round = (v: number) => Number(v.toPrecision(4));

/** The natural range of a material on either axis. */
function natural({ model: m, range }: Shown, axis: Look['axis'], wavelength: number): [number, number] {
  const lo = range?.[0] ?? 1, hi = range?.[1] ?? 1e7; if (axis === 'wavelength') { const from = Math.max(lo, Math.min(300, wavelength * 0.6)); return [from, Math.max(from * 1.1, Math.min(hi, Math.max(1200, wavelength * 1.5)))]; }
  const top = m.kind === 'oscillator' ? Math.max(5, ...m.terms.map(t => t.omega0 ? 2 * t.omega0 : 1.2 * Math.sqrt(t.strength / m.epsilonInfinity))) : 5; const from = Math.max(EV_NM / hi, m.kind === 'oscillator' && m.terms.some(t => !t.omega0) ? 0.5 : 0.1); return [from, Math.max(from * 1.1, Math.min(EV_NM / lo, top))];
}
export function MaterialsView({ structure: s, shown, index, target, region, look, onLook, onUse, onAdd }: { structure: Structure; shown: Shown; index?: [number, number] | null; /** The part last worked on. */ target: Selection | null; region?: { from: number; to: number }; look: Look; onLook: (l: Look) => void; onUse: () => void; onAdd: () => void }) {
  const [ref, size] = useSize<HTMLDivElement>(900, 440), set = (patch: Partial<Look>) => onLook({ ...look, ...patch }), energy = look.axis === 'energy', auto = natural(shown, look.axis, s.wavelength), from = Math.max(1e-3, look.from ?? auto[0]), to = Math.max(from * 1.01, look.to ?? auto[1]), check = look.show === 'causality', model = shown.model;
  const others = [...s.materials.filter(m => m.name !== shown.name).map(m => ({ id: m.id, name: m.name, model: m.model })), ...LIBRARY.filter(m => m.name !== shown.name && !s.materials.some(q => q.library === m.id))], against = others.find(m => m.id === look.against);
  const xs = useMemo(() => Array.from({ length: POINTS }, (_, i) => Number((from + (to - from) * i / (POINTS - 1)).toPrecision(7))), [from, to]), ws = useMemo(() => energy ? xs.map(x => EV_NM / x) : xs, [xs, energy]);
  const main = useAnswer<Values>('index', check ? null : { material: model, wavelengths: ws }, 60), second = useAnswer<Values>('index', check || !against ? null : { material: against.model, wavelengths: ws }, 60);
  const part = (v: Values | null, k: 0 | 1) => xs.map((x, i) => { const q = v?.length === xs.length ? v[i] : null; return { x, y: q === null ? null : look.show === 'index' ? q[k] : k ? 2 * q[0] * q[1] : q[0] ** 2 - q[1] ** 2 }; }), names = look.show === 'index' ? ['n', 'k'] : ['Re ε', 'Im ε'];
  const series: Series[] = [0, 1].flatMap(k => [{ name: names[k], slot: k, points: part(main.data, k as 0 | 1) }, ...(against ? [{ name: `${names[k]}, ${against.name}`, slot: k + 2, points: part(second.data, k as 0 | 1) }] : [])]);
  const terms = look.show === 'epsilon' && model.kind === 'oscillator' && model.terms.length > 1 ? model.terms : null, mark = energy ? EV_NM / s.wavelength : s.wavelength, room = Math.max(220, size.h - 76), sweep = region && { from: energy ? EV_NM / region.to : region.from, to: energy ? EV_NM / region.from : region.to, label: 'Sweep range' };
  return <div className="wb-material"><div className="wb-hd wb-wraps"><Glyph name="curve" /><h2>{shown.name}</h2>{shown.entry && <span className="wb-dim">Measured {plain(Number(shown.entry.range[0].toPrecision(3)))}–{plain(Math.round(shown.entry.range[1]))} nm</span>}<span className="wb-gap" />
      <span className="wb-dim">At {plain(s.wavelength)} nm</span><span className="wb-read"><i className="wb-key wb-slot-0" />n <b>{index ? format(index[0], 3) : '–'}</b></span><span className="wb-read"><i className="wb-key wb-slot-1" />k <b>{index ? format(index[1], 3) : '–'}</b></span>
      {target && <button type="button" className="wb-action" onClick={onUse}>Use for {selectionName(s, target)}</button>}{!shown.inStructure && <button type="button" className="wb-action" onClick={onAdd}>Add to structure</button>}</div>
    <div className="wb-hd wb-wraps wb-look"><Segments label="What the chart shows" value={look.show} options={[{ value: 'index', label: 'n and k' }, { value: 'epsilon', label: 'Permittivity' }, { value: 'causality', label: 'Kramers–Kronig' }]} onChange={show => set({ show })} />
      {!check && <><Segments label="Axis" value={look.axis} options={[{ value: 'wavelength', label: 'Wavelength' }, { value: 'energy', label: 'Photon energy' }]} onChange={axis => set({ axis, from: undefined, to: undefined })} /><Num label="From" width={40} value={round(from)} min={0.001} step={energy ? 0.1 : 50} onChange={v => set({ from: v })} /><Num label="to" width={40} unit={energy ? 'eV' : 'nm'} value={round(to)} min={0.001} step={energy ? 0.1 : 50} onChange={v => set({ to: v })} />
        <label className="wb-of">Compare with <select value={against?.id ?? ''} onChange={e => set({ against: e.target.value || undefined })}><option value="">nothing</option>{others.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label></>}
      {check && <Window shown={shown} look={look} set={set} />}</div>
    <div ref={ref} className="wb-material-body">{check ? <Check shown={shown} look={look} height={room} /> : main.error ? <p className="wb-warn" role="alert">{main.error}</p> : <div className={terms ? 'wb-pair' : undefined}><LineChart title={look.show === 'index' ? 'Index n and loss k' : 'Relative permittivity'} xLabel={energy ? 'Photon energy (eV)' : 'Wavelength (nm)'} yLabel="" height={room} table={false} mark={mark} region={sweep} series={series} />{terms && model.kind === 'oscillator' && <Terms model={model} xs={xs} ws={ws} height={room} energy={energy} mark={mark} />}</div>}</div>
    {index === null && <p className="wb-warn">No data at {plain(s.wavelength)} nm. Values are never extrapolated.</p>}{shown.entry && <p className="wb-source">{shown.entry.source}. <a href="/experiments/material-library/">Source and licence</a></p>}</div>;
}

/** What each oscillator alone adds to the absorption. */
function Terms({ model, xs, ws, height, energy, mark }: { model: Extract<Material['model'], { kind: 'oscillator' }>; xs: number[]; ws: number[]; height: number; energy: boolean; mark: number }) {
  const list = model.terms.slice(0, 8); return <LineChart title="Part of each oscillator in Im ε" xLabel={energy ? 'Photon energy (eV)' : 'Wavelength (nm)'} yLabel="" height={height} table={false} mark={mark} series={list.map((t, i) => ({ name: t.omega0 ? `${i + 1}: ${plain(t.omega0)} eV` : `${i + 1}: free electrons`, slot: i, points: xs.map((x, j) => { const w = EV_NM / ws[j], a = t.omega0 ** 2 - w * w, b = t.gamma * w; return { x, y: t.strength * b / (a * a + b * b) }; }) }))} />;
}

const windowOf = (shown: Shown, look: Look): [number, number] => { const hard: [number, number] = shown.range ? [EV_NM / shown.range[1] * (1 + 1e-9), EV_NM / shown.range[0] * (1 - 1e-9)] : [0, 1e4], [a, b] = look.window ?? (shown.range ? hard : [0.1, 8]); const from = Math.min(Math.max(a, hard[0]), hard[1]); return [from, Math.min(Math.max(b, from * 1.01 + 0.01), hard[1])]; };
function Window({ shown, look, set }: { shown: Shown; look: Look; set: (p: Partial<Look>) => void }) {
  const [a, b] = windowOf(shown, look), known = shown.model.kind === 'oscillator';
  return <><Num label="Absorption known from" width={40} value={round(a)} min={0} step={0.1} onChange={v => set({ window: [v, b] })} /><Num label="to" width={40} unit="eV" value={round(b)} min={0.01} step={0.1} onChange={v => set({ window: [a, v] })} />
    <label className="wb-of">Intervals <select value={look.intervals} onChange={e => set({ intervals: Number(e.target.value) })}>{[64, 128, 256, 512, 1024, 2048, 4096, 8192].map(n => <option key={n}>{n}</option>)}</select></label>{known && <><label className="wb-of">Outside <select value={look.tails === null ? 'zero' : 'model'} onChange={e => set({ tails: e.target.value === 'zero' ? null : 1 })}><option value="zero">assume none</option><option value="model">take it from the model</option></select></label>{look.tails !== null && <Num label="times" width={30} value={look.tails} min={0} max={2} step={0.1} onChange={tails => set({ tails })} />}</>}</>;
}
function Check({ shown, look, height }: { shown: Shown; look: Look; height: number }) {
  const [from, to] = windowOf(shown, look), m = shown.model, { data, error, busy } = useAnswer<Causality>('causality', { material: m, from, to, intervals: look.intervals, tails: m.kind === 'oscillator' ? look.tails : null }); if (error) return <p className="wb-warn" role="alert">{error}</p>; if (!data) return <p className="wb-empty">Calculating…</p>;
  const line = (y: number[]) => data.energy.map((x, i) => ({ x, y: y[i] })), empty = data.loss.every(v => v < 1e-9);
  return <div className="wb-stack" data-stale={busy ? '' : undefined}><LineChart title="Re ε from the absorption, and as it is" xLabel="Photon energy (eV)" yLabel="" height={height - 60} table={false} series={[{ name: 'From absorption', slot: 1, points: line(data.rebuilt) }, { name: 'Material', slot: 0, points: line(data.real) }]} />
    <p>Largest error in the middle of the window: <b>{format(data.worst[0], 3)}</b> at {plain(Number(data.worst[1].toPrecision(3)))} eV. Twice as many intervals change the result by {format(data.change, 3)}.{data.change > data.worst[0] / 4 && data.change > 1e-4 ? ' That is a large part of the error, so use more intervals.' : ''} {empty ? 'This material has no absorption in the window, so nothing can be rebuilt from it.' : m.kind === 'constant' ? 'A constant loss k at every frequency is not causal, so the two cannot agree.' : m.kind === 'tabulated-nk' ? 'Beyond the table nothing is known. Absorption there would shift the rebuilt curve.' : ''}</p></div>;
}
export type { Shown as ShownMaterial };
