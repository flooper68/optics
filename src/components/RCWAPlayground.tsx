import {filmToRCWA} from '../lib/optics/integration';
import {parseDocument} from '../lib/optics/validation';
import Select from './ui/Select';
import RCWAOrderMap from './RCWAOrderMap';
import RCWADerivedVolumeView from './RCWADerivedVolumeView';
import type { VolumeRequest } from '../lib/rcwa-derived-volume.worker';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DEFAULT_RCWA, type RCWASettings, type RCWAResult, type FieldGrid, type SpectrumPoint } from '../lib/rcwa';
import type { RCWAResponse } from '../lib/rcwa.worker';
import { DEFAULT_ILLUMINATION, type Illumination } from '../lib/rcwa-beam';
import RCWACoherentEditor from './RCWACoherentEditor';
import RCWACoherentIntroduction from './RCWACoherentIntroduction';
import { EditorNumber } from './RCWAEditorControls';
import { useParameterHistory } from '../lib/rcwa-parameter-history';
import type { CoherentEditorModel } from '../lib/rcwa-coherent-structure';
import { thesisGuide } from '../data/rcwa-thesis-guide';
import '../styles/rcwa.css';
import '../styles/rcwa-incoherent.css';

const R = 'var(--color-accent-secondary)', T = 'var(--color-accent-orange)';
const percent = (value: number) => `${(100 * value).toFixed(2)}%`;
const PRESETS: { name: string; settings: RCWASettings; beam?: boolean }[] = [
  { name: 'Beam at an interface', beam: true, settings: { ...DEFAULT_RCWA, thickness: 0, angle: 35 } },
  { name: 'Beam on a grating', beam: true, settings: { ...DEFAULT_RCWA, angle: 25 } },
  { name: 'Dielectric grating', settings: DEFAULT_RCWA },
  { name: 'More diffraction orders', settings: { ...DEFAULT_RCWA, period: 1400, wavelength: 550, thickness: 400, fill: .35 } },
  { name: 'Uniform film', settings: { ...DEFAULT_RCWA, ridgeIndex: 1.8, grooveIndex: 1.8, thickness: 200 } },
  { name: 'Brewster interface', settings: { ...DEFAULT_RCWA, polarization: 'TM' as const, thickness: 0, angle: Math.atan(1.5) * 180 / Math.PI } },
];

