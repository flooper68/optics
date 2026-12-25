import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import { METHOD_PAGES, pageHref } from '../../data/method-pages';
import stored from '../../data/method-pairs.json';
import measured from '../../data/method-measurements.json';
import trapData from '../../data/method-traps.json';
import { EXPERIMENTS } from './experiments';
import { CASES, difference, solveCase } from './measured-methods';
import { PAIRS } from './method-pairs';
import { METHODS, blocker, getMethod } from './methods';
import { problems } from './model';
import { LADDER, TRAPS } from './traps';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const root = new URL('../../../', import.meta.url), file = path => existsSync(new URL(path, root)), run = (structure, method, settings) => solveCase(solve, { id: structure.name, structure }, method, settings).out;
/** The stored numbers have two or three digits. */
const same = (now, then, at) => { expect(now, at).toBeGreaterThan(then * 0.9 - 2e-5); expect(now, at).toBeLessThan(then * 1.1 + 2e-5); };

test('every method has one page, one film, one pair and one setup for the editor', () => {
  expect(METHOD_PAGES.map(p => p.id).sort()).toEqual(METHODS.map(m => m.id).sort()); expect(PAIRS.map(p => p.method).sort()).toEqual(METHODS.map(m => m.id).sort()); expect(new Set(METHOD_PAGES.map(p => p.slug)).size).toBe(METHOD_PAGES.length);
  for (const p of METHOD_PAGES) { expect(pageHref(p.id)).toBe(`/methods/${p.slug}/`); for (const f of [`src/pages/methods/${p.slug}.astro`, ...['mp4', 'webp', 'vtt'].map(e => `public/docs/methods/${p.slug}.${e}`)]) expect(file(f), f).toBe(true); expect(EXPERIMENTS[`method-${p.slug}`]().examples.map(e => e.id)).toEqual(['works', 'fails']); for (const c of p.charts) expect(measured.cases[c].rows.some(r => r.method === p.id), `${p.id} on ${c}`).toBe(true); }
});
test('the structures are valid, and a method declines only where its page says so', () => {
  for (const p of PAIRS) for (const side of ['works', 'fails']) { const s = p[side].structure, at = `${p.method} ${side}`; expect(problems(s), at).toEqual([]); const refused = side === 'fails' && stored.pairs[p.method].fails.some(r => 'refused' in r); expect(!!blocker(getMethod(p.method, s.kind), s) || refused, at).toBe(refused); expect(blocker(getMethod(p.instead.method, s.kind), s), at).toBeFalsy(); }
  for (const { doc } of EXPERIMENTS.precision().examples) { expect(problems(doc.structure)).toEqual([]); for (const r of doc.runs) expect(blocker(getMethod(r.method), doc.structure)).toBeFalsy(); }
});
describe('the errors printed on the pages come out of the solvers', () => {
  for (const p of PAIRS) test(p.method, () => {
    const d = stored.pairs[p.method], errors = {};
    for (const side of ['works', 'fails']) { const s = p[side].structure, best = run(s, p[side].reference.method, p[side].reference.settings); const first = d[side][0]; if ('refused' in first) expect(() => run(s, p.method, p.settings[0])).toThrow(); else { errors[side] = difference(run(s, p.method, p.settings[0]), best); same(errors[side], first.error, `${p.method} ${side}`); }
      if (side === 'fails') { errors.instead = difference(run(s, p.instead.method, p.instead.settings), best); same(errors.instead, d.instead.error, `${p.method} instead`); } }
    // The other method is the better choice for the case that fails.
    const worst = Math.max(...d.fails.map(r => r.error ?? Infinity)); expect(errors.instead).toBeLessThan(worst / 2);
  }, 120000);
});
test('two methods that share nothing agree on each reference', () => { for (const c of CASES.filter(c => c.check)) expect(measured.cases[c.id].check, c.id).toBeLessThan(5e-4); });
test('the four traps: the sign looks fine and the result is wrong', () => {
  for (const t of TRAPS) { const best = run(t.structure, t.reference.method, t.reference.settings), last = t.steps.at(-1), o = run(t.structure, t.method, { ...t.fixed, harmonics: last }); same(difference(o, best), trapData.traps[t.id].at(-1).error, t.id); expect(difference(o, best), t.id).toBeGreaterThan(0.09); }
  const of = id => trapData.traps[id]; expect(of('staircase').at(-1).sign).toBeLessThan(1e-4); expect(Math.max(...of('energy').map(p => p.sign))).toBeLessThan(1e-12); expect(Math.max(...of('twins').map(p => p.sign))).toBeLessThan(1e-11); expect(Math.min(...of('deep').map(p => p.error))).toBeLessThan(1e-5);
  for (const p of trapData.ladder.points) expect(run(LADDER.structure, LADDER.method, { resolution: p.setting, padding: 1 }).transmitted).toBeCloseTo(p.value, 5);
}, 120000);
test('the sensitivity table: glass rods react strongly to their inputs', () => {
  const base = LADDER.structure, t = change => { const s = structuredClone(base); change(s); return run(s, 'fem', { resolution: 40 }).transmitted; }, zero = t(() => {}); expect(zero).toBeCloseTo(0.4971, 4);
  for (const [change, moves] of [[s => { s.materials[1].model.n += 0.01; }, 0.119], [s => { s.layers[0].shapes[0].width += 6; }, 0.062], [s => { s.theta += 0.1; }, 0.034], [s => { s.layers[0].thickness += 4; }, 0.025]]) expect(t(change) - zero).toBeCloseTo(moves, 2);
}, 60000);
