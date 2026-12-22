import Select from './ui/Select';
import RCWAOrderMap from './RCWAOrderMap';
import RCWADerivedVolumeView from './RCWADerivedVolumeView';
import type { VolumeRequest } from '../lib/rcwa-derived-volume.worker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_RCWA_2D, sampleField2D, type RCWA2DSettings, type RCWA2DResult, type Field2D } from '../lib/rcwa-2d';
import type { Response2D } from '../lib/rcwa-2d.worker';
import type { SpectrumPoint } from '../lib/rcwa';
import { Spectrum } from './RCWAPlayground';
import RCWA3DView from './RCWA3DView';
import RCWACoherentEditor from './RCWACoherentEditor';
import RCWACoherentIntroduction from './RCWACoherentIntroduction';
import { useParameterHistory } from '../lib/rcwa-parameter-history';
import type { CoherentEditorModel } from '../lib/rcwa-coherent-structure';
import { thesisGuide } from '../data/rcwa-thesis-guide';
import '../styles/rcwa.css';
import '../styles/rcwa-incoherent.css';
import '../styles/rcwa-2d.css';

const R = 'var(--color-accent-secondary)', T = 'var(--color-accent-orange)';
const percent = (v: number) => `${(100 * v).toFixed(2)}%`;
const presets: { name: string; settings: Partial<RCWA2DSettings> }[] = [
  { name: 'Square pillars', settings: {} },
  { name: 'Rectangular array', settings: { periodX: 850, periodY: 580, fillX: .35, fillY: .65, theta: 20, phi: 35, polarization: 'p' } },
  { name: '1D strip limit', settings: { fillY: 1, theta: 21 } },
  { name: 'Bare interface', settings: { thickness: 0, theta: 35, phi: 30 } },
];

