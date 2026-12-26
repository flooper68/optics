/** Plays a stored calculation in space: turn it, move the cut, drag through time. */
import { useEffect, useId, useRef, useState } from 'react';
import { load, read, strength, type Look, type Part, type Recording } from '../lib/field3d/recording';
import { createView, CURRENT, RAMPS, rampColor, type Shot, type View } from '../lib/field3d/view';
import './field-player.css';

const ink = (v: number) => Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : Math.abs(v) < .0005 ? '0' : Math.abs(v) < .1 ? v.toFixed(3) : v.toFixed(2);
const amount = (v: number) => v === 0 ? '0' : v >= 1000 ? `${Math.round(v / 100) * 100}`.replace(/(\d)(\d{3})$/, '$1,$2') : v >= 10 ? String(Math.round(v)) : v.toPrecision(1);

/** How much slower than life it runs, in words. */
const slower = (p: Part) => { const v = p.seconds / ((p.to - p.from) * 1e-12), [name, unit] = v >= 1e9 ? ['billion', 1e9] : v >= 1e6 ? ['million', 1e6] : ['thousand', 1e3]; return `slowed down ${Math.round(v / (unit as number))} ${name} times`; };

/** `start`: moment in ps, and the quantity to begin with. */
export default function FieldPlayer({ src, label, start = 0, first = 0 }: { src: string; label: string; start?: number; first?: number }) {
  const id = useId(), canvas = useRef<HTMLCanvasElement>(null), view = useRef<View | null>(null), turn = useRef({ angle: 0, height: 0, far: 1 }), draw = useRef(() => {});
  const [rec, setRec] = useState<Recording | null>(null), [fault, setFault] = useState(''), [wanted, setWanted] = useState(false);
  const [time, setTime] = useState(start), [chosen, setPart] = useState(0), [playing, setPlaying] = useState(false), [quantity, setQuantity] = useState(first), [seen, setLook] = useState(0), [cut, setCut] = useState(0), [arrows, setArrows] = useState(true);
  const part = rec?.parts[chosen], look = rec?.looks[seen];
  const now = useRef({ time, quantity, look, cut, arrows }); now.current = { time, quantity, look, cut, arrows };

  // The recording is large, so it loads when the figure comes near the screen.
  useEffect(() => { const el = canvas.current!; const seen = new IntersectionObserver(list => { if (list.some(e => e.isIntersecting)) { setWanted(true); seen.disconnect(); } }, { rootMargin: '300px' }); seen.observe(el); return () => seen.disconnect(); }, []);
  useEffect(() => { if (!wanted) return; let live = true; load(src).then(r => { if (!live) return; const l = r.looks[0]; turn.current = { angle: l.turn, height: l.height, far: l.far }; setRec(r); }).catch(() => live && setFault('The stored calculation could not be loaded. Reload the page to try again.')); return () => { live = false; }; }, [wanted, src]);
  useEffect(() => {
    if (!rec) return; const el = canvas.current!; let v: View; try { v = createView(el, rec); } catch { setFault('This picture needs WebGL 2, which this browser does not offer. The film on this page shows the same calculation.'); return; }
    view.current = v; let asked = 0;
    const paint = () => { asked = 0; const s = now.current, t = turn.current, L = s.look!, a = t.angle * Math.PI / 180, h = t.height * Math.PI / 180, wide = el.clientWidth / el.clientHeight, far = t.far * Math.max(1, 1.25 / wide), all = !L.range;
      const shot: Shot = { time: s.time, quantity: s.quantity, eye: [L.target[0] + far * Math.cos(h) * Math.cos(a), L.target[1] + far * Math.cos(h) * Math.sin(a), L.target[2] + far * Math.sin(h)], target: L.target, angle: 35, cut: L.cut, at: L.at + s.cut, glow: all ? .9 : rec.quantities[s.quantity].even ? 0 : .45, face: all ? 0 : 1, ghost: .7, arrows: s.arrows ? 1 : 0, ...(all && { plane: 0 }) }; v.render(shot); };
    draw.current = () => { asked ||= requestAnimationFrame(paint); };
    const size = new ResizeObserver(() => { if (!el.clientWidth) return; v.resize(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio, el.clientWidth > 700 ? 1.25 : 1.5)); draw.current(); }); size.observe(el);
    // A browser can take the graphics memory away, above all on a phone. three.js sets itself up again; the picture has to be drawn once more.
    const back = () => draw.current(); el.addEventListener('webglcontextrestored', back);
    return () => { cancelAnimationFrame(asked); size.disconnect(); el.removeEventListener('webglcontextrestored', back); draw.current = () => {}; view.current = null; v.dispose(); };
  }, [rec]);
  useEffect(() => { draw.current(); }, [time, quantity, look, cut, arrows, rec]);
  useEffect(() => {
    if (!playing || !part) return; const { from, to, seconds } = part; let last = 0, frame = 0;
    const tick = (t: number) => { if (last) { const next = now.current.time + (to - from) / seconds * Math.min(.1, (t - last) / 1000); now.current.time = next > to ? from : next; setTime(now.current.time); } last = t; frame = requestAnimationFrame(tick); }; frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [playing, part]);

  const move = (angle: number, height: number) => { turn.current.angle += angle; turn.current.height = Math.max(look?.cut === 'z' ? 8 : -8, Math.min(86, turn.current.height + height)); draw.current(); };
  const drag = useRef<[number, number] | null>(null), from = part?.from ?? 0, to = part?.to ?? 1, q = rec?.quantities[quantity], c = rec?.curves;
  const choose = (next: Look) => { setLook(rec!.looks.indexOf(next)); setCut(0); turn.current = { angle: next.turn, height: next.height, far: next.far }; };
  return <figure className="field-player ui-figure">
    <div className="fp-stage">
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={`${label} Drag or use the arrow keys to look around.`}
        onPointerDown={e => { drag.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onPointerMove={e => { if (!drag.current) return; const [x, y] = drag.current; drag.current = [e.clientX, e.clientY]; move((x - e.clientX) * .35, e.pointerType === 'touch' ? 0 : (e.clientY - y) * .3); }}
        onKeyDown={e => { const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (step) { e.preventDefault(); move(step[0], step[1]); } }} />
      {!rec && <p className="fp-wait" role="status">{fault || 'Loading the calculation…'}</p>}
      {rec && fault && <p className="fp-wait" role="alert">{fault}</p>}
      {q && <div className="fp-scale"><span>{q.name}</span><i style={{ background: `linear-gradient(90deg, ${Array.from({ length: 9 }, (_, i) => `rgb(${rampColor(RAMPS[quantity], i / 8).join(' ')})`).join(', ')})` }} /><span className="fp-ends"><span>{amount(q.low)}</span><span>{amount(strength(q, .5))}</span><span>{amount(q.high)} {q.unit}</span></span></div>}
      {rec && <ul className="fp-key">{rec.scene.flows.length > 0 && <li><i className="glow" style={{ background: `linear-gradient(90deg, transparent, rgb(${CURRENT.join(' ')}) 75%, #fff)` }} />Current, with the bright end ahead</li>}{rec.arrows && arrows && <li><svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true"><path d="M0 4h13V0l9 5-9 5V6H0z" fill="currentColor" /></svg>Direction of the field</li>}{rec.scene.sources.length > 0 && <li><i />{rec.scene.sources.length > 1 ? 'Sources' : 'Source'}</li>}</ul>}
      <div className="fp-clock"><output htmlFor={`${id}-t`} aria-live="off">{time < 1000 ? `${Math.round(time)} ps` : `${(time / 1000).toFixed(2)} ns`}</output><span>{part && slower(part)}</span></div>
    </div>
    <div className="fp-time"><button type="button" className="ui-button" onClick={() => setPlaying(!playing)} disabled={!rec}>{playing ? 'Pause' : 'Play'}</button><label className="fp-hide" htmlFor={`${id}-t`}>Time</label><input id={`${id}-t`} type="range" min={from} max={to} step={part?.step ?? 1} value={Math.min(time, to)} disabled={!rec} aria-valuetext={`${Math.round(time)} picoseconds`} onChange={e => { setPlaying(false); setTime(+e.target.value); }} /></div>
    {rec && part && look && <div className="fp-controls">
      {rec.parts.length > 1 && <Pick name="Part" options={rec.parts.map(p => p.name)} value={part.name} onChange={(_, k) => { setPart(k); if (time > rec.parts[k].to) setTime(rec.parts[k].from); }} />}
      <Pick name="Colour" options={rec.quantities.map(v => v.name)} value={rec.quantities[quantity].name} onChange={(_, k) => setQuantity(k)} />
      <Pick name="View" options={rec.looks.map(l => l.name)} value={look.name} onChange={(_, k) => choose(rec.looks[k])} />
      {rec.arrows && <Pick name="Arrows" options={['On', 'Off']} value={arrows ? 'On' : 'Off'} onChange={v => setArrows(v === 'On')} />}
      {look.range && <label className="fp-cut">Place of the cut <output aria-live="off">{cut.toFixed(1)} mm</output><input type="range" min={look.range[0]} max={look.range[1]} step={.5} value={cut} onChange={e => setCut(+e.target.value)} /></label>}
    </div>}
    {c && <dl className="ui-metrics fp-now">{c.list.map(l => <div key={l.name}><dt>{l.name}</dt><dd>{ink(read(c.times, l.values, time))} {l.unit}</dd></div>)}</dl>}
  </figure>;
}
function Pick({ name, options, value, onChange }: { name: string; options: string[]; value: string; onChange: (v: string, k: number) => void }) {
  return <fieldset className="fp-pick"><legend>{name}</legend>{options.map((o, k) => <button key={o} type="button" aria-pressed={o === value} onClick={() => onChange(o, k)}>{o}</button>)}</fieldset>;
}
