/** Start from an empty structure, a file, a template or an example with a known answer. */
import { useState, type ReactNode } from 'react';
import { Dialog as D } from 'radix-ui';
import { placed, planAt, sections, totalHeight } from '../../lib/workbench/edit';
import { ends, isAlone, type Kind, type Structure } from '../../lib/workbench/model';
import { EXAMPLES, type Example } from '../../lib/workbench/published';
import { TEMPLATES } from '../../lib/workbench/templates';
import { FORMS, type Form } from '../../lib/space/model';
import { Glyph } from './icons';
import { Source } from './results';

const KINDS: { kind: Kind; label: string }[] = [{ kind: 'grating', label: 'Grating' }, { kind: 'crossed', label: '3D pattern' }, { kind: 'finite', label: 'Long object' }, { kind: 'body', label: '3D object' }];
/** Single objects seen at an angle from above, each as a stack of its outlines. */
function Solid({ structure: s, color }: { structure: Structure; color: (id: string) => string }) {
  const total = totalHeight(s), at = ([x, y]: [number, number], z: number): [number, number] => [x, y * 0.42 - z * 0.9], steps = 26, list = placed(s).flatMap(({ layer: l, top }) => l.shapes.map(q => { const [up, low] = ends(q, l.thickness); return { q, rings: Array.from({ length: steps + 1 }, (_, i) => { const d = 1 - i / steps; return planAt(q, d, 32).map(p => at(p, total - top - up - d * (low - up))); }) }; })).sort((a, b) => a.q.y - b.q.y);
  const all = list.flatMap(o => o.rings.flat()), [x0, x1, y0, y1] = [Math.min(...all.map(p => p[0])), Math.max(...all.map(p => p[0])), Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[1]))], h = Math.max((y1 - y0) * 1.5, (x1 - x0) * 0.8), w = 2 * h, floor = s.substrate !== s.superstrate, half = (x1 - x0) * 0.95, text = (p: [number, number][]) => p.map(v => v.map(n => n.toFixed(1)).join()).join(' ');
  return <svg viewBox={`${(x0 + x1) / 2 - w / 2} ${(y0 + y1) / 2 - h / 2} ${w} ${h}`} aria-hidden="true">{floor && <polygon fill={color(s.substrate)} className="wb-outline" points={text(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as [number, number][]).map(([a, b]) => at([a * half, b * half * 0.8], 0)))} />}{list.map(({ q, rings }) => <g key={q.id} fill={color(q.material)}>{rings.map((r, i) => <polygon key={i} className={q.profile === 'trapezoid' && (i === 0 || i === steps) ? 'wb-outline' : undefined} points={text(r)} />)}</g>)}</svg>;
}
/** Patterns in x and y are shown from above, everything else in cross-section. */
function Thumb({ structure: s }: { structure: Structure }) {
  const color = (id: string) => s.materials.find(m => m.id === id)?.color ?? 'transparent';
  if (s.kind === 'body') return <Solid structure={s} color={color} />;
  if (s.kind === 'crossed') { const l = s.layers.find(v => v.shapes.length)!, w = s.periodY * 3.2, h = w / 2; return <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true"><rect x={-w / 2} y={-h / 2} width={w} height={h} fill={color(l.material)} />{[-2, -1, 0, 1, 2].flatMap(i => [-1, 0, 1].flatMap(j => l.shapes.map(q => { const at = (d: number) => planAt(q, d, 40).map(([x, y]) => `${(x + i * s.period).toFixed(1)},${(y + j * s.periodY).toFixed(1)}`), low = at(q.profile === 'ellipse' ? 0.5 : 1), top = at(0), tip = q.profile === 'trapezoid' && q.topWidth === 0; return <g key={`${i}${j}${q.id}`}><polygon points={low.join(' ')} fill={color(q.material)} className="wb-outline" />{tip && q.plan !== 'ellipse' && <path className="wb-outline" d={low.map((p, k) => `M${p}L${top[k]}`).join('')} />}</g>; })))}</svg>; }
  const t = totalHeight(s), h = Math.max(t * 1.9, s.period * 0.8), w = 2 * h, z0 = (t - h) / 2, turns = isAlone(s.kind) ? [0] : [-3, -2, -1, 0, 1, 2, 3];
  return <svg viewBox={`${-w / 2} ${z0} ${w} ${h}`} aria-hidden="true"><rect x={-w / 2} y={z0} width={w} height={-z0} fill={color(s.superstrate)} /><rect x={-w / 2} y={t} width={w} height={h} fill={color(s.substrate)} />{placed(s).map(({ layer: l, top }) => <g key={l.id}><rect x={-w / 2} y={top} width={w} height={l.thickness} fill={color(l.material)} />{l.shapes.flatMap(q => sections(s, q, l.thickness).flatMap((o, i) => turns.map(c => <polygon key={`${q.id}${i}${c}`} className="wb-outline" fill={color(q.material)} points={o.map(p => `${(p[0] + c * s.period).toFixed(1)},${(top + p[1]).toFixed(1)}`).join(' ')} />)))}</g>)}</svg>;
}
function Poles({ size }: { size: number }) { return <><rect className="wb-thumb-north" x={-size / 2} y={-size / 2} width={size} height={size / 2} /><rect className="wb-thumb-south" x={-size / 2} y="0" width={size} height={size / 2} /></>; }
/** Templates by kind of device, then the examples. */
const GROUPS: { title: string; list: Example[] }[] = [...[...new Set(TEMPLATES.map(t => t.group))].map(g => ({ title: `Templates: ${g[0].toLowerCase()}${g.slice(1)}`, list: TEMPLATES.filter(t => t.group === g) })), { title: 'Examples with a known answer', list: EXAMPLES }], ALL: Example[] = GROUPS.flatMap(g => g.list);
/** A structure in time from the side: plates, wires and sources, or a magnet beside its metal. */
const THUMBS: Record<Form, ReactNode> = {
  loop: <g transform="translate(-7 0)"><path className="wb-thumb-wire" d="M0 -.8V-10.5H22V-1.6M0 .8V10.5H22V1.6" /><path className="wb-thumb-plate" d="M-10 -1H10M-10 1H10" /><rect className="wb-thumb-source" x="20.6" y="-1.6" width="2.8" height="3.2" /></g>,
  straight: <><path className="wb-thumb-wire" d="M0 -.8V-10M0 .8V10" /><path className="wb-thumb-plate" d="M-10 -1H10M-10 1H10" /><rect className="wb-outline" fill="none" x="-20" y="-12" width="40" height="24" />{[-11, 8.8].map(y => <rect key={y} className="wb-thumb-source" x="-1.4" y={y} width="2.8" height="2.4" />)}</>,
  plate: <>{Array.from({ length: 8 }, (_, k) => <g key={k} transform={`translate(0 -3) rotate(${45 * k}) translate(7.6 0) rotate(${-90 * k})`}><Poles size={3.8} /></g>)}<rect className="wb-thumb-metal" x="-22" y="9" width="44" height="3" /></>,
  ball: <><circle className="wb-thumb-metal" cx="9" cy="0" r="8" /><g transform="translate(-13 0) rotate(-24)"><Poles size={9} /></g></>,
};
const SpaceThumb = ({ form }: { form: Form }) => <svg viewBox="-30 -15 60 30" aria-hidden="true">{THUMBS[form]}</svg>;
export function NewDialog({ open, onOpenChange, onEmpty, onExample, onSpace, onFile }: { open: boolean; onOpenChange: (v: boolean) => void; onEmpty: (k: Kind) => void; onSpace: (f: Form) => void; onExample: (id: string) => void; onFile: () => void }) {
  const [chosen, setChosen] = useState(ALL[0].id), form = (Object.keys(FORMS) as Form[]).find(f => `space-${f}` === chosen), example = ALL.find(e => e.id === chosen) ?? ALL[0], start = () => form ? onSpace(form) : onExample(chosen); const close = (act: () => void) => () => { onOpenChange(false); act(); };
  return <D.Root open={open} onOpenChange={onOpenChange}><D.Portal><D.Overlay className="wb-shade" /><D.Content className="wb-theme wb-dialog" aria-describedby={undefined}><div className="wb-hd"><D.Title>New structure</D.Title><span className="wb-gap" /><D.Close className="wb-ib" aria-label="Close"><Glyph name="close" /></D.Close></div>
    <div className="wb-new"><div><div className="wb-gr">Empty</div>{KINDS.map(k => <button key={k.kind} type="button" className="wb-mt" onClick={close(() => onEmpty(k.kind))}>{k.label}</button>)}<div className="wb-gr">Open</div><button type="button" className="wb-mt" onClick={close(onFile)}>From a file</button></div>
      <div>{GROUPS.map((g, i) => <div key={g.title} className="wb-shelf"><div className="wb-gr" id={`wb-shelf-${i}`}>{g.title}</div><div className="wb-thumbs" role="group" aria-labelledby={`wb-shelf-${i}`}>{g.list.map(e => <button key={e.id} type="button" className="wb-th" aria-pressed={e.id === chosen} onClick={() => setChosen(e.id)} onDoubleClick={close(() => onExample(e.id))}><Thumb structure={e.structure} /><span>{e.title}</span></button>)}</div></div>)}
        <div className="wb-shelf"><div className="wb-gr" id="wb-shelf-time">Fields in time</div><div className="wb-thumbs" role="group" aria-labelledby="wb-shelf-time">{(Object.keys(FORMS) as Form[]).map(f => <button key={f} type="button" className="wb-th" aria-pressed={f === form} onClick={() => setChosen(`space-${f}`)} onDoubleClick={close(() => onSpace(f))}><SpaceThumb form={f} /><span>{FORMS[f].name}</span></button>)}</div></div></div></div>
    <div className="wb-dialog-foot"><p>{form ? FORMS[form].about : example.detail}. {!form && example.published ? <>Checked against <Source id={example.published.source} />.</> : ''}</p><D.Close className="wb-action">Cancel</D.Close><button type="button" className="wb-primary" onClick={close(start)}>Open</button></div></D.Content></D.Portal></D.Root>;
}
