/** Fields in space at one moment, with the drawing around them: turn it, cut it, follow the arrows. */
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { strength, type Look, type Recording } from '../../lib/field3d/recording';
import { createView, CURRENT, RAMPS, rampColor, type Shot, type View } from '../../lib/field3d/view';
import { FORCE, GAP, NORTH, SOUTH, TORQUE } from '../../lib/field3d/extras';

const amount = (v: number) => v === 0 ? '0' : v >= 1000 ? `${Math.round(v / 100) * 100}`.replace(/(\d)(\d{3})$/, '$1,$2') : v >= 10 ? String(Math.round(v)) : String(+v.toPrecision(2));
const hex = (v: number) => `#${v.toString(16).padStart(6, '0')}`;
export interface Eye { turn: number; height: number; far: number }
export const eyeOf = (l: Look): Eye => ({ turn: l.turn, height: l.height, far: l.far });
/** `field`: 0 for the drawing alone, then the quantities of the recording. */
/** Under a coil, the current crosses the cut from the side at a right angle. Its arrows would only be dots. */
const towards = (rec: Recording, field: number, look: Look) => !!rec.scene.coil && field === 1 && look.cut === 'y' && !!look.range;
export default function FieldView({ rec, version, time, field, look, cut, arrows, eye, onEye, wheel, label, children, onFault }: { rec: Recording; /** Goes up when the recording has grown. */ version: number; time: number; field: number; look: Look; cut: number; arrows: boolean; eye: RefObject<Eye>; /** Tells that the reader has turned the picture. */ onEye: () => void; wheel: boolean; label: string; children?: ReactNode; onFault: (text: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), draw = useRef(() => {}), now = useRef({ time, field, look, cut, arrows }); now.current = { time, field, look, cut, arrows };
  useEffect(() => {
    const el = canvas.current!; let v: View; try { v = createView(el, rec); } catch { onFault('This picture needs WebGL 2, which this browser does not offer. The numbers and curves work without it.'); return; } let asked = 0;
    const paint = () => { asked = 0; const s = now.current, t = eye.current, L = s.look, a = t.turn * Math.PI / 180, h = t.height * Math.PI / 180, far = t.far * Math.max(1, 1.25 * el.clientHeight / el.clientWidth), all = !L.range || !s.field, q = Math.max(0, s.field - 1), whole = rec.looks.find(l => !l.range), deep = Math.max(...rec.y) + 1;
      const shot: Shot = { time: s.time, quantity: q, eye: [L.target[0] + far * Math.cos(h) * Math.cos(a), L.target[1] + far * Math.cos(h) * Math.sin(a), L.target[2] + far * Math.sin(h)], target: L.target, angle: 35, cut: s.field ? L.cut : 'y', at: s.field ? L.at + s.cut : whole?.at ?? -deep, glow: !s.field ? 0 : all ? .9 : rec.quantities[q].even ? 0 : .45, face: all ? 0 : 1, ghost: .7, arrows: s.arrows && s.field && !towards(rec, s.field, L) && !(all && rec.scene.light?.quantity === q) ? 1 : 0, push: 1, light: s.field === 2 ? 0 : 1, clear: all && rec.frames[0].length > 1 ? 1 : 0, ...(all && { plane: 0 }) }; v.render(shot); };
    draw.current = () => { asked ||= requestAnimationFrame(paint); };
    const size = new ResizeObserver(() => { if (!el.clientWidth || !el.clientHeight) return; v.resize(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio, el.clientWidth > 700 ? 1.25 : 1.5)); draw.current(); }); size.observe(el);
    // A browser can take the graphics memory away, above all on a phone. three.js sets itself up again; the picture has to be drawn once more.
    const back = () => draw.current(); el.addEventListener('webglcontextrestored', back);
    return () => { cancelAnimationFrame(asked); size.disconnect(); el.removeEventListener('webglcontextrestored', back); draw.current = () => {}; v.dispose(); };
  }, [rec, rec.x, eye, onFault]);
  useEffect(() => { draw.current(); }, [time, field, look, cut, arrows, version]);
  const drag = useRef<[number, number] | null>(null), move = (turn: number, height: number) => { const e = eye.current; e.turn += turn; e.height = Math.max(look.cut === 'z' && field ? 8 : -8, Math.min(86, e.height + height)); draw.current(); onEye(); }, closer = (k: number) => { const e = eye.current; e.far = Math.max(look.far * .25, Math.min(look.far * 2, e.far * k)); draw.current(); onEye(); };
  // React listens passively for the wheel, so the page would scroll as well.
  const zoom = useRef(closer); zoom.current = closer; useEffect(() => { const el = canvas.current!, f = (e: WheelEvent) => { if (!wheel && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom.current(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004)); }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); }, [wheel]);
  const q = field ? rec.quantities[field - 1] : undefined, sc = rec.scene;
  return <div className="wb-space"><canvas ref={canvas} tabIndex={0} role="img" aria-label={`${label} Drag or use the arrow keys to look around.`}
      onPointerDown={e => { drag.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onPointerMove={e => { if (!drag.current) return; const [x, y] = drag.current; drag.current = [e.clientX, e.clientY]; move((x - e.clientX) * .35, e.pointerType === 'touch' ? 0 : (e.clientY - y) * .3); }}
      onKeyDown={e => { const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (step) { e.preventDefault(); e.stopPropagation(); move(step[0], step[1]); } }} />
    {q && <div className="wb-space-scale"><span>{q.name}</span><i style={{ background: `linear-gradient(90deg, ${Array.from({ length: 9 }, (_, i) => `rgb(${rampColor(RAMPS[field - 1], i / 8).join(' ')})`).join(', ')})` }} /><span><span>{amount(q.low)}</span><span>{amount(strength(q, .5))}</span><span>{amount(q.high)} {q.unit}</span></span></div>}
    <ul className="wb-space-key">{(sc.light ? field !== 2 && rec.arrows && !towards(rec, field, look) : !!field && sc.along.some(l => l.length > 1)) && <li><i data-flow style={{ background: `linear-gradient(90deg, transparent, rgb(${CURRENT.join(' ')}) 75%, #fff)` }} />Current, with the bright end ahead</li>}{!!field && rec.arrows && arrows && !towards(rec, field, look) && !(sc.light?.quantity === field - 1 && !look.range) && <li><svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true"><path d="M0 4h13V0l9 5-9 5V6H0z" fill="currentColor" /></svg>{sc.light?.quantity === field - 1 ? 'Direction of the current' : 'Direction of the field'}</li>}{!!sc.sources.length && <li><i />{sc.sources.length > 1 ? 'Sources' : 'Source'}</li>}{sc.coil && <li><i style={{ background: hex(sc.coil.color) }} />Coil</li>}{sc.gap && <li><svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true"><path d="M1 1h20v8H1z" fill="none" stroke={hex(GAP)} strokeWidth="1.5" /></svg>Edges of the slot</li>}{sc.magnets && <><li><i style={{ background: hex(NORTH) }} />North pole</li><li><i style={{ background: hex(SOUTH) }} />South pole</li></>}{!!sc.push?.force.length && <><li><svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true"><path d="M0 3h12V0l10 5-10 5V7H0z" fill={hex(FORCE)} /></svg>Force on the metal</li><li><svg viewBox="0 0 22 14" width="22" height="14" aria-hidden="true"><path d="M4 11A6 6 0 1 1 15 9" fill="none" stroke={hex(TORQUE)} strokeWidth="2.4" /><path d="M11 8h9l-5 6z" fill={hex(TORQUE)} /></svg>Torque on the metal</li></>}</ul>
    {children}</div>;
}