export default function RCWAPlayground() {
  const initial = { settings: { ...DEFAULT_RCWA }, illumination: { ...DEFAULT_ILLUMINATION }, sweep: { start:400,end:1000,points:81 } };
  const history = useParameterHistory(initial);
  const {settings,illumination,sweep}=history.value;
  const [preset,setPreset]=useState(2);
  const setSettings=(next:RCWASettings)=>{ const key=Object.keys(next).filter(k=>next[k as keyof RCWASettings]!==settings[k as keyof RCWASettings]).join(',');history.set({...history.value,settings:next},`settings:${key}`);setPreset(-1); };
  const setIllumination=(next:Illumination)=>{history.set({...history.value,illumination:next},'illumination');setPreset(-1);};
  const setSweep=(next:typeof sweep)=>history.set({...history.value,sweep:next},'sweep');
  const [result, setResult] = useState<RCWAResult | null>(null);
  const [field, setField] = useState<FieldGrid | null>(null);
  const [spectrum, setSpectrum] = useState<SpectrumPoint[]>([]);
  const [status, setStatus] = useState('Starting solver…');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const serial = useRef(0);
  const [handoffMessage,setHandoffMessage]=useState('');
  useEffect(()=>{if(new URLSearchParams(location.search).get('from')!=='optics-film')return;try{const raw=sessionStorage.getItem('optics-to-rcwa');if(!raw)throw new Error('Transferred film is unavailable in this tab.');const doc=parseDocument(raw),next=filmToRCWA(doc);history.set({...history.value,settings:next,illumination:{...DEFAULT_ILLUMINATION,kind:'plane'}});setPreset(-1);setHandoffMessage('Transferred the complete lossless film, exterior indices and illumination. Equal ridge/gap indices preserve a uniform film; introduce index contrast explicitly to create a grating.');}catch(e){setHandoffMessage(String(e));}},[]);


  useEffect(() => {
    const id = ++serial.current;
    setResult(null); setField(null); setSpectrum([]); setError(''); setBusy(true); setStatus(illumination.kind === 'beam' ? 'Combining beam angles…' : 'Calculating…');
    let worker: Worker | undefined;
    const timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL('../lib/rcwa.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<RCWAResponse>) => {
          if (data.id !== serial.current) return;
          if (data.type === 'point') { setResult(data.result); setField(data.field); setStatus('Scanning wavelengths…'); }
          if (data.type === 'spectrum') {
            setSpectrum(data.points);
            setStatus(data.complete ? 'Ready' : `Scanning ${data.points.length} / ${sweep.points} wavelengths…`);
            if (data.complete) { setBusy(false); worker?.terminate(); }
          }
          if (data.type === 'error') { setError(data.message); setStatus('Calculation stopped'); setBusy(false); worker?.terminate(); }
        };
        worker.onerror = () => { setError('The browser could not run the solver. Reload the page to try again.'); setStatus('Calculation stopped'); setBusy(false); worker?.terminate(); };
        worker.postMessage({ id, settings, illumination, sweep });
      } catch {
        setError('This browser could not start a Web Worker. Try a current browser.'); setStatus('Calculation stopped'); setBusy(false);
      }
    }, 120);
    return () => { window.clearTimeout(timer); worker?.terminate(); };
  }, [settings, sweep, illumination]);

  const editorModel = useMemo<CoherentEditorModel>(() => ({ dimensions:1,wavelength:settings.wavelength,periodX:settings.period,periodY:settings.period,thickness:settings.thickness,fillX:settings.fill,fillY:1,solidIndex:settings.ridgeIndex,gapIndex:settings.grooveIndex,incidentIndex:settings.incidentIndex,substrateIndex:settings.substrateIndex,theta:settings.angle,phi:0,harmonics:settings.harmonics,polarization:settings.polarization }), [settings]);
  const edit=(patch:Partial<CoherentEditorModel>)=>{const next={...settings};const mapping={wavelength:'wavelength',periodX:'period',thickness:'thickness',fillX:'fill',solidIndex:'ridgeIndex',gapIndex:'grooveIndex',incidentIndex:'incidentIndex',substrateIndex:'substrateIndex',theta:'angle',harmonics:'harmonics',polarization:'polarization'} as const;for(const [key,value]of Object.entries(patch)){const target=mapping[key as keyof typeof mapping];if(target)(next as unknown as Record<string,unknown>)[target]=value;}setSettings(next);};
  const [showDiagnostics,setShowDiagnostics]=useState(false);
  const volumeRequest=useMemo<VolumeRequest|null>(()=>result?{kind:'one',result,illumination,bounds:field?{xMin:field.xMin,xMax:field.xMax,zMin:field.zMin,zMax:field.zMax}:undefined}:null,[result,illumination,field]);
  const download = () => {
    const metadata = '# diagnostic,central-angle plane wave\n' + Object.entries(settings).map(([key, value]) => `# ${key},${value}`).join('\n');
    const csv = `${metadata}\nwavelength_nm,reflection,transmission,status\n${spectrum.map(p => `${p.wavelength},${p.reflection ?? ''},${p.transmission ?? ''},${p.error ? 'failed' : 'ok'}`).join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a'); link.href = url; link.download = `rcwa-${settings.polarization.toLowerCase()}-spectrum.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <div className="rcwa-lab">
    <RCWACoherentIntroduction dimensions={1}/>{handoffMessage&&<p role="status" className="rcwa-note">{handoffMessage}</p>}
    <RCWACoherentEditor model={editorModel} onChange={edit} presets={PRESETS.map(p=>p.name)} preset={preset}
      onPreset={i=>{if(i<0)return;const p=PRESETS[i];history.set({...history.value,settings:{...p.settings},illumination:{...DEFAULT_ILLUMINATION,kind:p.beam?'beam':'plane'}});setPreset(i);}}
      onReset={()=>{history.set(initial);setPreset(2);}} onUndo={()=>{history.undo();setPreset(-1);}} onRedo={()=>{history.redo();setPreset(-1);}} canUndo={history.canUndo} canRedo={history.canRedo} status={status} busy={busy} error={error}
      illumination={<><div className="rcwa-segment" role="group" aria-label="Illumination"><button aria-pressed={illumination.kind==='plane'} onClick={()=>setIllumination({...illumination,kind:'plane'})}>Plane wave</button><button aria-pressed={illumination.kind==='beam'} onClick={()=>setIllumination({...illumination,kind:'beam'})}>Gaussian beam</button></div>{illumination.kind==='beam'&&<><EditorNumber label="Beam radius" value={illumination.radius} min={1} max={4} step={.25} unit="λ" hint={`1/e amplitude radius at the interface: ${Math.round(illumination.radius*settings.wavelength)} nm. Narrower beams have a broader angular spectrum.`} onChange={radius=>setIllumination({...illumination,radius})}/><label className="solver-select">Angular quadrature<Select aria-label="Beam angular samples" value={illumination.samples} onChange={e=>setIllumination({...illumination,samples:+e.target.value})}>{[41,81,121].map(n=><option key={n} value={n}>{n} angular samples</option>)}</Select></label><p className="rcwa-note">Fields are a coherent angular-spectrum sum. Power and spectral diagnostics refer to the central-angle plane wave.</p></>}</>}
      calculation={<><label className="solver-select">Spectrum range<Select aria-label="Wavelength sweep range" value={`${sweep.start}-${sweep.end}`} onChange={e=>{const [start,end]=e.target.value.split('-').map(Number);setSweep({...sweep,start,end});}}><option value="400-1000">400–1000 nm</option><option value="350-750">350–750 nm</option><option value="700-1200">700–1200 nm</option></Select></label><label className="solver-select">Spectral sampling<Select aria-label="Spectrum samples" value={sweep.points} onChange={e=>setSweep({...sweep,points:+e.target.value})}><option value={81}>81 wavelengths</option><option value={201}>201 wavelengths</option></Select></label></>}/>
    <section className="solver-results" id="coherent-results" aria-label="Diffraction results"><div className="solver-results-heading"><div><p className="rcwa-eyebrow">CALCULATED RESPONSE</p><h2>Results</h2><p>{settings.wavelength} nm · {settings.angle}° · {settings.polarization}. Geometry and illumination are specified in the editor.</p></div><a href="#coherent-editor">Structure editor ↑</a></div>
      <div className="rcwa-results">

        <RCWADerivedVolumeView request={volumeRequest} polarization={settings.polarization} polarizations={[{value:'TE',label:'TE'},{value:'TM',label:'TM'}]} onPolarization={value=>edit({polarization:value})}/>
        {field?.beam && <><p className="rcwa-beam-description">The image combines {field.beam.samples} plane-wave solutions ({field.beam.minAngle.toFixed(1)}° to {field.beam.maxAngle.toFixed(1)}°). <strong>Power figures, order angles, and the spectrum below describe a single plane wave at the central angle, {result?.settings.angle.toFixed(1)}°.</strong> They are not integrated beam powers.</p>{field.beam.warnings.map(warning => <p className="rcwa-warning" key={warning}>{warning}</p>)}</>}
        <p className="solver-citation"><a href={thesisGuide.powers.url} target="_blank" rel="noreferrer">{thesisGuide.powers.label} ↗</a></p><div className="derived-power-heading"><h2>Power summary</h2></div><section className="rcwa-totals" aria-label="Calculated power"><div style={{ borderTopColor: R }}><span>Reflectance R</span><strong>{result ? percent(result.reflection) : '—'}</strong></div><div style={{ borderTopColor: T }}><span>Transmittance T</span><strong>{result ? percent(result.transmission) : '—'}</strong></div><div><span>Power balance / |1 − R − T|</span><strong className="rcwa-balance">{result ? result.balanceError.toExponential(1) : '—'}</strong></div></section>
        {result?.warnings.map(warning => <p className="rcwa-warning" key={warning}>{warning}</p>)}

      </div>
    <section className="rcwa-panel rcwa-spectrum"><div className="rcwa-panel-heading"><div><p className="rcwa-eyebrow">SPECTRAL RESPONSE</p><h2>Spectral response</h2></div><button onClick={download} disabled={busy || !spectrum.length}>Download CSV ↓</button></div><div className="rcwa-sweep-controls"><Legend/><span className="rcwa-note">Wavelength and sampling are configured in the editor.</span></div><Spectrum points={spectrum} start={sweep.start} end={sweep.end} wavelength={settings.wavelength}/><p className="rcwa-note">{illumination.kind === 'beam' ? `Central-angle plane-wave spectrum (${settings.angle.toFixed(1)}°). ` : ''}Total reflected and transmitted power across all retained orders. Geometry, angle, polarization, and indices stay fixed. Lines connect discrete samples; narrow resonances can fall between them. Power balance alone does not establish convergence.</p>{spectrum.some(p => p.error) && <p className="rcwa-warning">{spectrum.filter(p => p.error).length} wavelength samples failed a numerical check. They appear as gaps and are marked in the CSV.</p>}</section>
        <section className="rcwa-panel"><div className="rcwa-panel-heading"><div><p className="rcwa-eyebrow">DIFFRACTION ORDERS</p><h2>Diffraction orders</h2></div><Legend/></div><p className="rcwa-note">{illumination.kind === 'beam' ? 'Central-angle plane-wave fractions of incident power' : 'Fractions of incident power'} at {result?.settings.wavelength ?? settings.wavelength} nm. An evanescent or exactly grazing order carries no normal far-field power.</p>{result ? <><RCWAOrderMap orders={result.orders.map(o=>({m:o.order,reflection:o.reflection,transmission:o.transmission,angleR:o.reflectionAngle,angleT:o.transmissionAngle}))}/><Orders result={result}/></> : <p className="rcwa-empty">Waiting for the current calculation.</p>}</section>
    <details className="rcwa-panel derived-diagnostics" onToggle={event=>setShowDiagnostics(event.currentTarget.open)}><summary>Additional field diagnostics · transverse slice and optical phase</summary>{showDiagnostics&&<>
        <section className="rcwa-panel rcwa-field-panel" aria-labelledby="field-title"><div className="rcwa-panel-heading"><div><p className="rcwa-eyebrow">FIELD RECONSTRUCTION</p><h2 id="field-title">Reconstructed transverse field</h2></div><span className={`rcwa-status ${busy ? 'is-busy' : ''}`} role="status">{status}</span></div>
          {error && <p className="rcwa-error" role="alert">{error}</p>}
          {field && result ? <FieldView field={field} settings={result.settings}/> : <div className="rcwa-field-placeholder">{error ? 'Adjust a setting to calculate again.' : 'Solving the coupled Fourier modes…'}</div>}
        </section>
</>}</details>
    </section>
    <aside className="rcwa-experiment-note"><strong>Limiting-case comparison.</strong><p>Start with the uniform film, then lower the gap index to create a grating. Switch between TE and TM. Increase the period to open new diffraction orders, or increase the harmonic count until the powers stop changing appreciably.</p></aside>
  </div>;
}

