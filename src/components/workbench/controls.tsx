import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { formatNumericValue, parseNumericDraft } from '../../lib/numeric-input';
import { Glyph, Triangle, type GlyphName } from './icons';

/** `merge` groups the steps of one drag into a single undo step. */
type NumProps = { label: string; value: number; onChange: (v: number, merge?: string) => void; unit?: string; min?: number; max?: number; step?: number; hint?: string; disabled?: boolean; /** Width of the field in the option bars; without it the control is a row of the property panel. */ width?: number };
/** Number field. Enter or leaving the field applies the value, arrow keys step it, and dragging the label scrubs it. */
export function Num({ label, value, onChange, unit, min = -Infinity, max = Infinity, step = 1, hint, disabled, width }: NumProps) {
  const id = useId(), shown = formatNumericValue(value, 4), [draft, setDraft] = useState(shown), [seen, setSeen] = useState(shown); if (seen !== shown) { setSeen(shown); setDraft(shown); }
  const drag = useRef<{ x: number; value: number; key: string } | null>(null); const clamp = (v: number) => Number(Math.min(max, Math.max(min, v)).toFixed(6));
  // Stored values may differ from a bound by rounding.
  const slack = (v: number) => Number.isFinite(v) ? Math.abs(v) * 1e-6 : 0, parsed = parseNumericDraft(draft.replace(',', '.').replace('−', '-')); const bad = parsed === null ? 'Enter a number.' : parsed < min - slack(min) ? `At least ${formatNumericValue(min, 2)}.` : parsed > max + slack(max) ? `At most ${formatNumericValue(max, 2)}.` : null;
  // Escape puts the old value back, and the blur that follows must not apply the draft.
  const dropped = useRef(false), commit = () => { if (dropped.current) { dropped.current = false; return; } if (!bad && parsed !== null && parsed !== Number(shown)) onChange(parsed); else setDraft(shown); };
  return <div className={width ? 'wb-of' : 'wb-pr'}><label htmlFor={id} title={hint} onPointerDown={e => { if (disabled || e.button || e.pointerType === 'touch') return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, value, key: `scrub-${id}-${e.timeStamp}` }; }}
    onPointerMove={e => { const d = drag.current; if (!d || Math.abs(e.clientX - d.x) < 3) return; const v = clamp(d.value + Math.round((e.clientX - d.x) / 4) * step); if (v !== value) onChange(v, d.key); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>{label}</label>
    <span className="wb-fd" data-bad={bad ? '' : undefined}><input id={id} type="text" inputMode="decimal" autoComplete="off" value={draft} disabled={disabled} style={width ? { width } : undefined} aria-invalid={bad ? true : undefined} aria-describedby={bad ? `${id}-e` : undefined}
      onChange={e => setDraft(e.target.value)} onFocus={e => e.target.select()} onBlur={commit} onKeyDown={e => {
        if (e.key === 'Enter') commit(); if (e.key === 'Escape') { dropped.current = true; setDraft(shown); e.currentTarget.blur(); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const next = clamp((parsed ?? value) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)); setDraft(formatNumericValue(next, 4)); onChange(next, `keys-${id}`); }
      }} />{unit && <em>{unit}</em>}{bad && <span id={`${id}-e`} role="alert" className="wb-bad">{bad}</span>}</span></div>;
}
/** A few exclusive options side by side. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; disabled?: boolean; title?: string }[]; onChange: (v: T) => void }) {
  return <div className="wb-sg" role="radiogroup" aria-label={label}>{options.map((o, i) => <button key={o.value} type="button" role="radio" aria-checked={o.value === value} disabled={o.disabled} title={o.title} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)}
    onKeyDown={e => { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); for (let k = 1; k <= options.length; k++) { const n = (i + d * k + options.length * k) % options.length; if (options[n].disabled) continue; onChange(options[n].value); (e.currentTarget.parentElement!.children[n] as HTMLElement).focus(); break; } }}>{o.label}</button>)}</div>;
}
/** A labelled row of the property panel. */
export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="wb-pr"><span>{label}</span>{children}</div>;
export function Pick({ label, value, onChange, children, bare }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode; /** Only the menu, with the label for screen readers. */ bare?: boolean }) {
  const id = useId(), select = <select id={id} value={value} onChange={e => onChange(e.target.value)}>{children}</select>; return bare ? <><label htmlFor={id} className="sr-only">{label}</label>{select}</> : <div className="wb-pr"><label htmlFor={id}>{label}</label>{select}</div>;
}
export function Text({ label, value, onChange, className, bare }: { label: string; value: string; onChange: (v: string) => void; className?: string; bare?: boolean }) {
  const id = useId(), [draft, setDraft] = useState(value); useEffect(() => setDraft(value), [value]); const dropped = useRef(false), commit = () => { if (dropped.current) { dropped.current = false; return; } const v = draft.trim(); if (v && v !== value) onChange(v); else setDraft(value); };
  const input = <input id={id} className={className} type="text" autoComplete="off" value={draft} maxLength={80} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { dropped.current = true; setDraft(value); e.currentTarget.blur(); } }} />;
  return bare ? <><label htmlFor={id} className="sr-only">{label}</label>{input}</> : <div className="wb-pr"><label htmlFor={id}>{label}</label><span className="wb-fd">{input}</span></div>;
}
/** A folding section of the property panel. */
export const Section = ({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) => <details className="wb-section" open={open}><summary><Triangle />{title}</summary><div className="wb-pp">{children}</div></details>;
export const IconButton = ({ glyph, label, size, className = '', ...props }: Omit<ComponentProps<'button'>, 'children'> & { glyph: GlyphName; label: string; size?: number }) => <button type="button" className={`wb-ib ${className}`} aria-label={label} title={label} {...props}><Glyph name={glyph} size={size} /></button>;
export const Toggle = ({ glyph, on, children, ...props }: ComponentProps<'button'> & { glyph?: GlyphName; on: boolean }) => <button type="button" className="wb-tg" aria-pressed={on} {...props}>{glyph && <Glyph name={glyph} />}{children}</button>;
