import { useMemo, useState } from 'react';
import { materialSpectrum, type Material } from '../lib/rcwa-materials';
import { complexRoot } from '../lib/rcwa-dispersive';

export default function RCWAMaterialDispersion({ material, index = 1, wavelength, constantRange = [193, 1700], calculationRange = '400–1700' }: { material: Material | null; index?: number; wavelength: number; constantRange?: [number, number]; calculationRange?: string }) {
  const [constantStart, constantEnd] = constantRange;
  const [basis, setBasis] = useState<'nk' | 'epsilon'>('nk');
  const [hover, setHover] = useState<number | null>(null);
  const rows = useMemo(() => {
    const original = material ? materialSpectrum(material) : [[constantStart, index * index, 0], [constantEnd, index * index, 0]];
    return original.map(([w, re, im]) => { const nk = complexRoot({ re, im }); return { wavelength: w, epsilon: [re, im], nk: [nk.re, nk.im] }; });
  }, [material, index, constantStart, constantEnd]);
  const sample = (w: number) => {
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid].wavelength > w) hi = mid; else lo = mid; }
    const f = (w - rows[lo].wavelength) / (rows[hi].wavelength - rows[lo].wavelength);
    // Interpolate epsilon first, just like the solver, then derive n/k.
    const epsilon = rows[lo].epsilon.map((v, i) => v + f * (rows[hi].epsilon[i] - v));
    const nk = complexRoot({ re: epsilon[0], im: epsilon[1] }); return { epsilon, nk: [nk.re, nk.im] };
  };
  const labels = basis === 'nk' ? ['n · refractive index', 'k · extinction coefficient'] : ['ε₁ · real permittivity', 'ε₂ · imaginary permittivity'];
  const start=rows[0].wavelength,end=rows.at(-1)!.wavelength;
  const ticks=start===193?[193,600,1100,1700]:[start,600,900,end];
  const x = (w: number) => 42 + (w - start) / (end - start) * 302;
  const inspectedWavelength = hover ?? wavelength, values = sample(inspectedWavelength)[basis];
  const panel = (component: number) => {
    const all = rows.map(r => r[basis][component]), min = Math.min(...all), max = Math.max(...all);
    const pad = Math.max((max - min) * .1, Math.abs(max) * .02, .001), lo = min - pad, hi = max + pad;
    const top = 27 + component * 111, y = (v: number) => top + 70 - (v - lo) / (hi - lo) * 70;
    const line = rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.wavelength)},${y(r[basis][component])}`).join(' ');
    return <g key={component}><text x="42" y={top - 9} className="incoh3d-plot-label">{labels[component]}</text>{[min, (min + max) / 2, max].filter((v, i, a) => a.indexOf(v) === i).map(v => <g key={v}><line x1="42" x2="344" y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".16"/><text x="36" y={y(v) + 3} textAnchor="end">{v !== 0 && Math.abs(v) < .01 ? v.toExponential(0) : Number(v.toPrecision(Math.abs(v) < 1 ? 2 : 3))}</text></g>)}<path d={line} fill="none" stroke={component ? '#ffcb6b' : '#7fdbca'} strokeWidth="1.8"/><line x1={x(wavelength)} x2={x(wavelength)} y1={top} y2={top + 70} stroke="#c792ea" strokeDasharray="3 3" opacity=".8"/><line x1={x(inspectedWavelength)} x2={x(inspectedWavelength)} y1={top} y2={top + 70} stroke="currentColor" opacity={hover === null ? 0 : .5}/><circle cx={x(inspectedWavelength)} cy={y(values[component])} r="3" fill={component ? '#ffcb6b' : '#7fdbca'}/></g>;
  };
  return <div className="incoh3d-dispersion"><div className="incoh3d-plot-heading"><h4>{rows.length>2?'Full dispersion spectrum':'Constant-index model'}</h4><div role="group" aria-label="Dispersion quantities"><button aria-pressed={basis === 'nk'} onClick={() => setBasis('nk')}>n / k</button><button aria-pressed={basis === 'epsilon'} onClick={() => setBasis('epsilon')}>ε₁ / ε₂</button></div></div><p>{start}–{end} nm · {rows.length > 2 ? `${rows.length.toLocaleString()} original samples` : 'constant optical properties'}</p>
    <svg viewBox="0 0 366 239" role="img" aria-label={`Full ${basis === 'nk' ? 'refractive index and extinction coefficient' : 'complex permittivity'} dispersion from ${start} to ${end} nanometres`} onPointerMove={event => { const rect = event.currentTarget.getBoundingClientRect(), position = (event.clientX - rect.left) / rect.width * 366; setHover(Math.max(start, Math.min(end, start + (position - 42) / 302 * (end-start)))); }} onPointerLeave={() => setHover(null)}>{panel(0)}{panel(1)}{ticks.map(w => <text key={w} x={x(w)} y="226" textAnchor="middle">{w}</text>)}<text x="344" y="238" textAnchor="end">wavelength (nm)</text></svg>
    <p className="incoh3d-plot-readout">{Math.round(inspectedWavelength)} nm · {basis === 'nk' ? 'n' : 'ε₁'} {values[0].toFixed(5)} · {basis === 'nk' ? 'k' : 'ε₂'} {values[1].toFixed(5)}</p><p>Independent vertical scales. Purple marks the calculation wavelength ({wavelength} nm). Hover to inspect the full source curve; the calculation uses {calculationRange} nm.</p>
  </div>;
}
