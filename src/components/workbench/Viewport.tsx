/** The drawing area: field, outlines, tools and handles in one coordinate system. */
import { useEffect, useMemo, useRef, useState, type PointerEvent as Pointer, type RefObject } from 'react';
import { isFlat, pick, signed, type Outcome, type Selection, type Shape, type Structure } from '../../lib/workbench/model';
import { addShape, drawShape, findShape, handles, insertLayer, placed, resize, sections, shapeName, totalHeight, updateLayer, updateShape, type Edited, type Handle, type ShapeTool } from '../../lib/workbench/edit';
import { FIT, frame, limitView, lit, paint, readAt, rulerMarks, zoomAt, type FieldPart, type Frame, type Picture, type View } from '../../lib/workbench/view';
import { gap } from '../../lib/workbench/sweep';
import { format, plain, useLightTheme } from './charts';
import { useSize, type FieldState } from './hooks';
import { Glyph, type GlyphName } from './icons';

export type Tool = 'select' | ShapeTool | 'layer' | 'light' | 'probe' | 'pan' | 'zoom';
export const TOOLS: { id: Tool; name: string; key: string; glyph: GlyphName; hint: string }[] = [
  { id: 'select', name: 'Select', key: 'V', glyph: 'arrow', hint: 'Click a part to select it. Drag it to move, or drag a handle to resize. Hold Shift for 1 nm steps.' },
  { id: 'block', name: 'Block', key: 'R', glyph: 'block', hint: 'Drag inside a layer to add a block. Above or below the layers, a new layer is made for it.' },
  { id: 'ellipse', name: 'Ellipse', key: 'E', glyph: 'ellipse', hint: 'Drag inside a layer to add an ellipse. Above or below the layers, a new layer is made for it.' },
  { id: 'sine', name: 'Sine', key: 'S', glyph: 'sine', hint: 'Drag inside a layer to add a sine profile. Above or below the layers, a new layer is made for it.' },
  { id: 'layer', name: 'Layer', key: 'L', glyph: 'layer', hint: 'Click a boundary to insert a layer there.' },
  { id: 'light', name: 'Light', key: 'I', glyph: 'light', hint: 'Drag to turn the light. Hold Shift for steps of 0.1°.' },
  { id: 'probe', name: 'Probe', key: 'P', glyph: 'probe', hint: 'Point at the view to read the field and the material there.' },
  { id: 'pan', name: 'Pan', key: 'H', glyph: 'hand', hint: 'Drag to move the view.' },
  { id: 'zoom', name: 'Zoom', key: 'Z', glyph: 'zoom', hint: 'Click to zoom in, hold Alt to zoom out.' },
];
export type Show = 'structure' | 're' | 'abs' | 'diff' | '3d';
export type Pane = { method: string; name: string; slot: number; state?: FieldState };
type Common = { structure: Structure; view: View; onView: (v: View) => void; show: Show; lines: boolean; hidden: Record<string, boolean>; y: number; /** Phase step from one period to the next. */ phase: number; /** Shows the wave moving. */ wave: boolean };
type Drag = { kind: 'move' | 'resize' | 'thickness' | 'draw' | 'light' | 'pan'; px: number; py: number; x: number; z: number; key: string; moved: boolean; from: Structure; handle?: Handle; id?: string; view: View };

export const partOf = (show: Show): FieldPart => show === 're' ? 're' : 'abs';
const colorOf = (s: Structure, id: string) => s.materials.find(m => m.id === id)?.color ?? 'transparent';
const nameOf = (s: Structure, id: string) => s.materials.find(m => m.id === id)?.name ?? 'no material';
const same = (a?: Picture, b?: Picture) => a && b && a.data.length === b.data.length && a.info.nx === b.info.nx ? b : undefined;
const inside = (p: [number, number][], x: number, z: number) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on; };
const repeats = (s: Structure, f: Frame, x0 = -s.period / 2) => s.kind === 'finite' ? [0, 0] as const : [Math.max(-90, Math.floor((f.toX(0) - x0) / s.period)), Math.min(90, Math.ceil((f.toX(f.w) - x0) / s.period) - 1)] as const;
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
/** What is at a point in nm: a shape, a layer or an outer medium. */
function hit(s: Structure, x: number, z: number, y: number): Selection {
  const total = totalHeight(s); if (z < 0) return { type: 'superstrate' }; if (z >= total) return { type: 'substrate' }; const p = placed(s).findLast(v => z >= v.top)!; const turns = s.kind === 'finite' ? [0] : [0, 1, -1], home = s.kind === 'finite' ? x : x - Math.round(x / s.period) * s.period;
  const q = p.layer.shapes.findLast(v => sections(s, v, p.layer.thickness, y).some(o => turns.some(t => inside(o, home + t * s.period, z - p.top)))); return q ? { type: 'shape', layer: p.layer.id, shape: q.id } : { type: 'layer', layer: p.layer.id };
}