function Legend() { return <div className="rcwa-legend"><span><i style={{ background: R }}/>Reflectance</span><span><i style={{ background: T }}/>Transmittance</span></div>; }

function FieldView({ field, settings: s }: { field: FieldGrid; settings: RCWASettings }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false), [mode, setMode] = useState<'real' | 'intensity'>('real');
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d'); if (!ctx) return;
    const picture = ctx.createImageData(field.width, field.height);
    let frame = 0, last = -Infinity, started = 0;
    const draw = (time: number) => {
      if (!started) started = time;
      if (time - last >= 40) {
        last = time;
        const phase = playing && mode === 'real' ? (time - started) * .002 : 0;
        for (let i = 0; i < field.real.length; i++) {
          const value = mode === 'real' ? (field.real[i] * Math.cos(phase) + field.imaginary[i] * Math.sin(phase)) / Math.max(1e-9, field.peak) : (field.real[i] ** 2 + field.imaginary[i] ** 2) / Math.max(1e-18, field.peak ** 2);
          const amount = Math.min(1, Math.abs(value));
          const low = [9, 23, 40], high = mode === 'intensity' ? [244, 202, 102] : value >= 0 ? [107, 224, 207] : [180, 140, 235];
          for (let channel = 0; channel < 3; channel++) picture.data[4 * i + channel] = low[channel] + (high[channel] - low[channel]) * amount;
          picture.data[4 * i + 3] = 255;
        }
        ctx.putImageData(picture, 0, 0);
      }
      if (playing && mode === 'real') frame = requestAnimationFrame(draw);
    };
    draw(0); return () => cancelAnimationFrame(frame);
  }, [field, mode, playing]);
  const top = -field.zMin / (field.zMax - field.zMin) * 320, h = s.thickness / (field.zMax - field.zMin) * 320;
  const x = (position: number) => (position - field.xMin) / (field.xMax - field.xMin) * 600;
  const first = Math.floor(field.xMin / s.period), last = Math.ceil(field.xMax / s.period);
  const periods = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return <><div className="rcwa-field-controls"><div className="rcwa-segment" role="group" aria-label="Field display"><button aria-pressed={mode === 'real'} onClick={() => setMode('real')}>Real field component</button><button aria-pressed={mode === 'intensity'} onClick={() => setMode('intensity')}>Squared magnitude</button></div><button disabled={mode !== 'real'} onClick={() => setPlaying(p => !p)}>{playing ? 'Pause phase' : 'Animate phase'}</button></div>
    <div className="rcwa-field"><canvas ref={canvas} width={field.width} height={field.height} role="img" aria-label={`Calculated ${s.polarization === 'TE' ? 'Ey electric' : 'Hy magnetic'} field for ${field.beam ? "a finite Gaussian beam" : "a plane wave"} at the structure`}/><svg viewBox="0 0 600 320" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="600" y1={top} y2={top} stroke="#fff" strokeOpacity=".6"/><line x1="0" x2="600" y1={top + h} y2={top + h} stroke="#fff" strokeOpacity=".6"/>{s.thickness > 0 && periods.map(m => <rect key={m} x={x((m - s.fill / 2) * s.period)} y={top} width={s.fill * s.period / (field.xMax - field.xMin) * 600} height={h} fill="#ffffff08" stroke="#fff" strokeOpacity=".65" strokeWidth="1"/>)}<text x="14" y="23" fill="#fff" fontSize="12">INCIDENT MEDIUM · n = {s.incidentIndex}</text><text x="14" y="305" fill="#fff" fontSize="12">SUBSTRATE · n = {s.substrateIndex}</text><text x="585" y="305" textAnchor="end" fill="#fff" fontSize="12">x → · z ↓</text></svg></div>
    <div className="rcwa-field-scale"><span>{mode === 'real' ? `−${field.peak.toFixed(2)}` : '0'}</span><div className={mode === 'real' ? 'rcwa-diverging' : 'rcwa-sequential'}/><span>+{(mode === 'real' ? field.peak : field.peak ** 2).toFixed(2)}</span></div><p className="rcwa-note">{s.polarization === 'TE' ? 'Ey / incident Ey' : 'Hy / incident Hy'}{mode === 'intensity' ? ', squared magnitude' : ', real part'}. {field.beam ? `Beam field, normalized to the incident peak at the interface. View: ${((field.xMax - field.xMin) / 1000).toFixed(2)} μm across and ${((field.zMax - field.zMin) / 1000).toFixed(2)} μm deep` : `Three periods (${3 * s.period} nm) across`}; depth and width use different display scales. Outlines mark the ridges. Colour scale adapts to the sampled field peak; this is a transverse field component, not energy density.</p></>;
}

