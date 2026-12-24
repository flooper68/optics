/** Controls and frame of the figures on the pages about measurements. */
import { useId, type ReactNode } from 'react';
import { Figure, MetricList } from '../ui/Layout';
import { LineChart, type Series } from '../workbench/charts';
import '../workbench/workbench.css';
import './measure.css';

export const plain = (v: number, digits = 4) => !Number.isFinite(v) ? '–' : /* rounding noise */ Math.abs(v) < 1e-12 ? '0' : Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? power(v, digits) : String(Number(v.toPrecision(digits))).replace('-', '−');
const HIGH = '⁰¹²³⁴⁵⁶⁷⁸⁹', power = (v: number, digits: number) => { const [m, e] = v.toExponential(Math.max(0, Math.min(3, digits - 1))).split('e'); return `${String(Number(m)).replace('-', '−')} · 10${e.replace('+', '').replace('-', '⁻').replace(/\d/g, d => HIGH[+d])}`; };
export const percent = (v: number, digits = 3) => `${plain(100 * v, digits)} %`;

/** `log` moves in equal factors; the ends are then the powers of ten. */
export function Slide({ label, value, onChange, min, max, step, unit = '', log = false, show }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step: number; unit?: string; log?: boolean; show?: (v: number) => string }) {
  const id = useId(), text = show ? show(value) : `${plain(value)}${unit === '°' ? unit : unit && ` ${unit}`}`; return <div className="ms-slide"><label htmlFor={id}>{label}</label><output htmlFor={id}>{text}</output>
    <input id={id} type="range" min={min} max={max} step={step} value={log ? Math.log10(value) : value} aria-valuetext={text} onChange={e => onChange(log ? Number((10 ** +e.target.value).toPrecision(3)) : +e.target.value)} /></div>;
}
export function Choose<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const id = useId(); return <div className="ms-slide"><label htmlFor={id}>{label}</label><select id={id} className="ui-input" value={value} onChange={e => onChange(e.target.value as T)}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></div>;
}
export const Tick = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => <label className="ms-tick"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} /> {label}</label>;
export const Frame = ({ title, caption, controls, children, metrics }: { title: string; caption: ReactNode; controls: ReactNode; children?: ReactNode; metrics?: { label: ReactNode; value: ReactNode; detail?: ReactNode }[] }) => <Figure title={title} caption={caption} className="ms-figure"><div className="ms-controls">{controls}</div>{children}{metrics && <MetricList items={metrics} />}</Figure>;
export const Charts = ({ children }: { children: ReactNode }) => <div className="wb-theme ms-charts">{children}</div>;
export const line = (name: string, slot: number, x: number[], y: (number | null)[], dots = false): Series => ({ name, slot, dots, points: x.map((v, i) => ({ x: v, y: y[i] })) });
export const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
export { LineChart };