function FieldLayer({ picture, minus, part, limit, f, s, phase, clip, dim, label, wave }: { picture: Picture; /** Lets time run. */ wave?: boolean; minus?: Picture; part: FieldPart; limit: number; f: Frame; s: Structure; phase: number; clip?: string; dim?: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), light = useLightTheme(), { info } = picture, period = info.x1 - info.x0, [from, to] = lit(s) ? [0, 0] : repeats({ ...s, period }, f, info.x0);
  useEffect(() => {
    if (!canvas.current || to < from) return; const draw = (turn: number) => paint(canvas.current!, picture, minus, part, limit || 1, light, from, to, phase, turn); draw(0); if (!wave || part !== 're') return;
    // One period of the light takes 1.6 seconds, in 32 steps.
    let last = 0, id = 0; const step = (t: number) => { const k = Math.floor(t / 50) % 32; if (k !== last && !document.hidden) { last = k; draw(-2 * Math.PI * k / 32); } id = requestAnimationFrame(step); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [picture, minus, part, limit, light, from, to, phase, wave]);
  return <div className="wb-layer" style={{ clipPath: clip }}><canvas ref={canvas} role="img" aria-label={label} data-dim={dim ? '' : undefined} style={{ left: f.X(info.x0 + from * period), top: f.Z(info.z0), width: Math.max(1, (to - from + 1) * period * f.scale), height: (info.z1 - info.z0) * f.scale }} /></div>;
}
/** Outlines, or the filled structure when no field is shown. */
function Drawing({ s, f, filled, lines, hidden, y, selection }: { s: Structure; f: Frame; filled: boolean; lines: boolean; hidden: Record<string, boolean>; y: number; selection?: Selection }) {
  const total = totalHeight(s), [from, to] = repeats(s, f); if (!filled && !lines) return null; const active = selection?.type === 'shape' ? selection.shape : '';
  return <g>{filled && <><rect width={f.w} height={Math.max(0, f.Z(0))} fill={colorOf(s, s.superstrate)} /><rect y={f.Z(total)} width={f.w} height={Math.max(0, f.h - f.Z(total))} fill={colorOf(s, s.substrate)} /></>}
    {placed(s).map(({ layer: l, top }) => <g key={l.id}>{filled && <rect y={f.Z(top)} width={f.w} height={l.thickness * f.scale} fill={colorOf(s, l.material)} />}{lines && <path className="wb-edge" d={`M0 ${f.Z(top)}H${f.w}M0 ${f.Z(top + l.thickness)}H${f.w}`} />}
      {l.shapes.map(q => hidden[q.id] ? null : sections(s, q, l.thickness, y).map((o, i) => (s.kind === 'finite' ? [0] : range(from - 1, to + 1)).map(c => <polygon key={`${q.id}${i}${c}`} className={lines ? 'wb-outline' : undefined} data-on={active === q.id && !c ? '' : undefined} fill={filled ? colorOf(s, q.material) : 'none'} points={o.map(p => `${f.X(p[0] + c * s.period).toFixed(1)},${f.Z(top + p[1]).toFixed(1)}`).join(' ')} />)))}</g>)}
    {!hidden.cell && !isFlat(s) && (s.kind === 'finite' ? <rect className="wb-cell" x={f.X(-s.period / 2)} y="1" width={s.period * f.scale} height={f.h - 2} /> : <path className="wb-cell" d={[-0.5, 0.5].map(k => `M${f.X(k * s.period)} 0V${f.h}`).join('')} />)}</g>;
}
/** Zooms with a pinch or with Ctrl and the wheel. Plain scrolling is left to the page. */
function useWheelZoom(ref: RefObject<HTMLDivElement | null>, zoom: (factor: number, x: number, y: number) => void) {
  const latest = useRef(zoom); useEffect(() => { latest.current = zoom; });
  useEffect(() => { const el = ref.current; if (!el) return; const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const b = el.getBoundingClientRect(); latest.current(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.01), e.clientX - b.left, e.clientY - b.top); }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); }, [ref]);
}
export function Tag({ pane, letter, side, children }: { pane: Pane; letter?: string; side?: 'right'; children?: string }) { return <div className="wb-tag" data-side={side}>{letter && <b>{letter}</b>}<i className={`wb-key wb-slot-${pane.slot % 8}`} />{children ?? pane.name}</div>; }
function Status({ state, name, onCalculate }: { state?: FieldState; name: string; onCalculate: () => void }) {
  if (state?.error) return <p className="wb-over" role="alert">{name}: {state.error}</p>;
  if (state?.waiting) return <p className="wb-over">{state.picture ? 'This field is out of date.' : `The field from ${name} has not been calculated.`} <button type="button" className="wb-action" onPointerDown={e => e.stopPropagation()} onClick={onCalculate}>Calculate</button></p>;
  return state?.busy && !state.picture ? <p className="wb-over" role="status">Calculating the field…</p> : null;
}

