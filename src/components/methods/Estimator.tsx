import { useState } from 'react';
import { Field, Input, Notice, Button } from '../ui/Primitives';
import { MetricList } from '../ui/Layout';
import { estimate } from '../../lib/workbench/estimate';
type Start = { title: string; values: [string, string, string]; ratio: string };
const show = (v: number) => Number(v.toPrecision(5)).toString();
/** Three results of the reader in, the error of the finest one out. */
export default function Estimator({ starts }: { starts: Start[] }) {
  const [v, setV] = useState(starts[0].values), [ratio, setRatio] = useState(starts[0].ratio), numbers = v.map(t => t.trim() === '' ? NaN : Number(t.replace(',', '.'))) as [number, number, number], r = Number(ratio.replace(',', '.'));
  const ready = numbers.every(Number.isFinite) && r > 1 && Number.isFinite(r), e = ready ? estimate(numbers, r) : null, names = ['Coarse', 'Medium', 'Fine'];
  return <section className="estimator" aria-label="Error from three results">
    <div className="ui-cluster">{starts.map(s => <Button key={s.title} aria-pressed={s.values.every((t, i) => t === v[i]) && s.ratio === ratio} onClick={() => { setV(s.values); setRatio(s.ratio); }}>{s.title}</Button>)}</div>
    <div className="fields">{names.map((n, i) => <Field key={n} label={n}>{p => <Input {...p} inputMode="decimal" value={v[i]} onChange={q => setV(v.map((t, k) => k === i ? q.target.value : t) as Start['values'])} />}</Field>)}
      <Field label="Each step is finer by">{p => <Input {...p} inputMode="decimal" value={ratio} onChange={q => setRatio(q.target.value)} />}</Field></div>
    <div aria-live="polite">
      {!e && <Notice tone="warning">Enter three numbers and a factor above 1.</Notice>}
      {e?.kind === 'settles' && <><MetricList items={[{ label: 'Runs towards', value: show(e.limit) }, { label: 'Error of the fine result', value: `± ${show(Number(e.error.toPrecision(2)))}` }, { label: 'Observed order', value: e.order.toFixed(1) }]} />{(e.order < 0.8 || e.order > 6) && <Notice tone="warning">An order of {e.order.toFixed(1)} is unusual. Add a fourth, finer result before you trust the estimate.</Notice>}</>}
      {e?.kind === 'swings' && <Notice tone="warning">The result swings from side to side. There is no order to work with. Use the whole width of the swing as the error: ± {show(e.error)}.</Notice>}
      {e?.kind === 'equal' && <Notice tone="warning">The last two results are equal, so there is no order to work with. Enter more digits. Until then, use the step before as the error: ± {show(e.error)}.</Notice>}
      {e?.kind === 'moves' && <Notice tone="danger">The last step is not smaller than the one before. The result has not begun to settle, so no error can be given. Refine further.</Notice>}
      {e?.kind === 'still' && <Notice>Three equal results. Check that the setting really changed the calculation. If it did, the result has settled for this setting.</Notice>}
    </div>
  </section>;
}
