import { useEffect, useRef, useState } from 'react';
import { Field, Input } from '../ui/Primitives';
import { formatNumericValue, parseNumericDraft } from '../../lib/numeric-input';
import '../../styles/optics-workspace.css';

/** Idle time before a slider drag is committed; release commits immediately. */
const SLIDER_COMMIT_MS = 200;

export function ParameterNumber({ label, value, min, max, step = 'any', unit = '', hint, disabled, onChange }: {
  label: string; value: number; min: number; max: number; step?: number | 'any'; unit?: string;
  hint?: string; disabled?: boolean; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(formatNumericValue(value));
  // While dragging, the slider and text show the live value; the document (and every
  // calculation that depends on it) updates only after a pause or on release.
  const [live, setLive] = useState<number | null>(null);
  const pending = useRef<number | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ value, onChange }); latest.current = { value, onChange };
  const flush = () => {
    clearTimeout(timer.current);
    const next = pending.current; pending.current = null; setLive(null);
    if (next !== null && next !== latest.current.value) latest.current.onChange(next);
  };
  useEffect(() => () => { clearTimeout(timer.current); if (pending.current !== null) latest.current.onChange(pending.current); }, []);
  useEffect(() => { if (pending.current === null) setDraft(formatNumericValue(value)); }, [value]);
  const parsed = parseNumericDraft(draft);
  const error = parsed === null ? 'Enter a finite number.' : parsed < min || parsed > max ? `Use a value from ${min} to ${max}${unit ? ` ${unit}` : ''}.` : undefined;
  const commit = () => { if (!error && parsed !== null && parsed !== value) onChange(parsed); };
  return <div className="optics-number"><Field label={`${label}${unit ? ` (${unit})` : ''}`} hint={hint} error={error}>{props => <Input {...props}
    type="text" inputMode="decimal" value={draft} disabled={disabled}
    onChange={event => setDraft(event.target.value)} onBlur={commit}
    onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
      if (event.key === 'Escape') { event.preventDefault(); setDraft(formatNumericValue(value)); }
    }} />}</Field>
    <input className="optics-range" type="range" aria-label={`${label} slider${unit ? ` (${unit})` : ''}`} min={min} max={max} step={step} value={live ?? value} disabled={disabled}
      onChange={event => {
        const next = Number(event.target.value);
        setDraft(formatNumericValue(next)); setLive(next); pending.current = next;
        clearTimeout(timer.current); timer.current = setTimeout(flush, SLIDER_COMMIT_MS);
      }}
      onPointerUp={flush} onKeyUp={flush} onBlur={flush} />
  </div>;
}