function Orders({ result }: { result: RCWAResult }) {
  const visible = result.orders.filter(o => o.reflectionAngle !== null || o.transmissionAngle !== null || o.order === 0);
  const angle = (value: number | null) => value === null ? 'Evanescent / cutoff' : `${value.toFixed(1)}°`;
  return <div className="rcwa-table-wrap"><table><caption className="sr-only">Propagating diffraction orders and the zero order. Angles measured from the surface normal; sign follows x.</caption><thead><tr><th>Order m</th><th>Reflection</th><th>Transmission</th><th>Angle R / T</th></tr></thead><tbody>{visible.map(o => <tr key={o.order}><th scope="row">{o.order > 0 ? '+' : ''}{o.order}</th><td><span className="rcwa-power-bar" style={{ width: `${Math.min(100, 100 * o.reflection)}%`, background: R }}/><span>{percent(o.reflection)}</span></td><td><span className="rcwa-power-bar" style={{ width: `${Math.min(100, 100 * o.transmission)}%`, background: T }}/><span>{percent(o.transmission)}</span></td><td>{angle(o.reflectionAngle)} / {angle(o.transmissionAngle)}</td></tr>)}</tbody></table><p className="rcwa-note">{result.orders.length - visible.length} retained orders are evanescent or grazing on both sides and omitted from this table. Angles are signed from the normal.</p></div>;
}

