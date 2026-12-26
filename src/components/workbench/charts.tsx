import { useEffect, useId, useRef, useState } from 'react';
import { Disclosure } from '../ui/Primitives';

/** Tracks an element's width so charts draw text at its real size. */
export function useWidth<T extends HTMLElement>(initial = 640) {
  const ref = useRef<T>(null), [width, setWidth] = useState(initial);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => { if (e.contentRect.width > 0) setWidth(e.contentRect.width); }); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, width] as const;
}
export function useLightTheme() {
  const [light, setLight] = useState(false);
  useEffect(() => { const root = document.documentElement, read = () => setLight(root.classList.contains('light')); read(); const o = new MutationObserver(read); o.observe(root, { attributes: true, attributeFilter: ['class'] }); return () => o.disconnect(); }, []);
  return light;
}
export function format(v: number | null | undefined, digits = 4): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–'; const a = Math.abs(v); if (a < 1e-12) return '0';
  return a >= 1e5 || a < 1e-4 ? v.toExponential(2).replace('-', '−').replace('e−', 'e−').replace('e+', 'e') : (a < 1 ? v.toFixed(digits + 1) : v.toPrecision(digits + 1)).replace('-', '−');
}
/** A share of the light in per cent. What is missing from 0 or 100% stays visible, because mirrors are compared by it. */
export function percent(v: number): string {
  const p = 100 * v, rest = Math.min(Math.abs(p), Math.abs(100 - p)), digits = rest < 5e-5 ? 0 : rest < 1 ? Math.min(4, 1 + Math.ceil(-Math.log10(rest))) : 1;
  return `${p.toFixed(digits).replace(/^-0$/, '0').replace('-', '−')}%`;
}
export const download = (name: string, type: string, text: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const cell = (v: string | number | null | undefined) => v === null || v === undefined ? '' : typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : String(v);
/** Lengths and angles as typed, without padding zeros. */
export const plain = (v: number) => String(Number(v.toPrecision(5))).replace('-', '−');
export function niceTicks(a: number, b: number, count: number): number[] {
  if (!(b > a)) return [a]; const raw = (b - a) / count, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p, s = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; const out: number[] = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-9; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v); return out;
}
const logTicks = (a: number, b: number) => { const lo = Math.ceil(Math.log10(a) - 1e-9), hi = Math.floor(Math.log10(b) + 1e-9); const step = Math.max(1, Math.ceil((hi - lo) / 6)); const t: number[] = []; for (let e = lo; e <= hi; e += step) t.push(10 ** e); return t.length > 1 ? t : [a, b]; };
const tickLabel = (v: number, log: boolean) => log && (v < 0.01 || v >= 1e5) ? `1e${Math.round(Math.log10(v))}`.replace('-', '−') : String(Number(v.toPrecision(log ? 2 : 6))).replace('-', '−');