export default function RCWA2DPlayground() {
  const initial={settings:{...DEFAULT_RCWA_2D},samples:31};
  const history=useParameterHistory(initial),{settings,samples}=history.value;
  const [preset,setPreset]=useState(0),[result,setResult]=useState<RCWA2DResult|null>(null);
  const setSettings=(next:RCWA2DSettings)=>{const key=Object.keys(next).filter(k=>next[k as keyof RCWA2DSettings]!==settings[k as keyof RCWA2DSettings]).join(',');history.set({...history.value,settings:next},`settings:${key}`);setPreset(-1);};
  const setSamples=(samples:number)=>history.set({...history.value,samples},'samples');
  const [spectrum, setSpectrum] = useState<SpectrumPoint[]>([]), [status, setStatus] = useState('Starting solver…');
  const [error, setError] = useState(''), [busy, setBusy] = useState(true);
  const [side, setSide] = useState<'above' | 'below'>('below'), [distance, setDistance] = useState(.25);
  const [component, setComponent] = useState('intensity'), [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState([0, 0]);
  const serial = useRef(0);
  useEffect(() => {
    const id = ++serial.current;
    setResult(null); setSpectrum([]); setError(''); setBusy(true); setStatus('Solving vector Maxwell equations…');
    let worker: Worker | undefined;
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('../lib/rcwa-2d.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<Response2D>) => {
          if (data.id !== serial.current) return;
          if (data.type === 'result') { setResult(data.result); setStatus('Scanning wavelengths…'); }
          if (data.type === 'spectrum') {
            setSpectrum(data.points); setStatus(data.complete ? 'Ready' : `Scanning ${data.points.length} / ${samples} wavelengths…`);
            if (data.complete) { setBusy(false); worker?.terminate(); }
          }
          if (data.type === 'error') { setError(data.message); setStatus('Calculation stopped'); setBusy(false); worker?.terminate(); }
        };
        worker.onerror = () => { setError('The browser could not run the 2D solver. Reload to try again.'); setStatus('Calculation stopped'); setBusy(false); worker?.terminate(); };
        worker.postMessage({ id, settings, points: samples });
      } catch { setError('This browser could not start a Web Worker.'); setStatus('Calculation stopped'); setBusy(false); }
    }, 150);
    return () => { clearTimeout(timer); worker?.terminate(); };
  }, [settings, samples]);
  const field = useMemo(() => result ? sampleField2D(result, side, distance * result.settings.wavelength) : null, [result, side, distance]);
  const editorModel=useMemo<CoherentEditorModel>(()=>({dimensions:2,wavelength:settings.wavelength,periodX:settings.periodX,periodY:settings.periodY,thickness:settings.thickness,fillX:settings.fillX,fillY:settings.fillY,solidIndex:settings.pillarIndex,gapIndex:settings.gapIndex,incidentIndex:settings.incidentIndex,substrateIndex:settings.substrateIndex,theta:settings.theta,phi:settings.phi,harmonics:settings.harmonics,polarization:settings.polarization}),[settings]);
  const edit=(patch:Partial<CoherentEditorModel>)=>{const next={...settings};for(const [key,value]of Object.entries(patch)){const target=key==='solidIndex'?'pillarIndex':key;if(target!=='dimensions'&&target in next)(next as unknown as Record<string,unknown>)[target]=value;}setSettings(next);};
  const [showDiagnostics,setShowDiagnostics]=useState(false);
  const volumeRequest=useMemo<VolumeRequest|null>(()=>result?{kind:'two',result}:null,[result]);
  const download = () => {
    const metadata = Object.entries(settings).map(([k, v]) => `# ${k},${v}`).join('\n');
    const text = `${metadata}\nwavelength_nm,reflection,transmission,status\n${spectrum.map(p => `${p.wavelength},${p.reflection ?? ''},${p.transmission ?? ''},${p.error ? 'failed' : 'ok'}`).join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); const link = document.createElement('a'); link.href = url; link.download = 'rcwa-2d-spectrum.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const chosen = result?.orders.find(o => o.m === selected[0] && o.n === selected[1]) ?? result?.orders.find(o => o.m === 0 && o.n === 0);
  return <div className="rcwa-lab rcwa2d-lab">
    <RCWACoherentIntroduction dimensions={2}/>
    <RCWACoherentEditor model={editorModel} onChange={edit} presets={presets.map(p=>p.name)} preset={preset} onPreset={i=>{if(i<0)return;history.set({...history.value,settings:{...DEFAULT_RCWA_2D,...presets[i].settings}});setPreset(i);setSelected([0,0]);}}
      onReset={()=>{history.set(initial);setPreset(0);setSelected([0,0]);}} onUndo={()=>{history.undo();setPreset(-1);setSelected([0,0]);}} onRedo={()=>{history.redo();setPreset(-1);setSelected([0,0]);}} canUndo={history.canUndo} canRedo={history.canRedo} status={status} busy={busy} error={error}
      calculation={<><p className="rcwa-note">Spectrum interval: 400–1000 nm. The selected single-wavelength calculation supports 350–1200 nm.</p><label className="solver-select">Spectral sampling<Select aria-label="Spectrum samples" value={samples} onChange={e=>setSamples(+e.target.value)}><option value={31}>31 wavelengths</option><option value={61}>61 wavelengths</option></Select></label></>}/>
    <section className="solver-results" id="coherent-results" aria-label="Diffraction results"><div className="solver-results-heading"><div><p className="rcwa-eyebrow">CALCULATED VECTOR RESPONSE</p><h2>Results</h2><p>{settings.wavelength} nm · θ {settings.theta}° · φ {settings.phi}°. Geometry and illumination are specified in the editor.</p></div><a href="#coherent-editor">Structure editor ↑</a></div>
      <div className="rcwa-results">

        <RCWADerivedVolumeView request={volumeRequest} polarization={settings.polarization} polarizations={[{value:'s',label:'s / TE'},{value:'p',label:'p / TM'},{value:'diagonal',label:'45° linear'},{value:'circular',label:'Circular'}]} onPolarization={value=>edit({polarization:value})}/>
        <p className="solver-citation"><a href={thesisGuide.powers.url} target="_blank" rel="noreferrer">Thesis: power normalization for diffraction orders ↗</a>. The paired (m, n) indexing is part of this 2D extension.</p><div className="derived-power-heading"><h2>Power summary</h2></div><section className="rcwa-totals" aria-label="2D calculated power"><div style={{ borderTopColor: R }}><span>Total reflectance</span><strong>{result ? percent(result.reflection) : '—'}</strong></div><div style={{ borderTopColor: T }}><span>Total transmittance</span><strong>{result ? percent(result.transmission) : '—'}</strong></div><div><span>|1 − R − T|</span><strong className="rcwa-balance">{result ? result.balanceError.toExponential(1) : '—'}</strong></div></section>
        {result?.warnings.map(w => <p className="rcwa-warning" key={w}>{w}</p>)}

      </div>
    <section className="rcwa-panel rcwa-spectrum"><div className="rcwa-panel-heading"><div><p className="rcwa-eyebrow">SPECTRAL RESPONSE</p><h2>Spectral response</h2></div><button disabled={busy || !spectrum.length} onClick={download}>Download 2D CSV ↓</button></div><div className="rcwa-sweep-controls"><div className="rcwa-legend"><span><i style={{ background: R }}/>Reflectance</span><span><i style={{ background: T }}/>Transmittance</span></div><p className="rcwa-note">Wavelength and numerical sampling are specified in the editor.</p></div><Spectrum points={spectrum} start={400} end={1000} wavelength={settings.wavelength}/><p className="rcwa-note">Total powers over retained orders. The structure, indices, incidence angles, and polarization stay fixed. Lines connect discrete samples and can miss narrow resonances. Conservation checks do not prove Fourier convergence.</p>{spectrum.some(p => p.error) && <p className="rcwa-warning">{spectrum.filter(p => p.error).length} samples are shown as gaps because of grazing cutoffs or numerical failures; their CSV rows are marked failed.</p>}</section>
        <section className="rcwa-panel"><div className="rcwa-panel-heading"><div><p className="rcwa-eyebrow">DIFFRACTION ORDERS</p><h2>Diffraction orders</h2></div></div><RCWAOrderMap dimensions={2} orders={result?.orders.map(o=>({m:o.m,n:o.n,reflection:o.reflection,transmission:o.transmission,angleR:o.thetaR,angleT:o.thetaT}))??[]} onSelect={(m,n)=>setSelected([m,n])}/>
          {chosen && <div className="rcwa2d-order-detail"><strong>Order ({chosen.m}, {chosen.n})</strong><span>Azimuth {chosen.azimuth.toFixed(1)}°</span><span>R: {chosen.thetaR === null ? 'evanescent' : `${chosen.thetaR.toFixed(1)}° from the normal`}</span><span>T: {chosen.thetaT === null ? 'evanescent' : `${chosen.thetaT.toFixed(1)}° from the normal`}</span><span>Reflected s / p: {percent(chosen.reflectedS)} / {percent(chosen.reflectedP)}</span><span>Transmitted s / p: {percent(chosen.transmittedS)} / {percent(chosen.transmittedP)}</span></div>}
          {result && <details className="rcwa2d-orders"><summary>All propagating orders</summary><div className="rcwa-table-wrap"><table><thead><tr><th>(m, n)</th><th>Reflection</th><th>Transmission</th><th>Azimuth</th></tr></thead><tbody>{result.orders.filter(o => o.thetaR !== null || o.thetaT !== null).map(o => <tr key={`${o.m},${o.n}`}><th scope="row">({o.m}, {o.n})</th><td>{percent(o.reflection)}</td><td>{percent(o.transmission)}</td><td>{o.azimuth.toFixed(1)}°</td></tr>)}</tbody></table></div></details>}
        </section>
    <details className="rcwa-panel derived-diagnostics" onToggle={event=>setShowDiagnostics(event.currentTarget.open)}><summary>Additional field diagnostics · complex slices and optical phase</summary>{showDiagnostics&&<>
        <section className="rcwa-panel"><div className="rcwa-panel-heading"><div><p className="rcwa-eyebrow">FIELD RECONSTRUCTION</p><h2>Electric-field reconstruction</h2></div><span className="rcwa-status" role="status">{status}</span></div>
          {error && <p role="alert" className="rcwa-error">{error}</p>}
          <RCWA3DView settings={settings} result={result}/>
          <div className="rcwa2d-previews"><div><h3>Electric field · x–y slice</h3>{field ? <VectorField field={field} component={component} playing={playing}/> : <div className="rcwa2d-wait">{error ? 'Adjust a setting to retry.' : 'Solving the coupled fields…'}</div>}<p className="rcwa-note">Three cells × three cells, {result ? Math.round(distance * result.settings.wavelength) : Math.round(distance * settings.wavelength)} nm {side === 'above' ? 'above the top interface (incident + reflected)' : 'below the bottom interface (transmitted)'}. Each axis is scaled to three periods.</p></div></div>
          <div className="rcwa2d-field-controls"><label>Observation side<Select value={side} onChange={e => setSide(e.target.value as 'above' | 'below')}><option value="below">Below the layer</option><option value="above">Above the layer</option></Select></label><label>Field display<Select value={component} onChange={e => setComponent(e.target.value)}><option value="intensity">|E|² / |E incident|²</option><option value="0">Real Ex</option><option value="1">Real Ey</option><option value="2">Real Ez</option></Select></label><label>Distance · {distance.toFixed(2)} λ<input aria-label="Field observation distance" type="range" min=".05" max="1.5" step=".05" value={distance} onChange={e => setDistance(Number(e.target.value))}/></label><button disabled={component === 'intensity' || !field} onClick={() => setPlaying(v => !v)}>{playing ? 'Pause phase' : 'Animate phase'}</button></div>
          <p className="rcwa-note">{field && (component === 'intensity' ? `Colour scale: 0–${field.intensityPeak.toFixed(2)}. ` : `Colour scale: ±${field.peak.toFixed(2)}. `)}The intensity display adds all three electric components. It is not energy density or normal power flux. Animation advances monochromatic phase. Finite Gaussian-beam examples are available in the <a href="/experiments/rcwa/">1D lab</a>.</p>
        </section>
</>}</details>
    </section>
  </div>;
}

function VectorField({ field: f, component, playing }: { field: Field2D; component: string; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext('2d'); if (!context) return;
    const image = context.createImageData(f.width, f.height); let frame = 0, last = -Infinity, start: number | undefined;
    const draw = (time: number) => {
      start ??= time;
      if (time - last >= 40) {
        last = time; const phase = playing ? (time - start) * .002 : 0;
        for (let i = 0; i < f.width * f.height; i++) {
          let value: number;
          if (component === 'intensity') value = f.real.reduce((sum, row, c) => sum + row[i] ** 2 + f.imaginary[c][i] ** 2, 0) / Math.max(1e-12, f.intensityPeak);
          else { const c = Number(component); value = (f.real[c][i] * Math.cos(phase) + f.imaginary[c][i] * Math.sin(phase)) / Math.max(1e-12, f.peak); }
          const low = [9, 23, 40], high = component === 'intensity' ? [244, 202, 102] : value >= 0 ? [107, 224, 207] : [180, 140, 235];
          // Flip y so the field and unit-cell views share +y upward.
          const pixel = ((f.height - 1 - Math.floor(i / f.width)) * f.width + i % f.width) * 4;
          for (let c = 0; c < 3; c++) image.data[pixel + c] = low[c] + (high[c] - low[c]) * Math.min(1, Math.abs(value));
          image.data[pixel + 3] = 255;
        }
        context.putImageData(image, 0, 0);
      }
      if (playing && component !== 'intensity') frame = requestAnimationFrame(draw);
    };
    draw(0); return () => cancelAnimationFrame(frame);
  }, [f, component, playing]);
  return <canvas className="rcwa2d-field" ref={ref} width={f.width} height={f.height} role="img" aria-label={component === 'intensity' ? 'Full electric field squared magnitude in an x-y plane; positive y points upward' : `Real electric field component ${['Ex', 'Ey', 'Ez'][Number(component)]} in an x-y plane; positive y points upward`}/>;
}
