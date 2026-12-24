/** How the first light of a laser leaves the chip, with and without mirrors. Everything is calculated while the slider moves. */
import { useMemo, useState } from 'react';
import { Figure, MetricList } from './ui/Layout';
import { hostOf, leaving, power, share } from '../lib/workbench/dipoles';
import { bareChip, flatLaser } from '../lib/workbench/experiments';

const W = 640, H = 300, LEFT = 56, BOTTOM = 40, WIDE = 30, STEPS = 600, TOPS = [0.01, 0.02, 0.04, 0.1, 0.2, 0.4, 1, 2, 4, 10, 20, 40, 100, 200];
export function DipoleFigure() {
  const [wavelength, setWavelength] = useState(980.98), [mirrors, setMirrors] = useState(true);
  const hosts = useMemo(() => ({ laser: hostOf(flatLaser(), 'well')!, bare: hostOf(bareChip(), 'well')! }), []), host = mirrors ? hosts.laser : hosts.bare;
  const result = useMemo(() => { const curve = Array.from({ length: STEPS + 1 }, (_, i) => { const t = i / STEPS * WIDE; return [t, leaving(host, wavelength, t * Math.PI / 180) / Math.max(1e-9, Math.sin(Math.max(t, 1e-4) * Math.PI / 180) * 2 * Math.PI)] as const; }); curve[0] = [0, curve[1][1]]; return { curve, total: power(host, wavelength, 1500), near: share(host, wavelength, 5, 1500), up: share(host, wavelength, 90, 3000) }; }, [host, wavelength]);
  const most = Math.max(...result.curve.map(p => p[1])), top = TOPS.find(v => v >= most) ?? 400, x = (t: number) => LEFT + (W - LEFT - 12) * t / WIDE, y = (v: number) => 14 + (H - BOTTOM - 14) * (1 - v / top), percent = (v: number) => `${v < 0.001 ? (v * 100).toFixed(3) : (v * 100).toFixed(1)} %`;
  return <Figure title="Light that leaves on top, by direction" caption="Light per unit of solid angle, divided by all the light of the same dipole in plain material. The axis on the left changes with the curve.">
    <div className="ui-cluster">
      <label>Wavelength {wavelength.toFixed(2)} nm<br /><input type="range" min={976} max={986} step={0.02} value={wavelength} onChange={e => setWavelength(+e.target.value)} style={{ width: 'min(320px, 80vw)' }} /></label>
      <label><input type="checkbox" checked={mirrors} onChange={e => setMirrors(e.target.checked)} /> With both mirrors</label>
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Light by angle at ${wavelength.toFixed(2)} nm ${mirrors ? 'between the mirrors' : 'in a bare chip'}. The highest value is ${most.toPrecision(2)}.`} style={{ width: '100%', height: 'auto', fontSize: 13 }}>
      {[0, 0.5, 1].map(k => <g key={k}><line x1={LEFT} x2={W - 12} y1={y(k * top)} y2={y(k * top)} stroke="currentColor" opacity={k ? 0.15 : 0.5} /><text x={LEFT - 8} y={y(k * top) + 4} textAnchor="end" fill="currentColor">{+(k * top).toPrecision(2)}</text></g>)}
      {[0, 10, 20, 30].map(t => <text key={t} x={x(t)} y={H - 18} textAnchor={t === 30 ? 'end' : 'middle'} fill="currentColor">{t}°</text>)}
      <text x={W - 12} y={H - 2} textAnchor="end" fill="currentColor">Angle from the axis</text>
      <path d={`M${result.curve.map(([t, v]) => `${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`} fill="none" stroke="var(--color-accent)" strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
    <MetricList items={[{ label: 'All light, against plain material', value: result.total.toFixed(3) }, { label: 'Share that leaves within 5°', value: percent(result.near) }, { label: 'Share that leaves on top', value: percent(result.up) }]} />
  </Figure>;
}