export type Series = { name: string; slot: number; points: { x: number; y: number | null }[]; /** Points without a line between them. */ dots?: boolean };
export function LineChart({ title, xLabel, yLabel, series, yDomain, xLog = false, yLog = false, line, bands, ticks, height = 280, markers = false, table = true, legend = true, mark, region, rules }: {
  title: string; xLabel: string; yLabel: string; series: Series[]; yDomain?: [number, number]; xLog?: boolean; yLog?: boolean; /** Horizontal reference value. */ line?: { y: number; label: string };
  /** Shaded y intervals. */ bands?: { from: number; to: number; label: string }[]; /** Named x positions instead of numeric ticks. */ ticks?: [number, string][]; height?: number; markers?: boolean; table?: boolean; /** Without names for lines of one kind. */ legend?: boolean; /** The present value on the x axis. */ mark?: number; /** Shaded x interval. */ region?: { from: number; to: number; label: string; /** Writes the label into the interval. */ inside?: boolean }; /** Vertical lines at borders. */ rules?: number[];
}) {
  const id = useId(), [ref, width] = useWidth<HTMLDivElement>(), [hover, setHover] = useState<number | null>(null);
  const ok = (p: { x: number; y: number | null }): p is { x: number; y: number } => p.y !== null && Number.isFinite(p.y) && Number.isFinite(p.x) && (!yLog || p.y > 0) && (!xLog || p.x > 0);
  const all = series.flatMap(s => s.points.filter(ok));
  const names = [...new Map(series.map(s => [s.name, s])).values()]; const direct = legend && names.length > 1 && names.length <= 4 && width > 520;
  const m = { l: 56, r: direct ? 118 : 16, t: 12, b: 40 }; const w = Math.max(200, width);
  if (!all.length) return <figure className="wb-chart" ref={ref as never}><figcaption>{title}</figcaption><p className="wb-empty">Nothing to plot yet.</p></figure>;
  const span = (v: number[], log: boolean, fixed?: [number, number]): [number, number] => { let a = Math.min(...v), b = Math.max(...v); if (fixed) return [Math.min(fixed[0], a < fixed[0] - 1e-6 ? a : fixed[0]), Math.max(fixed[1], b > fixed[1] + 1e-6 ? b : fixed[1])]; if (log) return [10 ** Math.floor(Math.log10(a)), 10 ** Math.ceil(Math.log10(b) + (a === b ? 1e-6 : 0))]; const pad = (b - a || Math.abs(b) || 1) * 0.06; return [a - pad, b + pad]; };
  const xs = all.map(p => p.x); let [x0, x1] = [Math.min(...xs), Math.max(...xs)]; if (x0 === x1) { x0 *= 0.9; x1 = x1 * 1.1 || 1; }
  const [y0, y1] = span([...all.map(p => p.y), ...(line ? [line.y] : [])], yLog, yDomain); const f = (v: number, log: boolean) => (log ? Math.log10(v) : v);
  // Server and browser round sines and powers differently in the last digit, so places are kept to a thousandth of a pixel.
  const place = (v: number) => Number(v.toFixed(3)), X = (v: number) => place(m.l + (f(v, xLog) - f(x0, xLog)) / (f(x1, xLog) - f(x0, xLog)) * (w - m.l - m.r)), Y = (v: number) => place(height - m.b - (f(v, yLog) - f(y0, yLog)) / (f(y1, yLog) - f(y0, yLog) || 1) * (height - m.t - m.b));
  const grid = [...new Set(xs)].sort((a, b) => a - b); const near = hover === null ? null : grid.reduce((a, b) => Math.abs(X(b) - hover) < Math.abs(X(a) - hover) ? b : a);
  const xt = ticks ?? (xLog ? logTicks(x0, x1) : niceTicks(x0, x1, Math.max(3, Math.floor(w / 110)))).map(v => [v, tickLabel(v, xLog)] as [number, string]);
  const ends = direct ? names.map(s => { const p = [...s.points].reverse().find(ok); return p ? { s, y: Y(p.y) } : null; }).filter(v => v !== null).sort((a, b) => a.y - b.y) : []; ends.forEach((e, i) => { if (i && e.y < ends[i - 1].y + 15) e.y = ends[i - 1].y + 15; });
  const save = () => { const maps = names.map(s => new Map(series.filter(v => v.name === s.name).flatMap(v => v.points).map(p => [p.x, p.y]))); download(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv`, 'text/csv', [[xLabel, ...names.map(s => s.name)], ...grid.map(x => [x, ...maps.map(v => v.get(x))])].map(r => r.map(cell).join(',')).join('\n') + '\n'); };
  const at = near === null ? [] : names.map(s => ({ s, y: s.points.find(p => p.x === near)?.y ?? null }));
  return <figure className="wb-chart"><figcaption><span id={id}>{title}</span>{yLabel && <small>{yLabel}</small>}<button type="button" className="wb-csv" title="Save the values of this chart" aria-label={`Save “${title}” as CSV`} onClick={save}>CSV</button></figcaption>
    {legend && names.length > 1 && <ul className="wb-legend">{names.map(s => <li key={s.name}><i className={`wb-key wb-slot-${s.slot % 8}`} />{s.name}</li>)}</ul>}
    <div ref={ref} className="wb-chart-area" onPointerMove={e => setHover(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={height} role="img" aria-labelledby={id}>
        {region && region.to > x0 && region.from < x1 && (() => { const a = X(Math.max(x0, region.from)), b = X(Math.min(x1, region.to)); return <g><rect className="wb-region" x={a} width={b - a} y={m.t} height={height - m.t - m.b} />{region.inside && b - a > 8 * region.label.length ? <text className="wb-region-name" x={a + 8} y={m.t + 18}>{region.label}</text> : a - m.l > 90 ? <text className="wb-region-name" x={a - 8} y={m.t + 16} textAnchor="end">{region.label}</text> : width - m.r - b > 90 && <text className="wb-region-name" x={b + 8} y={m.t + 16}>{region.label}</text>}</g>; })()}
        {(yLog ? logTicks(y0, y1) : niceTicks(y0, y1, 5)).map(v => <g key={v}><line className="wb-grid" x1={m.l} x2={w - m.r} y1={Y(v)} y2={Y(v)} /><text x={m.l - 8} y={Y(v) + 4} textAnchor="end">{tickLabel(v, yLog)}</text></g>)}
        {rules?.map((v, i) => v >= x0 && v <= x1 && <line key={i} className="wb-rule" x1={X(v)} x2={X(v)} y1={m.t} y2={height - m.b} />)}
        {bands?.map(b => <g key={b.from}><rect className="wb-band" x={m.l} width={w - m.l - m.r} y={Y(b.to)} height={Math.max(0, Y(b.from) - Y(b.to))} /><text x={m.l + 8} y={(Y(b.from) + Y(b.to)) / 2 + 4}>{b.label}</text></g>)}
        {xt.map(([v, l], i) => <g key={i}>{ticks && <line className="wb-grid" x1={X(v)} x2={X(v)} y1={m.t} y2={height - m.b} />}<text x={X(v)} y={height - m.b + 18} textAnchor="middle">{l}</text></g>)}
        <line className="wb-axis" x1={m.l} x2={w - m.r} y1={height - m.b} y2={height - m.b} />
        <text className="wb-axis-label" x={(m.l + w - m.r) / 2} y={height - 4} textAnchor="middle">{xLabel}</text>
        {line && Number.isFinite(Y(line.y)) && <g><line className="wb-reference" x1={m.l} x2={w - m.r} y1={Y(line.y)} y2={Y(line.y)} /><text x={m.l + 6} y={Y(line.y) - 6}>{line.label}</text></g>}
        {series.map((s, i) => { let pen = false; const d = s.points.map(p => { if (!ok(p)) { pen = false; return ''; } const c = `${pen ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`; pen = true; return c; }).join(''); return <g key={i} className={`wb-slot-${s.slot % 8}`}>{!s.dots && <path className="wb-line" d={d} />}{(markers || s.dots || s.points.filter(ok).length < 2) && s.points.filter(ok).map((p, j) => <circle key={j} className="wb-dot" cx={X(p.x)} cy={Y(p.y)} r={s.dots && s.points.length > 60 ? 2.5 : 4} />)}</g>; })}
        {ends.map(e => <text key={e.s.name} x={w - m.r + 8} y={e.y + 4}>{e.s.name}</text>)}
        {mark !== undefined && mark >= x0 && mark <= x1 && <line className="wb-mark" x1={X(mark)} x2={X(mark)} y1={m.t} y2={height - m.b} />}
        {near !== null && <line className="wb-cross" x1={X(near)} x2={X(near)} y1={m.t} y2={height - m.b} />}
        {near !== null && at.map(({ s, y }) => y !== null && ok({ x: near, y }) && <circle key={s.name} className={`wb-dot wb-slot-${s.slot % 8}`} cx={X(near)} cy={Y(y)} r="4.5" />)}
      </svg>
      {near !== null && <div className="wb-tip" style={X(near) > w / 2 ? { right: w - X(near) + 12 } : { left: X(near) + 12 }}><strong>{ticks ? '' : `${xLabel.split(' (')[0]} ${plain(near)}`}</strong>{at.filter(v => v.y !== null).slice(0, 10).map(({ s, y }) => <span key={s.name}><i className={`wb-key wb-slot-${s.slot % 8}`} />{s.name}<b>{format(y)}</b></span>)}</div>}
    </div>
    {table && <Disclosure title="Show values"><div className="wb-scroll"><table className="wb-t"><thead><tr><th>{xLabel}</th>{names.map(s => <th key={s.name}>{s.name}</th>)}</tr></thead><tbody>{grid.map(x => <tr key={x}><td>{format(x)}</td>{names.map(s => <td key={s.name}>{format(s.points.find(p => p.x === x)?.y)}</td>)}</tr>)}</tbody></table></div></Disclosure>}
  </figure>;
}
