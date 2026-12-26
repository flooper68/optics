import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { existsSync, readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import { METHOD_PAGES, pageHref } from '../../data/method-pages';
import stored from '../../data/method-pairs.json';
import measured from '../../data/method-measurements.json';
import trapData from '../../data/method-traps.json';
import { EXPERIMENTS } from './experiments';
import { CASES, difference, seriesOf, solveCase } from './measured-methods';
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
    for (const side of ['works', 'fails']) { const s = p[side].structure, best = run(s, p[side].reference.method, p[side].reference.settings);
      // Both columns, except for runs that take longer than two seconds.
      for (const [k, r] of d[side].entries()) { expect(r.lowered ?? null, `${p.method} ${side} was run with the setting in the table`).toBeNull(); if ('refused' in r) expect(() => run(s, p.method, p.settings[k])).toThrow(); else if (r.ms < 2000) same(difference(run(s, p.method, p.settings[k]), best), r.error, `${p.method} ${side} ${k}`); }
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
test('the charts: a quick point of every line comes out of the solvers, except for four slow lines', () => {
  const slow = [];
  for (const c of CASES) { const best = run(c.structure, c.reference.method, c.reference.settings);
    for (const row of measured.cases[c.id].rows) { const series = seriesOf(row.method, c), quick = row.points.map((p, k) => ({ ...p, settings: series[k].settings })).filter(p => p.ms < 400); if (!quick.length) { slow.push(`${c.id} ${row.method}`); continue; } for (const p of new Set([quick[0], quick.at(-1)])) { expect(p.setting).toBe(p.settings[getMethod(row.method, c.structure.kind).uses[0]] ?? null); same(difference(run(c.structure, row.method, p.settings), best), p.error, `${c.id} ${row.method} ${p.setting}`); } } }
  expect(slow.sort()).toEqual(['pyramid adaptive', 'sphere aperiodic', 'sphere fdtd', 'sphere fem']);
}, 200000);
test('the page about precision and the overview: old addresses lead to the right place', () => {
  const page = readFileSync(new URL('src/pages/methods/index.astro', root), 'utf8'), script = page.match(/<script is:inline>([\s\S]*?)<\/script>/)[1]; expect(script.trim().startsWith('{')).toBe(false);
  const visit = (hash, here) => { let to = null; new Function('location', 'document', script)({ hash, replace: v => { to = v; } }, { getElementById: id => here.includes(id) ? {} : null }); return to; };
  expect(visit('#fem', ['choose'])).toBe('/methods/background/#fem'); expect(visit('#choose', ['choose'])).toBeNull(); expect(visit('', [])).toBeNull();
  for (const id of ['fourier-methods', 'mesh-and-grid-methods', 'scattering-methods', 'approximations', 'which-one-to-trust']) expect(page, id).toMatch(new RegExp(`id[=:] ?['"]${id}['"]`));
});
describe('numbers that appear only in the text', () => {
  const pair = id => PAIRS.find(p => p.method === id), text = slug => readFileSync(new URL(`src/pages/methods/${slug}.astro`, root), 'utf8'), says = (slug, ...parts) => { const t = text(slug); for (const v of parts) expect(t, slug).toContain(v); };
  const off = (p, side, method, settings) => difference(run(p[side].structure, method, settings), run(p[side].structure, p[side].reference.method, p[side].reference.settings)), absorbed = (id, side, resolution) => run(pair(id)[side].structure, id, { resolution }).scattering.absorption;
  test('slices of Li’s rules', () => { says('fourier-li', 'With 16 the error is 0.7 %, and with 64 about 0.04 %', '60 slices and 60 harmonics still leave 2.6 %'); expect(off(pair('li'), 'fails', 'li', { harmonics: 15, slices: 16 })).toBeCloseTo(0.0074, 3); expect(off(pair('li'), 'fails', 'li', { harmonics: 15, slices: 64 })).toBeCloseTo(0.00044, 4); }, 60000);
  test('absorption of the wires', () => {
    says('fdfd', '59 nm with 14 cells per wavelength, 22 nm with 20 and 67 nm with 28', 'exact value is 6.3 nm', 'finds 15 nm with 14 cells', 'With 28 cells it is 4 nm', '5.2 % with 14 cells and 1.4 % with 28'); for (const [n, v] of [[14, 58.8], [20, 21.9], [28, 67.2]]) expect(absorbed('fdfd', 'fails', n)).toBeCloseTo(v, 0); expect(absorbed('fdfd', 'works', 14)).toBeCloseTo(15.5, 0); expect(absorbed('fdfd', 'works', 28)).toBeCloseTo(4.2, 0);
    expect(run(pair('fdfd').fails.structure, 'multipole', {}).scattering.absorption).toBeCloseTo(6.3, 1);
    says('volume-integral', 'about 9 nm', 'still 42 nm where 6.3 nm is right'); const o = run(pair('volume').fails.structure, 'volume', { resolution: 18 }); expect(o.scattering.absorption).toBeCloseTo(41.9, 0); expect(o.notes.join()).toContain('9.0 nm');
    says('aperiodic-fourier', 'negative absorption'); expect(run(pair('aperiodic').fails.structure, 'aperiodic', pair('aperiodic').settings[0]).scattering.absorption).toBeLessThan(-10);
  }, 60000);
  test('Laurent in the estimator, with 8, 16 and 32 harmonics', () => { for (const [structure, values] of [[TRAPS.find(t => t.id === 'energy').structure, ['0.8188', '0.6693', '0.5799']], [CASES.find(c => c.id === 'metal').structure, ['0.7469', '0.4980', '0.9188']]]) { says('precision', `['${values.join("', '")}']`); expect([8, 16, 32].map(harmonics => run(structure, 'laurent', { harmonics }).reflected.toFixed(4))).toEqual(values); } });
  test('silver rods with many slices', () => { const s = structuredClone(pair('li').fails.structure); s.materials.find(m => m.id === s.layers[0].shapes[0].material).model = { kind: 'constant', n: 0.06, k: 4.2 }; s.polarization = 'TM'; expect(difference(run(s, 'li', { harmonics: 60, slices: 60 }), run(s, 'fem', { resolution: 30 }))).toBeCloseTo(0.026, 3); }, 60000);
  test('times', () => { const time = ms => `${(ms / 1000).toPrecision(ms < 100 ? 1 : 2)} s`; for (const [id, slug] of [['fdtd', 'fdtd'], ['adaptive', 'fourier-adaptive']]) says(slug, `in ${time(stored.pairs[id].instead.ms)}`); });
});
