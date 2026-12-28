/** Rooms like doll's houses at one hour of the day: turn them, and see which part is how warm. */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { EYE, createRoomView, scaleOf, tint, type Drawn, type RoomView as View } from '../../lib/room/view';

export interface RoomEye { turn: number; height: number; far: number }
const SCALE = `linear-gradient(90deg, ${Array.from({ length: 11 }, (_, i) => `rgb(${tint(i / 10).join(' ')})`).join(', ')})`;
export default function RoomView({ list, time, sun, air, eye, wheel, label, titles, children, onFault }: { list: Drawn[]; time: number; sun: boolean; air: boolean; eye: RefObject<RoomEye>; wheel: boolean; label: string; /** One line above each room. */ titles: ReactNode[]; children?: ReactNode; onFault: (text: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), view = useRef<View | null>(null), draw = useRef(() => {}), scale = scaleOf(list), now = useRef({ time, sun, air, scale }), [stacked, setStacked] = useState(false); now.current = { time, sun, air, scale };
  useEffect(() => {
    const el = canvas.current!; try { view.current = createRoomView(el, list); } catch { onFault('This picture needs WebGL 2, which this browser does not offer. The numbers and curves work without it.'); return; } const v = view.current; let asked = 0;
    draw.current = () => { asked ||= requestAnimationFrame(() => { asked = 0; const s = now.current; v.render({ time: s.time, ...eye.current, scale: s.scale, sun: s.sun ? 1 : 0, air: s.air ? 1 : 0 }); }); };
    const size = new ResizeObserver(() => { if (!el.clientWidth || !el.clientHeight) return; v.resize(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio, 2), [62, 52, 28]); setStacked(v.stacked); draw.current(); }); size.observe(el);
    // A browser can take the graphics memory away, above all on a phone. three.js sets itself up again; the picture has to be drawn once more.
    const back = () => draw.current(); el.addEventListener('webglcontextrestored', back);
    return () => { cancelAnimationFrame(asked); size.disconnect(); el.removeEventListener('webglcontextrestored', back); draw.current = () => {}; view.current = null; v.dispose(); };
  }, [eye, onFault]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(list); useEffect(() => { if (first.current === list || !view.current) return; first.current = list; view.current.set(list); setStacked(view.current.stacked); draw.current(); }, [list]);
  useEffect(() => { draw.current(); }, [time, sun, air, scale[0], scale[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useRef<[number, number] | null>(null), move = (turn: number, height: number) => { const e = eye.current; e.turn += turn; e.height = Math.max(-35, Math.min(80, e.height + height)); draw.current(); }, closer = (k: number) => { const e = eye.current; e.far = Math.max(EYE.far * .3, Math.min(EYE.far * 2, e.far * k)); draw.current(); };
  // React listens passively for the wheel, so the page would scroll as well.
  const zoom = useRef(closer); zoom.current = closer; useEffect(() => { const el = canvas.current!, f = (e: WheelEvent) => { if (!wheel && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom.current(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004)); }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); }, [wheel]);
  const solved = list.some(d => d.report);
  return <div className="wb-space" data-rooms={stacked ? 'stacked' : list.length}><canvas ref={canvas} tabIndex={0} role="img" aria-label={`${label} Drag or use the arrow keys to look around.`}
      onPointerDown={e => { drag.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onPointerMove={e => { if (!drag.current) return; const [x, y] = drag.current; drag.current = [e.clientX, e.clientY]; move((x - e.clientX) * .35, e.pointerType === 'touch' ? 0 : (e.clientY - y) * .3); }}
      onKeyDown={e => { const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (step) { e.preventDefault(); e.stopPropagation(); move(step[0], step[1]); } }} />
    {titles.map((t, i) => <div key={i} className="wb-room-title" data-room={i}>{t}</div>)}
    {solved && <div className="wb-space-scale"><span>Temperature</span><i style={{ background: SCALE }} /><span><span>{scale[0]}</span><span>{(scale[0] + scale[1]) / 2}</span><span>{scale[1]} °C and more</span></span></div>}
    <ul className="wb-space-key">{air && <li><i data-dot />Air. Dots at the window: fresh air</li>}{sun && <li><i data-sun />Where direct sun falls</li>}<li><i data-concrete />Concrete</li></ul>
    {children}</div>;
}