export function Spectrum({ points, start, end, wavelength, onSelect }: { points: SpectrumPoint[]; start: number; end: number; wavelength: number; onSelect?: (value: number) => void }) {
  const id = useId();
  const x = (value: number) => 60 + (value - start) / (end - start) * 880, y = (value: number) => 260 - 220 * value;
  const path = (key: 'reflection' | 'transmission') => {
    let pen = false;
    return points.map(p => { if (p[key] === null) { pen = false; return ''; } const cmd = `${pen ? 'L' : 'M'}${x(p.wavelength)},${y(p[key])}`; pen = true; return cmd; }).join(' ');
  };
  return <div className="rcwa-spectrum-chart"><svg viewBox="0 0 980 310" role="img" aria-label={`Reflection and transmission spectrum from ${start} to ${end} nanometres. The selected wavelength is specified in the editor.`} onClick={onSelect ? event => { const rect = event.currentTarget.getBoundingClientRect(); const position = (event.clientX - rect.left) / rect.width * 980; if (position >= 60 && position <= 940) onSelect(Math.round(start + (position - 60) / 880 * (end - start))); } : undefined}><defs><clipPath id={id}><rect x="60" y="38" width="880" height="224"/></clipPath></defs>{[0, .25, .5, .75, 1].map(value => <g key={value}><line x1="60" x2="940" y1={y(value)} y2={y(value)} stroke="currentColor" opacity=".13"/><text x="48" y={y(value) + 4} textAnchor="end" fill="currentColor" fontSize="12">{value * 100}%</text></g>)}{Array.from({ length: 5 }, (_, i) => start + (end - start) * i / 4).map(value => <text key={value} x={x(value)} y="284" textAnchor="middle" fill="currentColor" fontSize="12">{value}</text>)}<text x="500" y="305" textAnchor="middle" fill="currentColor" fontSize="12">Wavelength (nm)</text><g clipPath={`url(#${id})`}><path d={path('reflection')} stroke={R} strokeWidth="2.5" fill="none"/><path d={path('transmission')} stroke={T} strokeWidth="2.5" fill="none"/>{wavelength >= start && wavelength <= end && <line x1={x(wavelength)} x2={x(wavelength)} y1="38" y2="260" stroke="currentColor" opacity=".65" strokeDasharray="4 5"/>}</g>{wavelength >= start && wavelength <= end && <text x={Math.max(95, Math.min(900, x(wavelength)))} y="24" textAnchor="middle" fill="currentColor" fontSize="12">{wavelength} nm</text>}{!points.length && <text x="500" y="150" textAnchor="middle" fill="currentColor" fontSize="15">Waiting for spectrum…</text>}</svg></div>;
}
