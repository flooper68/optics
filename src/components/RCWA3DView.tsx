import Select from './ui/Select';
import { useEffect, useRef, useState } from 'react';
import type { RCWA2DResult, RCWA2DSettings } from '../lib/rcwa-2d';
import type { FieldSlice, SlicePlane } from '../lib/rcwa-field-slice';
import type { FieldVolume } from '../lib/rcwa-field-volume';
import type { RCWAThreeScene, SceneDisplay } from '../lib/rcwa-three-scene';
import '../styles/rcwa-three.css';

export default function RCWA3DView({ settings, result }: { settings: RCWA2DSettings; result: RCWA2DResult | null }) {
  const host = useRef<HTMLDivElement>(null), scene = useRef<RCWAThreeScene | null>(null);
  const [ready, setReady] = useState(false), [attempt, setAttempt] = useState(0), [graphicsError, setGraphicsError] = useState('');
  const [plane, setPlane] = useState<SlicePlane>('xz'), [position, setPosition] = useState(.5);
  const [field, setField] = useState<FieldSlice | null>(null), [fieldError, setFieldError] = useState(''), [pending, setPending] = useState(true);
  const [display, setDisplay] = useState<SceneDisplay>({ mode: 'slice', component: 0, playing: false, fieldOpacity: .9, structureOpacity: .45, showField: true, showMedia: true, volumeThreshold: .35, volumeDensity: 4 });
  const [volume, setVolume] = useState<FieldVolume | null>(null), [volumeSize, setVolumeSize] = useState(48);
  const [volumePending, setVolumePending] = useState(false), [volumeProgress, setVolumeProgress] = useState(0), [volumeError, setVolumeError] = useState('');
  const volumeCache = useRef<{ result: RCWA2DResult; size: number; volume: FieldVolume } | null>(null);
  const latest = useRef({ settings, display, field, volume }); latest.current = { settings, display, field, volume };
  useEffect(() => {
    let cancelled = false;
    setReady(false); setGraphicsError('');
    import('../lib/rcwa-three-scene').then(({ RCWAThreeScene }) => {
      if (cancelled || !host.current) return;
      try {
        const instance = new RCWAThreeScene(host.current, message => { if (!cancelled) { setGraphicsError(message); setReady(false); } });
        scene.current = instance; instance.setDisplay(latest.current.display); instance.setGeometry(latest.current.settings); instance.setSlice(latest.current.field); instance.setVolume(latest.current.volume); setReady(true);
      } catch { setGraphicsError('This browser could not start WebGL2. The numerical results and 2D field plots remain available below.'); }
    }).catch(() => { if (!cancelled) setGraphicsError('The 3D renderer could not load. Retry the view or reload the page.'); });
    return () => { cancelled = true; scene.current?.dispose(); scene.current = null; };
  }, [attempt]);
  useEffect(() => { scene.current?.setGeometry(settings); }, [settings, ready]);
  useEffect(() => { scene.current?.setSlice(field); }, [field, ready]);
  useEffect(() => { scene.current?.setVolume(volume); }, [volume, ready]);
  useEffect(() => { scene.current?.setDisplay(display); }, [display, ready]);
  useEffect(() => {
    setField(null); setFieldError(''); setPending(!!result);
    if (!result || display.mode !== 'slice') { setPending(false); return; }
    let cancelled = false, worker: Worker | undefined;
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('../lib/rcwa-field-slice.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<{ field?: FieldSlice; error?: string }>) => {
          if (cancelled) return;
          if (data.field) setField(data.field); else setFieldError(data.error ?? 'Field reconstruction failed.');
          setPending(false); worker?.terminate();
        };
        worker.onerror = () => { if (!cancelled) { setFieldError('The field-slice worker could not complete. Try a different slice or fewer harmonics.'); setPending(false); } worker?.terminate(); };
        worker.postMessage({ result, plane, position });
      } catch { setFieldError('The field-slice worker could not start.'); setPending(false); }
    }, 160);
    return () => { cancelled = true; clearTimeout(timer); worker?.terminate(); };
  }, [result, plane, position, display.mode]);
  useEffect(() => {
    setVolumeError(''); setVolumeProgress(0);
    if (!result) { volumeCache.current = null; setVolume(null); setVolumePending(false); return; }
    const cached = volumeCache.current;
    if (cached?.result === result && cached.size === volumeSize) { setVolume(cached.volume); setVolumePending(false); return; }
    setVolume(null);
    if (display.mode !== 'volume') { setVolumePending(false); return; }
    setVolumePending(true);
    let cancelled = false, worker: Worker | undefined;
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('../lib/rcwa-field-volume.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }: MessageEvent<{ volume?: FieldVolume; progress?: number; error?: string }>) => {
          if (cancelled) return;
          if (data.progress !== undefined) { setVolumeProgress(data.progress); return; }
          if (data.volume) { volumeCache.current = { result, size: volumeSize, volume: data.volume }; setVolume(data.volume); }
          else setVolumeError(data.error ?? 'Volume reconstruction failed.');
          setVolumePending(false); worker?.terminate();
        };
        worker.onerror = () => { if (!cancelled) { setVolumeError('Volume reconstruction could not complete. Try the smaller grid or fewer harmonics.'); setVolumePending(false); } worker?.terminate(); };
        worker.postMessage({ result, size: volumeSize });
      } catch { setVolumeError('The volume worker could not start.'); setVolumePending(false); }
    }, 160);
    return () => { cancelled = true; clearTimeout(timer); worker?.terminate(); };
  }, [result, volumeSize, display.mode]);
  const sliceCoordinate = plane === 'xy' ? -settings.wavelength + position * (settings.thickness + 2 * settings.wavelength) : (position - .5) * 3 * (plane === 'xz' ? settings.periodY : settings.periodX);
  const coordinateLabel = plane === 'xy' ? 'z' : plane === 'xz' ? 'y' : 'x';
  const update = (patch: Partial<SceneDisplay>) => setDisplay(d => ({ ...d, ...patch }));
  const isVolume = display.mode === 'volume', activeError = isVolume ? volumeError : fieldError;
  const activePending = isVolume ? volumePending : pending;
  return <section className="rcwa-three" id="rcwa-three" aria-labelledby="rcwa-three-title">
    <div className="rcwa-panel-heading"><div><h3 id="rcwa-three-title">Three-dimensional electric-field reconstruction</h3><p className="rcwa-note">Drag to orbit · scroll to zoom · right-drag to pan</p></div><span className="rcwa-three-status" role="status">{graphicsError ? '3D unavailable' : !ready ? 'Loading 3D…' : activeError ? 'Field unavailable' : !result ? 'Waiting for solution…' : activePending ? isVolume ? `Computing volume · ${Math.round(volumeProgress * 100)}%` : 'Computing field slice…' : '3D ready'}</span></div>
    <div className="rcwa-three-mode"><div className="rcwa-segment" role="group" aria-label="3D rendering mode"><button aria-pressed={!isVolume} onClick={() => update({ mode: 'slice', playing: false })}>Slices</button><button aria-pressed={isVolume} onClick={() => update({ mode: 'volume', playing: false })}>Volume</button></div><p className="rcwa-note">{isVolume ? 'Volume rendering of the reconstructed squared electric-field magnitude. The threshold controls the displayed isovalue range.' : 'Planar reconstruction of the vector field, including signed components and monochromatic phase.'}</p></div>
    <div className="rcwa-three-camera" role="group" aria-label="3D camera controls">
      <button disabled={!ready} onClick={() => scene.current?.setCamera('perspective')}>Reset 3D view</button><button disabled={!ready} onClick={() => scene.current?.setCamera('top')}>Top</button><button disabled={!ready} onClick={() => scene.current?.setCamera('front')}>Front</button><button disabled={!ready} onClick={() => scene.current?.setCamera('side')}>Side</button>
      <button disabled={!ready} onClick={() => scene.current?.rotate(-.25)} aria-label="Rotate 3D left">↶</button><button disabled={!ready} onClick={() => scene.current?.rotate(.25)} aria-label="Rotate 3D right">↷</button><button disabled={!ready} onClick={() => scene.current?.zoom(.8)} aria-label="Zoom 3D in">＋</button><button disabled={!ready} onClick={() => scene.current?.zoom(1.25)} aria-label="Zoom 3D out">−</button>
    </div>
    <div className="rcwa-three-stage"><div className="rcwa-three-host" ref={host}/>{graphicsError && <div className="rcwa-three-fallback" role="alert"><p>{graphicsError}</p><button onClick={() => setAttempt(n => n + 1)}>Retry 3D view</button></div>}{!ready && !graphicsError && <div className="rcwa-three-loading">Loading Three.js…</div>}<span className="rcwa-three-scale">Physical scale · x, y, z in μm</span></div>
    <div className="rcwa-three-legend"><span><i style={{ background: '#a7b7d3' }}/>Above · n = {settings.incidentIndex}</span><span><i style={{ background: '#64d9c5' }}/>Pillars · n = {settings.pillarIndex}</span><span><i style={{ background: '#d4c4a1' }}/>Gap · n = {settings.gapIndex}</span><span><i style={{ background: '#82aaff' }}/>Below · n = {settings.substrateIndex}</span><span><i style={{ background: '#f7d080' }}/>Incident direction</span></div>
    <div className="rcwa-three-controls">
      {isVolume ? <>
        <label>Volume resolution<Select aria-label="Volume resolution" value={volumeSize} onChange={e => setVolumeSize(Number(e.target.value))}><option value={48}>48³ · quick</option><option value={72}>72³ · finer</option></Select></label>
        <label>Hide below {Math.round(display.volumeThreshold * 100)}% of maximum<input aria-label="Volume threshold" type="range" min="0" max=".95" step=".01" value={display.volumeThreshold} onChange={e => update({ volumeThreshold: Number(e.target.value) })}/></label>
        <label>Volume density · {display.volumeDensity.toFixed(1)}<input aria-label="Volume density" type="range" min=".5" max="12" step=".5" value={display.volumeDensity} onChange={e => update({ volumeDensity: Number(e.target.value) })}/></label>
      </> : <>
        <label>3D slice plane<Select aria-label="3D slice plane" value={plane} onChange={e => { const next = e.target.value as SlicePlane; setPlane(next); setPosition(next === 'xy' ? .7 : .5); }}><option value="xz">x–z · through the layers</option><option value="yz">y–z · through the layers</option><option value="xy">x–y · horizontal plane</option></Select></label>
        <label>3D field display<Select aria-label="3D field display" value={display.component} onChange={e => update({ component: Number(e.target.value) })}><option value={0}>|E|² / |E incident|²</option><option value={1}>Real Ex</option><option value={2}>Real Ey</option><option value={3}>Real Ez</option></Select></label>
        <label>Slice {coordinateLabel} = {Math.round(sliceCoordinate)} nm<input aria-label="3D slice position" type="range" min="0" max="1" step=".02" value={position} onChange={e => setPosition(Number(e.target.value))}/></label>
      </>}
      <label>Field opacity<input aria-label="3D field opacity" type="range" min=".1" max="1" step=".05" value={display.fieldOpacity} onChange={e => update({ fieldOpacity: Number(e.target.value) })}/></label>
      <label>Context geometry opacity<input aria-label="3D structure opacity" type="range" min=".05" max="1" step=".05" value={display.structureOpacity} onChange={e => update({ structureOpacity: Number(e.target.value) })}/></label>
      {!isVolume && <button disabled={!ready || !field || display.component === 0} onClick={() => update({ playing: !display.playing })}>{display.playing ? 'Pause 3D phase' : 'Animate 3D phase'}</button>}
    </div>
    <div className="rcwa-three-toggles"><label><input type="checkbox" checked={display.showField} onChange={e => update({ showField: e.target.checked })}/>{isVolume ? 'Show field volume' : 'Show field slice'}</label><label><input type="checkbox" checked={display.showMedia} onChange={e => update({ showMedia: e.target.checked })}/>Show surrounding media</label></div>
    {activeError && <p className="rcwa-warning" role="alert">{activeError}</p>}
    {isVolume && volume ? <><div className="rcwa-field-scale"><span>≥{(display.volumeThreshold * volume.intensityPeak).toFixed(2)}</span><div className="rcwa-volume-gradient"/><span>{volume.intensityPeak.toFixed(2)}</span></div><p className="rcwa-note">Volume quantity: |E|² / |E incident|². {volume.size.toLocaleString()}³ samples, reconstructed across the full box including the layer. Colour reflects local intensity; transparency accumulates along the viewing ray. Threshold, density, and opacity are visual controls, not absorption. Hidden regions may still contain a field. This monochromatic intensity is stationary; use Slices to animate signed components.</p></> : !isVolume && field && <div className="rcwa-field-scale"><span>{display.component === 0 ? '0' : `−${field.peak.toFixed(2)}`}</span><div className={display.component === 0 ? 'rcwa-sequential' : 'rcwa-diverging'}/><span>+{(display.component === 0 ? field.intensityPeak : field.peak).toFixed(2)}</span></div>}
    <p className="rcwa-note">Three-by-three cells, with equal physical scale on all axes. Transparent boxes show a finite portion of the semi-infinite media. Pillar height and gaps follow the controls; z increases downward from the top interface. Both regimes use the solved vector fields, including inside the patterned layer. Colour limits adapt to the sampled plane or volume. Finite grid resolution and interpolation can miss fine features; |E|² is not energy density.</p>
  </section>;
}
