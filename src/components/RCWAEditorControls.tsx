import Select from './ui/Select';
import { formatNumericValue, parseNumericDraft } from '../lib/numeric-input';
import { useEffect, useState } from 'react';
import { MATERIALS, type Material } from '../lib/rcwa-materials';
export function EditorNumber({ label, value, min, max, step = 1, unit = '', hint, onChange }: {
  label: string; value: number; min: number; max: number; step?: number | 'any'; unit?: string; hint?: string; onChange: (value: number) => void;
}) {
  const format = (value: number) => formatNumericValue(value, 6);
  const [draft, setDraft] = useState(format(value));
  useEffect(() => setDraft(format(value)), [value]);
  const commit = () => {
    if (draft === format(value)) return;
    const parsed = parseNumericDraft(draft);
    if (parsed !== null) { const bounded = Math.max(min, Math.min(max, parsed)); setDraft(format(bounded)); onChange(bounded); }
    else setDraft(format(value));
  };
  return <div className="solver-number"><div><label>{label}</label><span><input aria-label={`${label} value`} type="number" inputMode="decimal" min={min} max={max} step={step} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { commit(); e.currentTarget.blur(); } if (e.key === 'Escape') setDraft(format(value)); }}/><small>{unit}</small></span></div><input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)}/>{hint && <p>{hint}</p>}</div>;
}
export function EditorMaterial({ value, onChange, substrate = false }: { value: Material; onChange: (material: Material) => void; substrate?: boolean }) {
  return <label className="solver-select">Material in this region<Select aria-label="Selected region material" value={value} onChange={e => onChange(e.target.value as Material)}>{MATERIALS.filter(m => !substrate || ['air', 'CCL_grid_substrate', 'substrate_cauchy'].includes(m.id)).map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</Select></label>;
}