export function Viewport({ structure: s, selection, tool, show, split, lines, rulers, hidden, view, onView, y, phase, wave, snap, a, b, limit, outcome, wipe, material, onWipe, onSelect, onEdit, onApply, onTool, onCalculate, status, problem }: Common & {
  selection: Selection; tool: Tool; split: boolean; rulers: boolean; snap: number; a?: Pane; b?: Pane; /** Colour limits for the fields and for their difference. */ limit: { field: number; diff: number }; outcome?: Outcome; wipe: number; /** Material for new shapes. */ material?: string; onWipe: (v: number) => void;
  onSelect: (s: Selection) => void; onEdit: (s: Structure, merge?: string) => void; onApply: (e: Edited) => void; onTool: (t: Tool) => void; onCalculate: () => void; /** Shows the cursor position without redrawing the editor. */ status: RefObject<HTMLSpanElement | null>; problem?: string;
}) {
  const [ref, size] = useSize<HTMLDivElement>(), f = frame(s, size.w, size.h, view), total = totalHeight(s), crossed = s.kind === 'crossed', part = partOf(show), diff = show === 'diff';
  const [at, setAt] = useState<{ px: number; py: number } | null>(null), [draw, setDraw] = useState<{ x0: number; z0: number; x1: number; z1: number } | null>(null), [grab, setGrab] = useState(''), drag = useRef<Drag | null>(null), divide = useRef(false);
  const step = (v: number, fine = false) => { const q = fine ? 1 : snap || 0.1; return Number((Math.round(v / q) * q).toFixed(3)); };
  const A = a?.state?.picture, B = same(A, b?.state?.picture), other = b?.state?.picture, found = findShape(s, selection), layer = selection.type === 'layer' ? placed(s).find(p => p.layer.id === selection.layer) : undefined;
  const boxes = useMemo(() => found ? handles(found.shape, found.layer.thickness, crossed).map(h => ({ ...h, z: h.z + found.top })) : layer ? [{ id: 'n' as Handle, x: 0, z: layer.top }, { id: 's' as Handle, x: 0, z: layer.top + layer.layer.thickness }] : [], [found?.shape, found?.layer.thickness, found?.top, layer?.top, layer?.layer.thickness, crossed]); // eslint-disable-line react-hooks/exhaustive-deps
  const theta = s.theta * Math.PI / 180, tip = { x: f.X(0), y: Math.max(40, Math.min(f.h - 8, f.Z(0) - 5)) }, tail = { x: tip.x - Math.sin(theta) * 96, y: tip.y - Math.cos(theta) * 96 };
  const nearLight = (px: number, py: number) => { if (hidden.light) return false; const dx = tip.x - tail.x, dy = tip.y - tail.y, t = Math.max(0, Math.min(0.92, ((px - tail.x) * dx + (py - tail.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - tail.x - t * dx, py - tail.y - t * dy) < 9; };
  const nearHandle = (px: number, py: number) => boxes.find(h => Math.abs(f.X(h.x) - px) < 8 && Math.abs(f.Z(h.z) - py) < 8);
  const edges = [0, ...placed(s).map(p => p.top + p.layer.thickness)], nearest = (z: number) => edges.reduce((best, v, i) => Math.abs(v - z) < Math.abs(edges[best] - z) ? i : best, 0);
  const point = (e: { clientX: number; clientY: number }) => { const r = ref.current!.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
  useWheelZoom(ref, (k, px, py) => onView(zoomAt(s, f, view, k, px, py)));

  const down = (e: Pointer<HTMLDivElement>) => {
    if (e.button > 1 || (e.target as HTMLElement).closest('button')) return; const { px, py } = point(e), x = f.toX(px), z = f.toZ(py); e.currentTarget.focus({ preventScroll: true });
    const begin = (kind: Drag['kind'], more: Partial<Drag> = {}) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { kind, px, py, x, z, key: `${kind}-${e.timeStamp}`, moved: false, from: s, view, ...more }; };
    if (e.button === 1) { e.preventDefault(); return begin('pan'); }
    if (tool === 'pan') return begin('pan'); if (tool === 'zoom') return onView(zoomAt(s, f, view, e.altKey ? 1 / 1.5 : 1.5, px, py)); if (tool === 'probe') return;
    if (tool === 'layer') return onApply(insertLayer(s, nearest(z))); if (tool === 'light') { onSelect({ type: 'source' }); return begin('light'); }
    if (tool !== 'select') { setDraw({ x0: step(x, e.shiftKey), z0: z, x1: step(x, e.shiftKey), z1: z }); return begin('draw'); }
    const h = nearHandle(px, py); if (h) return begin(found ? 'resize' : 'thickness', { handle: h.id, id: found?.shape.id ?? layer?.layer.id });
    if (nearLight(px, py)) { onSelect({ type: 'source' }); return begin('light'); }
    const on = hit(s, x, z, y); onSelect(on); if (on.type === 'shape') begin('move', { id: on.shape });
  };
  const move = (e: Pointer<HTMLDivElement>) => {
    const { px, py } = point(e), x = f.toX(px), z = f.toZ(py), d = drag.current; setAt({ px, py }); if (status.current) status.current.textContent = `x ${plain(Math.round(x))}   z ${plain(Math.round(z))} nm`;
    if (!d) { const h = tool === 'select' ? nearHandle(px, py) : undefined; setGrab(h ? { n: 'ns', s: 'ns', e: 'ew', w: 'ew', ne: 'nesw', sw: 'nesw', nw: 'nwse', se: 'nwse' }[h.id] + '-resize' : tool === 'select' && (nearLight(px, py) || hit(s, x, z, y).type === 'shape') ? 'move' : ''); return; }
    if (!d.moved && Math.hypot(px - d.px, py - d.py) < 3) return; d.moved = true; const fine = e.shiftKey, find = (id?: string) => placed(d.from).flatMap(p => p.layer.shapes.map(q => ({ ...p, shape: q }))).find(v => v.shape.id === id);
    if (d.kind === 'pan') onView(limitView(s, { ...d.view, x: d.view.x - (px - d.px) / f.scale, z: d.view.z - (py - d.py) / f.scale }));
    else if (d.kind === 'light') { const dy = tip.y - py; if (dy > 2) { const v = Math.atan2(tip.x - px, dy) * 180 / Math.PI; onEdit({ ...d.from, theta: Math.max(-89, Math.min(89, fine ? Number(v.toFixed(1)) : Math.round(v))) }, d.key); } }
    else if (d.kind === 'draw') setDraw(v => v && { ...v, x1: step(x, fine), z1: z });
    else if (d.kind === 'move') { const v = find(d.id); if (v) onEdit(updateShape(d.from, d.id!, { x: Math.max(-s.period, Math.min(s.period, step(v.shape.x + x - d.x, fine))) }), d.key); }
    else if (d.kind === 'resize') { const v = find(d.id), h = v && handles(v.shape, v.layer.thickness, crossed).find(q => q.id === d.handle); if (v && h) onEdit(resize(d.from, v, h.id, h.x + x - d.x, h.z + z - d.z, q => step(q, fine)), d.key); }
    else if (d.kind === 'thickness') { const l = d.from.layers.find(q => q.id === d.id); if (l) onEdit(updateLayer(d.from, l.id, { thickness: Math.max(0, step(l.thickness + (d.handle === 'n' ? d.z - z : z - d.z), fine)) }), d.key); }
  };
  const up = () => {
    const d = drag.current; drag.current = null; if (d?.kind !== 'draw' || !draw) return; const { x0, x1, z0, z1 } = draw, wide = Math.abs(x1 - x0), target = z0 >= 0 && z0 < total ? placed(s).findLast(p => z0 >= p.top) : undefined; setDraw(null);
    // A plain click adds a shape of a sensible width where the click was.
    const t = tool as ShapeTool, click = !d.moved || wide * f.scale < 4, e = click && !target ? addShape(s, selection, t) : drawShape(s, { tool: t, x: click ? x0 : (x0 + x1) / 2, width: click ? step(s.period * 0.3) : wide, layer: target?.layer.id, side: z0 < 0 ? 'above' : 'below', thickness: Math.max(1, step(Math.abs(z1 - z0))) || 200, material });
    onApply(e); onTool('select');
  };
  const cancel = () => { drag.current = null; setDraw(null); };
  const key = (e: React.KeyboardEvent) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (e.key === 'Escape') { cancel(); onTool('select'); } if (d && found && e.target === e.currentTarget) { e.preventDefault(); onEdit(updateShape(s, found.shape.id, { x: Number((found.shape.x + d * (e.shiftKey ? 1 : snap || 1)).toFixed(3)) }), `nudge-${found.shape.id}`); } };
  const arrows = show === 'structure' && outcome && s.kind === 'grating' ? outcome.orders.flatMap(o => [o.angleR !== null && o.r > 1e-4 ? { m: o.m, a: o.angleR, v: o.r, up: true } : null, o.angleT !== null && o.t > 1e-4 ? { m: o.m, a: o.angleT, v: o.t, up: false } : null]).filter(v => v !== null) : [];
  const px = at?.px ?? 0, py = at?.py ?? 0, x = f.toX(px), z = f.toZ(py), over = at && (tool === 'probe' || tool === 'layer') ? at : null, under = over && tool === 'probe' ? hit(s, x, z, y) : null, period = s.kind === 'finite' || lit(s) ? null : s.period;
  const read = (p?: Picture, minus?: Picture) => p ? readAt(p, minus, part, x, z, period, phase) : null; const boundary = nearest(z);
  const ghost = draw && (() => { const p = draw.z0 >= 0 && draw.z0 < total ? placed(s).findLast(v => draw.z0 >= v.top) : undefined, l = Math.min(draw.x0, draw.x1), w = Math.min(s.period, Math.abs(draw.x1 - draw.x0)), top = p ? p.top : draw.z0 < 0 ? -Math.abs(draw.z1 - draw.z0) : total, h = p ? p.layer.thickness : Math.abs(draw.z1 - draw.z0); return { l, w, top, h }; })();
  const cursor = tool === 'select' ? grab || 'default' : tool === 'pan' ? 'grab' : tool === 'zoom' ? 'zoom-in' : tool === 'light' ? 'move' : 'crosshair', splitting = split && !!other && !!A && (show === 're' || show === 'abs');
  return <div ref={ref} className="wb-vp" tabIndex={0} role="group" aria-label={`Cross-section, drawn to scale. ${found ? `${shapeName(s, found.shape.id)} is selected; the left and right arrow keys move it.` : 'Parts can also be selected in the outliner.'}`} style={{ cursor, touchAction: tool === 'select' ? 'pan-y' : 'none' }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={() => { if (!drag.current) { setAt(null); if (status.current) status.current.textContent = ''; } }} onKeyDown={key} onDoubleClick={() => { if (tool === 'pan') onView(FIT); }}>
    {show !== 'structure' && A && !(diff && !B) && <FieldLayer picture={A} minus={diff ? B : undefined} part={part} limit={diff ? limit.diff : limit.field} f={f} s={s} phase={phase} wave={wave} dim={a!.state!.stale || (diff && b!.state!.stale)} label={diff ? `Difference between ${a!.name} and ${b!.name}` : `Field from ${a!.name}`} />}
    {splitting && <FieldLayer picture={other} part={part} limit={limit.field} f={f} s={s} phase={phase} wave={wave} clip={`inset(0 0 0 ${wipe}%)`} dim={b!.state!.stale} label={`Field from ${b!.name}`} />}
    <svg className="wb-svg" width={f.w} height={f.h} aria-hidden="true">
      <Drawing s={s} f={f} filled={show === 'structure'} lines={lines} hidden={hidden} y={y} selection={selection} />
      {arrows.map(o => { const r = o.a * Math.PI / 180, L = 16 + 40 * Math.sqrt(o.v), y0 = o.up ? f.Z(0) - 6 : f.Z(total) + 6, x1 = f.X(0) + Math.sin(r) * L, y1 = y0 + (o.up ? -1 : 1) * Math.cos(r) * L; return <g key={`${o.m}${o.up}`} className="wb-order"><path d={`M${f.X(0)} ${y0}L${x1} ${y1}`} markerEnd="url(#wb-tip)" /><text x={x1 + Math.sin(r) * 13} y={y1 + (o.up ? -7 : 15)} textAnchor="middle">{signed(o.m)}</text></g>; })}
      {!hidden.light && <g className="wb-light" data-on={selection.type === 'source' ? '' : undefined}><path className="wb-halo" d={`M${tail.x} ${tail.y}L${tip.x} ${tip.y}`} /><path d={`M${tail.x} ${tail.y}L${tip.x} ${tip.y}`} markerEnd="url(#wb-tip-in)" /></g>}
      {boxes.length > 0 && !(found && hidden[found.shape.id]) && (() => { const xs = boxes.map(h => f.X(h.x)), zs = boxes.map(h => f.Z(h.z)), l = layer ? 0 : Math.min(...xs), w = layer ? f.w : Math.max(...xs) - l; return <g className="wb-select"><rect x={l} y={Math.min(...zs)} width={w} height={Math.max(...zs) - Math.min(...zs)} />{boxes.map(h => <rect key={h.id} className="wb-handle" x={f.X(h.x) - 4} y={f.Z(h.z) - 4} width="8" height="8" />)}</g>; })()}
      {ghost && <g className="wb-ghost">{tool === 'ellipse' ? <ellipse cx={f.X(ghost.l + ghost.w / 2)} cy={f.Z(ghost.top + ghost.h / 2)} rx={ghost.w * f.scale / 2} ry={ghost.h * f.scale / 2} /> : <rect x={f.X(ghost.l)} y={f.Z(ghost.top)} width={ghost.w * f.scale} height={ghost.h * f.scale} />}<text x={f.X(ghost.l + ghost.w / 2)} y={f.Z(ghost.top) - 7} textAnchor="middle">{plain(ghost.w)} × {plain(step(ghost.h))} nm</text></g>}
      {over && tool === 'layer' && <path className="wb-insert" d={`M0 ${f.Z(edges[boundary])}H${f.w}`} />}
      <defs>{['wb-tip', 'wb-tip-in'].map(id => <marker key={id} id={id} viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" /></marker>)}</defs>
    </svg>
    {show !== 'structure' && a && <Tag pane={diff && b ? b : a} letter={diff ? 'A − B' : 'A'}>{diff && b ? `${a.name} minus ${b.name}` : undefined}</Tag>}{splitting && <Tag pane={b!} letter="B" side="right" />}
    {problem ? <p className="wb-over" role="alert">{problem}</p> : show !== 'structure' && <Status state={a?.state?.error || a?.state?.waiting || !(diff || split) ? a?.state : b?.state} name={(a?.state?.error || a?.state?.waiting ? a : b ?? a)?.name ?? ''} onCalculate={onCalculate} />}
    <svg className="wb-axes" width="58" height="58" viewBox="0 0 58 58" role="img" aria-label="x points right, z points down"><circle cx="16" cy="16" r="15" fill="#0A0A0B" fillOpacity=".55" /><path d="M16 16H42" stroke="#F08A55" strokeWidth="2" /><path d="M16 16V42" stroke="#6CB0F7" strokeWidth="2" /><circle cx="46" cy="16" r="7.5" fill="#F08A55" /><circle cx="16" cy="46" r="7.5" fill="#6CB0F7" /><text x="46" y="19.5">x</text><text x="16" y="49.5">z</text></svg>
    {splitting && <button type="button" role="slider" className="wb-divider" aria-label="Divider between A and B" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(wipe)} style={{ left: `${wipe}%` }} onPointerDown={e => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); divide.current = true; }} onPointerMove={e => { if (divide.current) { e.stopPropagation(); onWipe(Math.max(3, Math.min(98, point(e).px / f.w * 100))); } }} onPointerUp={() => { divide.current = false; }} onPointerCancel={() => { divide.current = false; }}
      onKeyDown={e => { const d = e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0; if (d) { e.preventDefault(); e.stopPropagation(); onWipe(Math.max(3, Math.min(98, wipe + d))); } }}><span /><span><Glyph name="grip" /></span></button>}
    {rulers && <div aria-hidden="true"><div className="wb-rx">{rulerMarks(f.toX(0), f.toX(f.w), f.scale).map(v => <span key={v} style={{ left: f.X(v) }}>{plain(v)}</span>)}{at && <i style={{ left: px }} />}</div><div className="wb-ry">{rulerMarks(f.toZ(18), f.toZ(f.h), f.scale).map(v => <span key={v} style={{ top: f.Z(v) }}>{plain(v)}</span>)}{at && <i style={{ top: py }} />}</div><div className="wb-corner" /></div>}
    {under && <div className="wb-probe" style={{ left: px > f.w - 230 ? undefined : px + 16, right: px > f.w - 230 ? f.w - px + 16 : undefined, top: Math.min(py + 14, f.h - 96) }}><span>x {plain(Math.round(x))}, z {plain(Math.round(z))} nm<b>{nameOf(s, under.type === 'shape' ? s.layers.flatMap(l => l.shapes).find(q => q.id === under.shape)!.material : under.type === 'layer' ? s.layers.find(l => l.id === under.layer)!.material : under.type === 'substrate' ? s.substrate : s.superstrate)}</b></span>
      {show !== 'structure' && a && <span><i className={`wb-key wb-slot-${a.slot % 8}`} />{diff ? 'A − B' : a.name}<b>{format(read(A, diff ? B : undefined), 3)}</b></span>}{!diff && show !== 'structure' && b && other && <span><i className={`wb-key wb-slot-${b.slot % 8}`} />{b.name}<b>{format(read(other), 3)}</b></span>}</div>}
  </div>;
}

/** One method of the comparison. All tiles share the view and, for fields, the colour scale. */
export function Tile({ structure: s, view, onView, show, lines, hidden, y, phase, wave, pane, letter, reference, limit, outcome, distance, stale, onPick, onCalculate }: Common & { pane: Pane; letter?: string; reference?: Pane; limit: { field: number; diff: number }; outcome?: Outcome; distance: number | null; stale?: boolean; onPick: () => void; onCalculate: () => void }) {
  const [ref, size] = useSize<HTMLDivElement>(500, 300), f = frame(s, size.w, size.h, view), drag = useRef<{ x: number; y: number; view: View } | null>(null), own = pane.state?.picture, diff = show === 'diff' && reference && reference.method !== pane.method ? same(own, reference.state?.picture) : undefined, part = partOf(show); const main = s.kind === 'finite' ? 'sca' : 'R', value = outcome ? pick(outcome, main) : null;
  useWheelZoom(ref, (k, px, py) => onView(zoomAt(s, f, view, k, px, py)));
  return <div ref={ref} className="wb-vp" data-picked={letter === 'B' ? '' : undefined} style={{ cursor: 'grab', touchAction: 'pan-y' }} onPointerDown={e => { if (e.button > 1 || (e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, view }; }} onPointerMove={e => { const d = drag.current; if (d) onView(limitView(s, { ...d.view, x: d.view.x - (e.clientX - d.x) / f.scale, z: d.view.z - (e.clientY - d.y) / f.scale })); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
    {show !== 'structure' && own && <FieldLayer picture={own} minus={diff} part={part} limit={diff ? limit.diff : limit.field} f={f} s={s} phase={phase} wave={wave} dim={pane.state!.stale} label={diff ? `Difference between ${pane.name} and ${reference!.name}` : `Field from ${pane.name}`} />}
    <svg className="wb-svg" width={f.w} height={f.h} aria-hidden="true"><Drawing s={s} f={f} filled={show === 'structure'} lines={lines} hidden={hidden} y={y} /></svg>
    <button type="button" className="wb-tag" onClick={onPick}>{letter && <b>{letter}</b>}<i className={`wb-key wb-slot-${pane.slot % 8}`} />{pane.name}</button>{show !== 'structure' && <Status state={pane.state} name={pane.name} onCalculate={onCalculate} />}
    <div className="wb-tag wb-tag-low" data-dim={stale ? '' : undefined}>{main === 'R' ? 'Reflected' : 'Scattering'} {format(value)}{main === 'sca' && ' nm'}<span>{letter === 'A' ? 'Reference' : distance === null ? '' : `${s.kind === 'finite' ? `${gap(100 * distance)} %` : gap(distance)} away`}</span></div></div>;
}

/** Rows of cells above each other; every row is shifted by the lattice and turned by its phase. */
function PlanField({ picture, part, limit, phase, wave, name, s, k, w, h, shift }: { picture: Picture; part: FieldPart; limit: number; phase: [number, number]; wave: boolean; name: string; s: Structure; k: number; w: number; h: number; shift: number }) {
  const canvas = useRef<HTMLCanvasElement>(null), light = useLightTheme(), high = picture.info.z1 - picture.info.z0, rows = Math.min(4, Math.ceil((h / k / high - 1) / 2)), cols = Math.min(6, Math.ceil((w / k / s.period - 1) / 2 + rows * Math.abs(shift) / s.period));
  useEffect(() => {
    const el = canvas.current, g = el?.getContext('2d'); if (!el || !g) return; const row = document.createElement('canvas'), { nx, nz } = picture.info, wide = nx * (2 * cols + 1); el.width = wide; el.height = nz * (2 * rows + 1);
    const draw = (turn: number) => { for (let j = -rows; j <= rows; j++) { paint(row, picture, undefined, part, limit || 1, light, -cols, cols, phase[0], turn + j * phase[1]); g.save(); g.translate(0, (rows - j) * nz); g.scale(1, -1); g.drawImage(row, j * shift / s.period * nx, -nz); g.restore(); } }; draw(0); if (!wave || part !== 're') return;
    let last = 0, id = 0; const step = (t: number) => { const i = Math.floor(t / 50) % 32; if (i !== last && !document.hidden) { last = i; draw(-2 * Math.PI * i / 32); } id = requestAnimationFrame(step); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [picture, part, limit, light, phase[0], phase[1], wave, rows, cols, shift, s.period]); // eslint-disable-line react-hooks/exhaustive-deps
  const width = (2 * cols + 1) * s.period * k, height = (2 * rows + 1) * high * k; return <div className="wb-layer"><canvas ref={canvas} role="img" aria-label={`Horizontal cut through the field from ${name}`} style={{ left: (w - width) / 2, top: (h - height) / 2, width, height }} /></div>;
}
/** Plan of one layer for patterns in x and y. The dashed line marks the cross-section. */
export function PlanView({ structure: s, field, selection, tool, snap, y, material, onCut, onSelect, onEdit, onApply, onTool }: { structure: Structure; /** A horizontal cut through the field, drawn behind the outlines. */ field?: { picture?: Picture; part: FieldPart; limit: number; phase: [number, number]; wave: boolean; name: string; depth: number }; selection: Selection; tool: Tool; snap: number; y: number; material?: string; onCut: (y: number) => void; onSelect: (s: Selection) => void; onEdit: (s: Structure, merge?: string) => void; onApply: (e: Edited) => void; onTool: (t: Tool) => void }) {
  const [ref, size] = useSize<HTMLDivElement>(320, 460), l = s.layers.find(v => 'layer' in selection && v.id === selection.layer) ?? s.layers.find(v => v.shapes.length) ?? s.layers[0], a = s.latticeAngle * Math.PI / 180, vx = s.periodY * Math.cos(a), vy = s.periodY * Math.sin(a);
  const k = Math.min(size.w * 0.7 / (s.period + Math.abs(vx)), size.h * 0.7 / vy), X = (x: number) => size.w / 2 + x * k, Y = (v: number) => size.h / 2 - v * k; const drag = useRef<{ kind: 'move' | 'draw' | 'cut' | 'size'; x: number; y: number; key: string; from: Structure; shape?: Shape; handle?: Handle } | null>(null), [draw, setDraw] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const corners = (q: Shape, w: number, d: number, dx = 0, dy = 0, x = q.x): [number, number][] => q.plan === 'ellipse' ? Array.from({ length: 48 }, (_, i) => { const t = i / 24 * Math.PI; return [x + dx + w / 2 * Math.cos(t), q.y + dy + d / 2 * Math.sin(t)]; }) : (q.plan === 'diamond' ? [[1, 0], [0, 1], [-1, 0], [0, -1]] : [[1, 1], [-1, 1], [-1, -1], [1, -1]]).map(([u, v]) => [x + dx + u * w / 2, q.y + dy + v * d / 2]);
  const draws = (p: [number, number][]) => p.map(v => `${X(v[0]).toFixed(1)},${Y(v[1]).toFixed(1)}`).join(' '), cells = range(-2, 2).flatMap(j => range(-3, 3).map(i => [i, j])), chosen = selection.type === 'shape' ? l?.shapes.find(q => q.id === selection.shape) : undefined, step = (v: number, fine: boolean) => { const q = fine ? 1 : snap || 0.1; return Number((Math.round(v / q) * q).toFixed(3)); };
  const marks: { id: Handle; x: number; y: number }[] = chosen ? ([['nw', -1, 1], ['n', 0, 1], ['ne', 1, 1], ['e', 1, 0], ['se', 1, -1], ['s', 0, -1], ['sw', -1, -1], ['w', -1, 0]] as [Handle, number, number][]).map(([id, u, v]) => ({ id, x: chosen.x + u * chosen.width / 2, y: chosen.y + v * chosen.depth / 2 })) : [];
  const point = (e: { clientX: number; clientY: number }) => { const r = ref.current!.getBoundingClientRect(); return { x: (e.clientX - r.left - size.w / 2) / k, y: (size.h / 2 - (e.clientY - r.top)) / k }; };
  const down = (e: Pointer<HTMLDivElement>) => {
    if (e.button || !l) return; const p = point(e), begin = (kind: NonNullable<typeof drag.current>['kind'], more = {}) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { kind, ...p, key: `plan-${kind}-${e.timeStamp}`, from: s, ...more }; };
    if (tool === 'block' || tool === 'ellipse') { const x0 = step(p.x, e.shiftKey), y0 = step(p.y, e.shiftKey); setDraw({ x0, y0, x1: x0, y1: y0 }); return begin('draw'); }
    const h = marks.find(m => Math.abs(m.x - p.x) * k < 8 && Math.abs(m.y - p.y) * k < 8); if (h) return begin('size', { shape: chosen, handle: h.id });
    const q = l.shapes.findLast(v => cells.some(([i, j]) => inside(corners(v, v.width, v.depth, i * s.period + j * vx, j * vy), p.x, p.y))); if (Math.abs(p.y - y) * k < 6 && !(q && q === chosen)) return begin('cut');
    if (q) { onSelect({ type: 'shape', layer: l.id, shape: q.id }); begin('move', { shape: q }); } else onSelect({ type: 'layer', layer: l.id });
  };
  const move = (e: Pointer<HTMLDivElement>) => {
    const d = drag.current; if (!d) return; const p = point(e), fine = e.shiftKey; if (Math.hypot(p.x - d.x, p.y - d.y) * k < 3) return; if (d.kind === 'cut') return onCut(Math.max(-vy / 2, Math.min(vy / 2, step(p.y, fine)))); if (d.kind === 'draw') return setDraw(v => v && { ...v, x1: step(p.x, fine), y1: step(p.y, fine) });
    const q = d.shape!; if (d.kind === 'move') return onEdit(updateShape(d.from, q.id, { x: Math.max(-s.period, Math.min(s.period, step(q.x + p.x - d.x, fine))), y: Math.max(-s.periodY, Math.min(s.periodY, step(q.y + p.y - d.y, fine))) }), d.key);
    // The opposite side stays where it is, and the top follows in proportion.
    const patch: Partial<Shape> = {}, h = d.handle!; if (/[ew]$/.test(h)) { const u = h.endsWith('e') ? 1 : -1, fixed = q.x - u * q.width / 2, w = Math.max(1, Math.min(s.period, u * (step(p.x, fine) - fixed))), r = q.width ? w / q.width : 1; Object.assign(patch, { width: w, topWidth: q.topWidth * r, skew: q.skew * r, x: fixed + u * w / 2 }); }
    if (/^[ns]/.test(h)) { const u = h[0] === 'n' ? 1 : -1, fixed = q.y - u * q.depth / 2, w = Math.max(1, Math.min(s.periodY, u * (step(p.y, fine) - fixed))), r = q.depth ? w / q.depth : 1; Object.assign(patch, { depth: w, topDepth: q.topDepth * r, y: fixed + u * w / 2 }); } onEdit(updateShape(d.from, q.id, patch), d.key);
  };
  const up = () => { const d = drag.current; drag.current = null; if (d?.kind !== 'draw' || !draw || !l) return; setDraw(null); const w = Math.abs(draw.x1 - draw.x0), h = Math.abs(draw.y1 - draw.y0), click = w * k < 4 || h * k < 4; onApply(drawShape(s, { tool: tool as ShapeTool, x: click ? draw.x0 : (draw.x0 + draw.x1) / 2, y: click ? draw.y0 : (draw.y0 + draw.y1) / 2, width: click ? s.period * 0.3 : w, depth: click ? s.periodY * 0.3 : h, layer: l.id, material })); onTool('select'); };
  return <div ref={ref} className="wb-vp wb-plan" style={{ touchAction: 'none', cursor: tool === 'block' || tool === 'ellipse' ? 'crosshair' : 'default' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setDraw(null); }}>
    {field?.picture && <PlanField {...field} picture={field.picture} s={s} k={k} w={size.w} h={size.h} shift={vx} />}
    <svg className="wb-svg" width={size.w} height={size.h} role="img" aria-label={`Plan of ${l ? `layer ${s.layers.indexOf(l) + 1}` : 'the structure'}, drawn to scale`}>{l && !field?.picture && <rect width={size.w} height={size.h} fill={colorOf(s, l.material)} />}
      {l && cells.map(([i, j]) => l.shapes.map(q => <polygon key={`${i} ${j} ${q.id}`} className="wb-outline" data-copy={i || j ? '' : undefined} data-on={q === chosen && !i && !j ? '' : undefined} fill={field?.picture ? 'none' : colorOf(s, q.material)} points={draws(corners(q, q.width, q.depth, i * s.period + j * vx, j * vy))} />))}
      {l?.shapes.map(q => (q.topWidth !== q.width || q.topDepth !== q.depth) && <polygon key={q.id} className="wb-outline" fill="none" points={draws(corners(q, q.topWidth, q.topDepth, 0, 0, q.x + q.skew))} />)}
      <polygon className="wb-cell" points={draws([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [u * s.period / 2 + v * vx / 2, v * vy / 2]))} />
      <g className="wb-cut"><path d={`M0 ${Y(y)}H${size.w}`} /></g>
      {marks.length > 0 && <g className="wb-select"><rect x={X(chosen!.x - chosen!.width / 2)} y={Y(chosen!.y + chosen!.depth / 2)} width={chosen!.width * k} height={chosen!.depth * k} />{marks.map(m => <rect key={m.id} className="wb-handle" x={X(m.x) - 4} y={Y(m.y) - 4} width="8" height="8" />)}</g>}
      {draw && <g className="wb-ghost">{tool === 'ellipse' ? <ellipse cx={X((draw.x0 + draw.x1) / 2)} cy={Y((draw.y0 + draw.y1) / 2)} rx={Math.abs(draw.x1 - draw.x0) * k / 2} ry={Math.abs(draw.y1 - draw.y0) * k / 2} /> : <rect x={X(Math.min(draw.x0, draw.x1))} y={Y(Math.max(draw.y0, draw.y1))} width={Math.abs(draw.x1 - draw.x0) * k} height={Math.abs(draw.y1 - draw.y0) * k} />}</g>}</svg>
    <div className="wb-tag">{field?.picture ? `${field.name} at z = ${plain(Math.round(field.depth))} nm` : 'Plan, x–y'}{!field?.picture && l && s.layers.length > 1 ? `, layer ${s.layers.indexOf(l) + 1}` : ''}</div></div>;
}
