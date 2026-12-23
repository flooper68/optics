/** Diffraction orders side by side, each as strong as the light it carries. */
import { useState, type ReactNode } from 'react';
import { format } from './charts';
import { Segments } from './controls';

export type MapOrder = { m: number; n: number; r: number; t: number; angleR: number | null; angleT: number | null };
const signed = (v: number) => v > 0 ? `+${v}` : String(v).replace('-', '−'), angle = (v: number | null) => v === null ? 'does not leave' : `${v.toFixed(1).replace('-', '−')}°`;
export function OrderMap({ orders, square, side, children }: { orders: MapOrder[]; /** Orders in x and y. */ square: boolean; /** Shows one side; without it the reader chooses. */ side?: 'r' | 't'; children?: ReactNode }) {
  const [own, setOwn] = useState<'r' | 't'>('t'), [at, setAt] = useState('0,0'), k = side ?? own, live = (o: MapOrder) => (k === 'r' ? o.angleR : o.angleT) !== null;
  // Rows and columns end at the outermost order that leaves the structure.
  const out = orders.filter(o => o.angleR !== null || o.angleT !== null), M = Math.max(0, ...out.map(o => Math.abs(o.m))), N = Math.max(0, ...out.map(o => Math.abs(o.n))), shown = orders.filter(o => Math.abs(o.m) <= M && Math.abs(o.n) <= N).sort((a, b) => b.n - a.n || a.m - b.m), on = shown.find(o => `${o.m},${o.n}` === at) ?? shown.find(o => !o.m && !o.n), name = (o: MapOrder) => square ? `(${signed(o.m)}, ${signed(o.n)})` : signed(o.m);
  return <div className="wb-stack"><div className="wb-bar">{!side && <Segments label="Side" value={own} options={[{ value: 'r', label: 'Reflected' }, { value: 't', label: 'Transmitted' }]} onChange={setOwn} />}{children}</div>
    <div className="wb-scroll"><div className="wb-orders" role="group" aria-label="Diffraction orders" style={{ gridTemplateColumns: `repeat(${2 * M + 1}, minmax(62px, 96px))` }}>{shown.map(o => <button key={`${o.m},${o.n}`} type="button" aria-pressed={o === on} disabled={!live(o)} style={{ '--share': `${live(o) ? Math.round(6 + 40 * Math.sqrt(Math.max(0, Math.min(1, o[k])))) : 0}%`, gridColumn: o.m + M + 1, gridRow: N - o.n + 1 } as React.CSSProperties} onClick={() => setAt(`${o.m},${o.n}`)}><small>{name(o)}</small><b>{live(o) ? format(o[k], 3) : '–'}</b></button>)}</div></div>
    {on && <p>Order {name(on)}: reflected {format(on.r)} at {angle(on.angleR)}, transmitted {format(on.t)} at {angle(on.angleT)}. {square ? 'The first number counts along x, the second along y.' : 'A dash marks an order that does not leave on this side.'}</p>}</div>;
}
