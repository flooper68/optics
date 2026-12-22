import Select from './ui/Select';
import RCWAOrderMap from './RCWAOrderMap';
import RCWADerivedVolumeView from './RCWADerivedVolumeView';
import type { VolumeRequest } from '../lib/rcwa-derived-volume.worker';
import RCWAIncoherentIntro from './RCWAIncoherentIntro';
import RCWAIncoherent3DView from './RCWAIncoherent3DView';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { DEFAULT_INCOHERENT, type IncoherentSettings, type IncoherentResult, type Powers } from '../lib/rcwa-incoherent';
import { editorReducer, initialEditorHistory } from '../lib/rcwa-editor-state';
import { opticsResearch } from '../data/optics-research';
import { thesisGuide } from '../data/rcwa-thesis-guide';
import '../styles/rcwa.css';
import '../styles/rcwa-incoherent.css';

type Model = 'coherent' | 'averaged' | 'incoherent';
type Point = { wavelength: number; error?: string } & Partial<Record<Model, Powers>>;
const models: { key: Model; label: string; color: string }[] = [
  { key: 'coherent', label: 'Coherent model', color: '#82aaff' },
  { key: 'averaged', label: 'Thickness-averaged model', color: '#c792ea' },
  { key: 'incoherent', label: 'Incoherent model', color: '#7fdbca' },
];
const pct = (v: number) => `${(100 * v).toFixed(2)}%`;
const presets: { name: string; description: string; settings: Partial<IncoherentSettings> }[] = [
  { name: 'CCL · 740 lines/mm', description: 'Original CCL_grid_520_90_740 notebook: 530 nm relief, 50 µm substrate, 50% fill, 6° incidence. Uses the original CCL substrate permittivity table.', settings: {} },
  { name: 'CCL · 840 lines/mm', description: 'Original 840 lines/mm specimen geometry with the same tabulated substrate dispersion, 530 nm relief and 50 µm substrate.', settings: { period: 1000000 / 840, angle: 7 } },
  { name: 'CCL · 948 lines/mm', description: 'Original 948 lines/mm specimen geometry: 530 nm relief on 50 µm substrate, illuminated at 6°. All materials retain their wavelength dependence.', settings: { period: 1000000 / 948 } },
  { name: 'Coated relief', description: 'Three-slice relief-coating geometry from the original notebook, evaluated with the CCL coating spectrum. This parameter combination is not fitted to a measured specimen.', settings: { coatingThickness: 20, spacerThickness: 2000, thicknessSpread: 100 } },
];
export default function RCWAIncoherentPlayground() {
  const [history, dispatch] = useReducer(editorReducer, undefined, initialEditorHistory);
  const s = history.present;
  const [preset, setPreset] = useState(0), [result, setResult] = useState<IncoherentResult | null>(null);
  const [points, setPoints] = useState<Point[]>([]), [error, setError] = useState(''), [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(true), [samples, setSamples] = useState(161);
  const [orderModel,setOrderModel]=useState<Model>('averaged');
  const [quantity, setQuantity] = useState<'r' | 't' | 'a'>('r'), [order, setOrder] = useState('total');
  const [range, setRange] = useState({ start: 450, end: 1000 });
  const worker = useRef<Worker | null>(null);
  const edit = (patch: Partial<IncoherentSettings>) => { dispatch({ type: 'patch', patch, time: Date.now() }); setPreset(-1); if ('harmonics' in patch) setOrder('total'); };
  const reset = () => { dispatch({ type: 'replace', settings: { ...DEFAULT_INCOHERENT } }); setPreset(0); setRange({ start: 450, end: 1000 }); setSamples(161); setOrder('total'); };
  useEffect(() => {
    setBusy(true); setError(''); setResult(null); setPoints([]); setProgress(0);
    const timeout = setTimeout(() => {
      const w = new Worker(new URL('../lib/rcwa-incoherent.worker.ts', import.meta.url), { type: 'module' }); worker.current = w;
      w.onmessage = ({ data }) => {
        if (data.type === 'point') setResult(data.result);
        if (data.type === 'progress') setProgress(data.progress);
        if (data.type === 'spectrum') { setPoints(data.points); setBusy(false); w.terminate(); }
        if (data.type === 'error') { setError(data.error); setBusy(false); w.terminate(); }
      };
      w.onerror = () => { setError('The calculation worker stopped. Change a setting to retry.'); setBusy(false); w.terminate(); };
      w.postMessage({ settings: s, ...range, samples });
    }, 220);
    return () => { clearTimeout(timeout); worker.current?.terminate(); };
  }, [s, samples, range]);
  const selected = (p: Powers) => quantity === 'a' ? p.absorption : order === 'total' ? (quantity === 'r' ? p.reflection : p.transmission) : p[quantity][Number(order) + s.harmonics] ?? 0;
  const yMax = Math.max(.05, Math.ceil(Math.max(0, ...points.flatMap(p => models.map(m => p[m.key] ? selected(p[m.key]!) : 0))) * 20) / 20);
  const plotPath = (model: Model) => {
    let pen = false;
    return points.map(p => { if (!p[model]) { pen = false; return ''; } const v = selected(p[model]!); const part = `${pen ? 'L' : 'M'}${60 + (p.wavelength - range.start) / (range.end - range.start) * 630},${265 - v / yMax * 230}`; pen = true; return part; }).join(' ');
  };
  const volumeRequest=useMemo<VolumeRequest|null>(()=>result?{kind:'stack',result}:null,[result]);
  const exportCsv = () => {
    const { ridgeIndex, grooveIndex, spacerIndex, ...exportSettings } = s;
    const rows = [`# settings=${JSON.stringify(exportSettings)}`, `# spectrum=${JSON.stringify({ ...range, samples })}`, 'wavelength_nm,order,coherent_R,coherent_T,averaged_R,averaged_T,incoherent_R,incoherent_T,coherent_A_total,averaged_A_total,incoherent_A_total,status'];
    for (const p of points) {
      if (p.error) { rows.push(`${p.wavelength},,,,,,,,,,,"${p.error.replaceAll('"', '""')}"`); continue; }
      for (let i = 0; i < 2 * s.harmonics + 1; i++) rows.push([p.wavelength, i - s.harmonics, ...(['coherent', 'averaged', 'incoherent'] as Model[]).flatMap(m => [p[m]!.r[i], p[m]!.t[i]]), ...(['coherent', 'averaged', 'incoherent'] as Model[]).map(m => p[m]!.absorption), 'ok'].join(','));
    }
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'rcwa-incoherent-spectrum.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className="rcwa-lab incoh-lab">
    <header className="rcwa-intro solver-intro"><p className="rcwa-eyebrow">MASTER’S THESIS · INTERACTIVE NUMERICAL MODEL</p><h1>Coherence in periodic multilayers</h1><p>This application presents numerical models from my master’s thesis, <a href={opticsResearch.thesis.pdfUrl} target="_blank" rel="noreferrer">{opticsResearch.thesis.title}</a>, completed at {opticsResearch.thesis.institution} in {opticsResearch.thesis.year} under the supervision of Kamil Postava. Author: {opticsResearch.thesis.author}.</p><p>The thesis investigates optical propagation in periodically structured media. A grating couples incident light into diffraction orders, while reflection at a finite substrate’s rear interface produces additional interactions with the grating. The phase correlations of these contributions affect the reflected and transmitted powers.</p><p>This solver focuses on <a href={thesisGuide.overview.url} target="_blank" rel="noreferrer">chapter 4: propagation of incoherent light in layered media</a>. The editor defines the layer geometry and material assignments. The solver compares coherent scattering, thickness-averaged powers, and incoherent partial-wave summation. The model assumptions and observables are defined below.</p><div className="solver-thesis-links"><a href={opticsResearch.thesis.pdfUrl} target="_blank" rel="noreferrer">Complete thesis PDF ↗</a><a href={thesisGuide.overview.url} target="_blank" rel="noreferrer">Chapter 4: incoherent propagation ↗</a><a href={opticsResearch.thesis.recordUrl} target="_blank" rel="noreferrer">University record ↗</a><a href="#optics-research">Bibliographic references ↓</a></div><p className="solver-thesis-scope">The browser implementation uses example geometries and dispersion tables from my companion Python notebooks. Its scope is isotropic 1D gratings with transparent thick layers. The treatment of symmetric-order correlations incorporates the formulation in our co-authored <a href={opticsResearch.article.recordUrl} target="_blank" rel="noreferrer">2024 Optics Express paper</a>; the thesis’s active-layer and more general polarization models are covered in the full text.</p></header>
    <details className="rcwa-panel incoh-setup"><summary>Model geometry, coherence assumptions, and observables</summary><RCWAIncoherentIntro /></details>
    <RCWAIncoherent3DView settings={s} onChange={edit} presets={presets} preset={preset}
      onPreset={i => { if(i < 0) return; dispatch({ type: 'replace', settings: { ...DEFAULT_INCOHERENT, ...presets[i].settings } }); setPreset(i); setOrder('total'); }}
      onReset={reset} onUndo={() => { dispatch({ type: 'undo' }); setPreset(-1); setOrder('total'); }} onRedo={() => { dispatch({ type: 'redo' }); setPreset(-1); setOrder('total'); }}
      canUndo={history.past.length > 0} canRedo={history.future.length > 0} busy={busy} progress={progress} error={error} range={range} samples={samples} onRange={setRange} onSamples={setSamples}/>
    <section className="solver-results" id="solver-results" aria-label="Solver results">
      <div className="solver-results-heading"><div><p className="rcwa-eyebrow">COMPUTED RESPONSE</p><h2>Results</h2><p>At {s.wavelength} nm · {s.angle}° incidence · {s.polarization}. Geometry and material parameters are specified in the editor.</p></div><a href="#incoherent-structure">Back to editor ↑</a></div>
      <div className="rcwa-results">
        <RCWADerivedVolumeView request={volumeRequest} polarization={s.polarization} polarizations={[{value:'TE',label:'TE'},{value:'TM',label:'TM'}]} onPolarization={value=>edit({polarization:value as IncoherentSettings['polarization']})}/>

        <section className="rcwa-panel"><div className="rcwa-panel-heading"><h2>Power summary</h2><span role="status" className={`rcwa-status ${busy ? 'is-busy' : ''}`}>{busy ? `Calculating ${Math.round(progress * 100)}%` : error ? 'Setting needs attention' : 'Calculation complete'}</span></div>

          {error && <p className="rcwa-error" role="alert">{error}</p>}
          <p className="solver-citation">The coherence models are described in <a href={thesisGuide.coherence.url} target="_blank" rel="noreferrer">thesis §4.3</a> and <a href={thesisGuide.averaging.url} target="_blank" rel="noreferrer">§4.5.2</a>.</p><div className="incoh-metrics">{models.map(m => <div key={m.key} style={{ '--model-color': m.color } as React.CSSProperties}><h3>{m.label}</h3><strong>{result ? pct(result[m.key].reflection) : '—'}</strong><span>reflectance R</span><p>{result ? pct(result[m.key].transmission) : '—'} transmittance T</p><small>{result ? pct(Math.abs(result[m.key].absorption) < 1e-10 ? 0 : result[m.key].absorption) : '—'} absorptance A = 1 − R − T</small></div>)}</div>
          {result?.warnings.map(w => <p className="rcwa-warning" key={w}>{w}</p>)}
        </section>
        <section className="rcwa-panel"><div className="rcwa-panel-heading"><h2>Spectral response</h2><button onClick={exportCsv} disabled={busy || !points.length}>Download CSV</button></div>
          <div className="incoh-chart-controls"><label>Power<Select aria-label="Spectrum power" value={quantity} onChange={e => setQuantity(e.target.value as 'r' | 't' | 'a')}><option value="r">Reflectance</option><option value="t">Transmittance</option><option value="a">Absorptance · total</option></Select></label><label>Diffraction order<Select aria-label="Spectrum diffraction order" disabled={quantity === 'a'} value={order} onChange={e => setOrder(e.target.value)}><option value="total">All orders · total</option>{Array.from({ length: 2 * s.harmonics + 1 }, (_, i) => i - s.harmonics).map(i => <option key={i} value={i}>m = {i}{i === 0 ? ' · specular' : ''}</option>)}</Select></label></div>
          <div className="incoh-chart"><svg viewBox="0 0 720 310" role="img" aria-label={`${quantity === 'r' ? 'Reflectance' : quantity === 't' ? 'Transmittance' : 'Absorptance'} versus wavelength for coherent, thickness-averaged and incoherent models`}>
            {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1="60" x2="690" y1={265 - v * 230} y2={265 - v * 230} stroke="currentColor" opacity=".15" /><text x="49" y={269 - v * 230} textAnchor="end">{Math.round(v * yMax * 100)}%</text></g>)}
            {[0, 1, 2, 3, 4, 5].map(i => <text key={i} x={60 + i * 126} y="288" textAnchor="middle">{Math.round(range.start + (range.end - range.start) * i / 5)}</text>)}<text x="375" y="307" textAnchor="middle">Wavelength (nm)</text>
            {models.map(m => <path key={m.key} d={plotPath(m.key)} stroke={m.color} strokeWidth={m.key === 'incoherent' ? 2.6 : 1.6} strokeDasharray={m.key === 'averaged' ? '6 3' : undefined} fill="none" />)}
            {s.wavelength >= range.start && s.wavelength <= range.end && <line x1={60 + (s.wavelength - range.start) / (range.end - range.start) * 630} x2={60 + (s.wavelength - range.start) / (range.end - range.start) * 630} y1="30" y2="265" stroke="currentColor" strokeDasharray="3 5" opacity=".5" />}
            {!points.length && <text x="375" y="145" textAnchor="middle">{busy ? 'Solving wavelength samples…' : 'Spectrum unavailable'}</text>}
          </svg></div><div className="incoh-legend">{models.map(m => <span key={m.key}><i style={{ background: m.color }} />{m.label}{m.key === 'averaged' ? ' · dashed' : ''}</span>)}</div>
          <p className="rcwa-note">The illumination wavelength selects the evaluation point. The vertical scale adapts to the selected observable. Lines connect discrete samples; unresolved resonances or substrate fringes may lie between them. {points.filter(p => p.error).length > 0 && `${points.filter(p => p.error).length} failed samples appear as gaps and are marked in the CSV.`}</p>
          {(range.end - range.start) / (samples - 1) > range.start ** 2 / (2 * s.spacerIndex * s.spacerThickness * 8) && <p className="rcwa-warning">The coherent fringes may be undersampled. Increase spectrum samples or reduce layer thickness before interpreting their shape.</p>}
        </section>
        <section className="rcwa-panel"><h2>Diffraction orders</h2><RCWAOrderMap orders={result?.orders.map((o,i)=>({m:o.order,reflection:result[orderModel].r[i],transmission:result[orderModel].t[i],angleR:o.angleR,angleT:o.angleT}))??[]} modelControls={<label>Power model<Select aria-label="Order-map coherence model" value={orderModel} onChange={e=>setOrderModel(e.target.value as Model)}>{models.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</Select></label>}/><p className="solver-citation"><a href={thesisGuide.periodic.url} target="_blank" rel="noreferrer">{thesisGuide.periodic.label} ↗</a></p><p className="rcwa-note">Powers at {s.wavelength} nm. Repeated grating interactions can couple internally reflected channels into other diffraction orders. A dash denotes an evanescent exterior channel.</p><div className="rcwa-table-wrap"><table><thead><tr><th scope="col">Order</th><th scope="col">R coherent</th><th scope="col">R averaged</th><th scope="col">R incoherent</th><th scope="col">T incoherent</th></tr></thead><tbody>{result?.orders.map((o, i) => <tr key={o.order}><th scope="row">m = {o.order}</th><td>{o.angleR === null ? '—' : pct(result.coherent.r[i])}</td><td>{o.angleR === null ? '—' : pct(result.averaged.r[i])}</td><td>{o.angleR === null ? '—' : pct(result.incoherent.r[i])}</td><td>{o.angleT === null ? '—' : pct(result.incoherent.t[i])}</td></tr>)}</tbody></table></div></section>
    <details className="rcwa-panel derived-diagnostics"><summary>Additional field diagnostics · incoherent partial-wave contributions</summary>        <section className="rcwa-panel"><h2>Successive contributions to the incoherent sum</h2><p className="solver-citation"><a href={thesisGuide.partialWaves.url} target="_blank" rel="noreferrer">{thesisGuide.partialWaves.label} ↗</a></p><p className="rcwa-note">Incoherent partial-wave sum at {s.wavelength} nm. Each row shows additional power escaping, as a fraction of the incident power. The solver sums all returns, including those beyond this display.</p><div className="incoh-pass-legend"><span>↖ reflected</span><span>↘ transmitted</span><span>still inside</span></div>{result?.passes.map((p, i) => <div className="incoh-pass" key={i}><span>{i === 0 ? 'First face' : `Return ${i}`}</span><div><i style={{ width: `${p.reflection * 100}%`, background: '#82aaff' }} /><i style={{ width: `${p.transmission * 100}%`, background: '#7fdbca' }} /></div><small>{pct(p.reflection)} / {pct(p.transmission)} / {pct(p.remaining)}</small></div>)}</section>
</details>
      </div>
    </section>
    <div className="rcwa-experiment-note"><strong>Suggested parameter study: coherence and absorption.</strong><p>At σ = 0, the thickness-averaged and coherent responses coincide. Increasing σ suppresses substrate interference. A coating with nonzero imaginary permittivity introduces absorption as a separate contribution. Order-resolved powers distinguish redistribution by diffraction from the total power deficit.</p></div>
  </div>;
}
