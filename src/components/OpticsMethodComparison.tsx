import Select from './ui/Select';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { historyHref, methods, scenarios } from '../data/optics-methods';
import { getPaper, methodHref, paperHref } from '../data/optics-atlas';

export default function OpticsMethodComparison() {
  const [selected, setSelected] = useState(['rcwa', 'fem', 'fdtd']);
  const [scenario, setScenario] = useState('diffraction');
  useEffect(() => {
    function restore() {
      const raw = new URLSearchParams(window.location.search).get('compare');
      if (!raw) { setSelected(['rcwa','fem','fdtd']); setScenario('diffraction'); return; }
      const ids = [...new Set(raw.split(','))].filter(id => methods.some(m => m.id === id)).slice(0, 3);
      if (ids.length) { setSelected(ids); setScenario(scenarios.find(s => s.methods.join() === ids.join())?.id ?? 'custom'); }
    }
    restore(); window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  const update = (ids: string[], nextScenario = 'custom') => {
    setSelected(ids); setScenario(nextScenario);
    const url = new URL(window.location.href); url.searchParams.set('compare', ids.join(','));
    window.history.replaceState(null, '', url);
  };
  const chosen = selected.map(id => methods.find(m => m.id === id)!);
  return <section className="oa-comparison" aria-labelledby="comparison-title">
    <div className="oa-section-heading"><div><p className="oa-eyebrow">START WITH THE PHYSICAL QUESTION</p><h2 id="comparison-title">Side-by-side comparison</h2></div></div>
    <label className="oa-select-label" htmlFor="optics-scenario">What are you trying to model?</label>
    <Select id="optics-scenario" value={scenario} onChange={e => { const s = scenarios.find(s => s.id === e.target.value); if (s) update(s.methods, s.id); }}>
      {scenario === 'custom' && <option value="custom">Custom comparison</option>}
      {scenarios.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
    </Select>
    <p className="oa-scenario-note" aria-live="polite">{scenarios.find(s => s.id === scenario)?.why ?? 'Compare the role of each method as well as its outputs. A source model and a field solver can be complementary.'}</p>
    <details className="oa-pick-methods"><summary>Choose your own methods <span>{selected.length} / 3 selected</span></summary><fieldset><legend>Select up to three. Deselect one to make room for another.</legend><div className="oa-method-options">{methods.map(m => <label key={m.id}><input type="checkbox" checked={selected.includes(m.id)} disabled={(!selected.includes(m.id) && selected.length >= 3) || (selected.includes(m.id) && selected.length === 1)} onChange={() => update(selected.includes(m.id) ? selected.filter(id => id !== m.id) : [...selected,m.id])} /><span>{m.name}<small>{m.family}</small></span></label>)}</div></fieldset></details>
    <div className="oa-comparison-grid" style={{ '--comparison-count': chosen.length } as CSSProperties}>
      {chosen.map(m => <article className="oa-comparison-card" key={m.id}><header><p className="oa-eyebrow">{m.family}</p><h3>{m.name}</h3><p>{m.question}</p></header><dl>{[
        ['Representation',m.representation],['Outputs',m.outputs],['Best fit',m.strengths],['Cost drivers',m.cost],['Watch out for',m.limits],['How to check it',m.convergence],
      ].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><footer><a className="oa-text-link" href={methodHref(m.id)}>Method details ↓</a>{m.foundations?.length ? <a href={historyHref(m.id)}>Foundations and history ↓</a> : null}<a href={paperHref(m.papers[0].id)}>Reading note: {getPaper(m.papers[0].id).shortTitle} →</a></footer></article>)}
    </div>
  </section>;
}
