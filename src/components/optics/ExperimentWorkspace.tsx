import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button, Notice } from '../ui/Primitives';
import Select from '../ui/Select';
import { Icon, type IconName } from '../ui/Icon';
import { Dialog, Tooltip } from '../ui/Overlays';
import { Tabs } from 'radix-ui';
import type { IncoherentStructureScene, StructureDisplay } from '../../lib/rcwa-incoherent-scene';
import type { StructureLayer } from '../../lib/rcwa-incoherent-structure';
import '../../styles/rcwa-incoherent-3d.css';
import '../../styles/rcwa-solver-editor.css';
import '../../styles/optics-workspace.css';

/** One result view, shown as a tab in the results panel. */
export interface ResultView { id: string; label: string; content: ReactNode }
type Dock = 'layers' | 'light' | 'calculation' | 'view';
const DOCK_LEFT = 260;

interface StructureInput {
  layers: StructureLayer[];
  displayUnitNm: number;
  incidenceAngleDeg: number;
  selectionId: string;
  onSelect: (id: string) => void;
}
export function ExperimentWorkspace({ title, exampleId, exampleName, examples, onExample, onReset, onUndo, onRedo, canUndo, canRedo,
  structure, inspector, illumination, calculation, fileControls, status, error, busy = false, results = [], defaultResult }: {
  title: string; exampleId: string | null; exampleName?: string; examples: { id: string; name: string }[]; onExample: (id: string) => void;
  onReset: () => void; onUndo: () => void; onRedo: () => void; canUndo: boolean; canRedo: boolean;
  structure: StructureInput; inspector: ReactNode; illumination?: ReactNode; calculation?: ReactNode;
  fileControls?: ReactNode; status: string; error?: string; busy?: boolean; results?: ResultView[]; defaultResult?: string;
}) {
  const id = useId();
  // Pages open with nothing selected and no panel open. A region counts as selected
  // only while its inspector is open; closing the inspector clears the selection.
  const [dock, setDock] = useState<Dock | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [editor, setEditor] = useState<HTMLElement | null>(null);
  const [view, setView] = useState('');
  const has = (id?: string) => !!id && results.some(item => item.id === id);
  const activeView = has(view) ? view : has(defaultResult) ? defaultResult! : results[0]?.id ?? '';
  const [wide, setWide] = useState(false), [ready, setReady] = useState(false), [failure, setFailure] = useState(''), [attempt, setAttempt] = useState(0);
  const [display, setDisplay] = useState<StructureDisplay>({ physical: true, exploded: false, showMedia: true, isolate: false, opacity: .5 });
  const stage = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), scene = useRef<IncoherentStructureScene | null>(null);
  const latest = useRef({ structure, display }); latest.current = { structure, display };
  const narrow = () => (stage.current?.clientWidth ?? 0) <= 1000;
  // On narrow screens the docks stack below the scene, so only one is shown at a time.
  const pick = useCallback((selectionId: string) => {
    if (selectionId === 'illumination') { setDock('light'); if (narrow()) setInspectorOpen(false); return; }
    latest.current.structure.onSelect(selectionId); setInspectorOpen(true);
    if (narrow()) setDock(null);
  }, []);
  const toggleDock = (next: Dock) => { setDock(current => current === next ? null : next); if (!wide) setInspectorOpen(false); };
  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver(() => setWide((stage.current?.clientWidth ?? 0) > 1000));
    observer.observe(stage.current); return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let cancelled = false; setReady(false); setFailure('');
    import('../../lib/rcwa-incoherent-scene').then(({ IncoherentStructureScene }) => {
      if (cancelled || !host.current) return;
      let instance: IncoherentStructureScene | null = null;
      try {
        instance = new IncoherentStructureScene(host.current, pick, message => { if (!cancelled) { setFailure(message); setReady(false); } });
        const { structure: s, display } = latest.current;
        instance.setGeometry(s.layers, s.displayUnitNm, s.incidenceAngleDeg, display);
        instance.setSelection(s.selectionId); scene.current = instance; setReady(true);
      } catch { instance?.dispose(); setFailure('WebGL is unavailable. Use Layers and the inspector to edit the same structure.'); }
    }).catch(() => { if (!cancelled) setFailure('The 3D renderer could not load. The editor remains available.'); });
    return () => { cancelled = true; scene.current?.dispose(); scene.current = null; };
  }, [attempt, pick]);
  // Callers rebuild the layer list on every render; rebuild the 3D geometry only when its content changes.
  const geometryKey = JSON.stringify([structure.layers, structure.displayUnitNm, structure.incidenceAngleDeg]);
  useEffect(() => { const { structure: s } = latest.current; scene.current?.setGeometry(s.layers, s.displayUnitNm, s.incidenceAngleDeg, display); },
    [geometryKey, display, ready]);
  useEffect(() => { scene.current?.setSelection(dock === 'light' ? 'illumination' : inspectorOpen ? structure.selectionId : ''); }, [structure.selectionId, dock, inspectorOpen, ready]);
  useEffect(() => { scene.current?.setInsets(wide && dock ? DOCK_LEFT : 0, 0); }, [wide, dock, ready]);
  const rail: { id: Dock; label: string; icon: IconName }[] = [
    { id: 'layers', label: 'Layers', icon: 'layers' },
    ...(illumination ? [{ id: 'light' as const, label: 'Light', icon: 'light' as const }] : []),
    ...(calculation ? [{ id: 'calculation' as const, label: 'Calculation settings', icon: 'settings' as const }] : []),
    { id: 'view', label: 'View options', icon: 'eye' },
  ];
  const dockTitle = { layers: 'Layer stack', light: 'Illumination', calculation: 'Calculation settings', view: 'View options' } as const;
  const updateView = (patch: Partial<StructureDisplay>) => setDisplay(previous => ({ ...previous, ...patch }));
  return <div className="optics-workspace">
    <section className="solver-editor incoh3d optics-editor" aria-labelledby={id} ref={setEditor}>
      <div className="solver-appbar">
        <div className="optics-appbar-title"><span className="rcwa-eyebrow">UNIFORM LAYERS</span><h2 id={id}>{title}</h2></div>
        <div className="optics-appbar-actions">
          <Select aria-label="Example" title="Example" value={exampleId ?? ''} onChange={event => onExample(event.target.value)}>
            <option value="" disabled>Custom configuration</option>
            {exampleId && !examples.some(example => example.id === exampleId) && <option value={exampleId} disabled>{exampleName ?? exampleId} (imported)</option>}
            {examples.map(example => <option key={example.id} value={example.id}>{example.name}</option>)}
          </Select>
          {fileControls && <Dialog container={editor} title="Experiment file" description="Export this configuration as JSON or import a saved experiment."
            trigger={<Button variant="quiet" className="optics-icon-button" aria-label="Experiment file" title="Experiment file"><Icon name="file" /></Button>}>
            <div className="optics-files">{fileControls}</div>
          </Dialog>}
        </div>
        <span className="solver-state" role="status">{failure ? '3D unavailable · editor active' : ready ? '3D ready' : 'Loading 3D…'}</span>
      </div>
      <div className="optics-stage" ref={stage} data-wide={wide}>
        <nav className="optics-rail" aria-label="Editor panels">
          {rail.map(item => <Tooltip key={item.id} content={item.label} side="right"><Button className="optics-icon-button" variant="quiet" aria-label={item.label} aria-pressed={dock === item.id} onClick={() => toggleDock(item.id)}><Icon name={item.icon} /></Button></Tooltip>)}
        </nav>
        <div className="optics-stage-main">
          <div className="optics-scene-area">
            <div className="incoh3d-host" ref={host} />
            {!ready && <div className="optics-scene-message"><p role={failure ? 'alert' : 'status'}>{failure || 'Loading geometry…'}</p>{failure && <Button onClick={() => setAttempt(value => value + 1)}>Retry 3D structure</Button>}</div>}
            <div className="optics-scene-toolbar" role="toolbar" aria-label="History and camera" data-docked={wide && !!dock}>
              {([['Undo', 'undo', onUndo, !canUndo], ['Redo', 'redo', onRedo, !canRedo], ['Reset', 'reset', onReset, false]] as const).map(([label, icon, onClick, disabled]) =>
                <Tooltip key={label} content={label}><Button variant="quiet" className="optics-icon-button" aria-label={label} disabled={disabled} onClick={onClick}><Icon name={icon} /></Button></Tooltip>)}
              <span className="optics-toolbar-divider" aria-hidden="true" />
              <Tooltip content="Reset view"><Button variant="quiet" className="optics-icon-button" aria-label="Reset view" disabled={!ready} onClick={() => scene.current?.setCamera('perspective')}><Icon name="resetView" /></Button></Tooltip>
            </div>
            <div className="optics-scene-caption" data-docked={wide && !!dock}>{display.physical ? 'Physical scale' : 'Layer detail · depth rescaled'}{display.exploded ? ' · exploded' : ''}<br />Drag to orbit · click a region to inspect</div>
          </div>
          {dock && <section className="optics-dock optics-dock-left" aria-label={dockTitle[dock]}>
            {dock === 'layers' ? <>
              {illumination && <Button className="solver-light-item" onClick={() => setDock('light')}>Incident light<small>θ {Number(structure.incidenceAngleDeg.toFixed(2))}°</small></Button>}
              {structure.layers.map(layer => <div className={`solver-layer ${inspectorOpen && layer.regions.some(region => region.id === structure.selectionId) ? 'is-active' : ''}`} key={layer.id}>
                <div><strong>{layer.name}</strong><small>{layer.thickness === null ? 'semi-infinite' : `${Number(layer.thickness.toFixed(2))} nm`}</small></div>
                {layer.regions.map(region => <Button key={region.id} aria-label={layer.name} aria-pressed={inspectorOpen && region.id === structure.selectionId} onClick={() => pick(region.id)}><i style={{ background: region.color }} /><span>{region.name}</span></Button>)}
              </div>)}
            </> : dock === 'view' ? <div className="optics-view-options">
              <label><input type="checkbox" checked={display.physical} onChange={event => updateView({ physical: event.target.checked })} />Physical scale</label>
              <label><input type="checkbox" checked={display.exploded} onChange={event => updateView({ exploded: event.target.checked })} />Explode layers</label>
              <label><input type="checkbox" checked={display.showMedia} onChange={event => updateView({ showMedia: event.target.checked })} />Exterior media</label>
              <label><input type="checkbox" checked={display.isolate} onChange={event => updateView({ isolate: event.target.checked })} />Isolate selection</label>
              <label className="optics-view-range">Opacity<input aria-label="Structure opacity" type="range" min=".05" max=".9" step=".05" value={display.opacity} onChange={event => updateView({ opacity: Number(event.target.value) })} /></label>
              <p>A {5 * structure.displayUnitNm} × {2.7 * structure.displayUnitNm} nm window of laterally uniform media is shown. Exterior boxes are finite views of half-spaces. Exploded gaps, opacity and cameras change the display only. Axes: x across, y laterally, z downward. The arrow marks incident light; this is input geometry, not a computed field.</p>
            </div> : dock === 'light' ? illumination : calculation}
          </section>}
          {inspectorOpen && <section className="optics-dock optics-inspector-float" aria-label="Selected region">
            <Tooltip content="Close"><Button variant="quiet" className="optics-icon-button optics-float-close" aria-label="Close inspector" onClick={() => setInspectorOpen(false)}><Icon name="close" /></Button></Tooltip>
            {inspector}
          </section>}
        </div>
      </div>
    </section>
    <section id={`${id}-results`} className="solver-editor optics-editor optics-results-panel" aria-label="Results" aria-busy={busy}>
      <Tabs.Root value={activeView} onValueChange={setView}>
        <div className="optics-results-bar">
          <Tabs.List className="optics-results-tabs" aria-label="Result views">
            {results.map(view => <Tabs.Trigger key={view.id} value={view.id} className="ui-tab">{view.label}</Tabs.Trigger>)}
          </Tabs.List>
          <p className="optics-results-status" role="status">{status}</p>
        </div>
        {error && <Notice tone="danger" role="alert">{error}</Notice>}
        {!error && !busy && results.map(view => <Tabs.Content key={view.id} value={view.id} className="optics-results-body ui-flow">{view.content}</Tabs.Content>)}
      </Tabs.Root>
    </section>
  </div>;
}
