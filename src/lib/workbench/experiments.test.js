import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { initSync, solve, stack, repeat, coherence, causality } from '../../wasm/optics_core.js';
import { EXPERIMENTS } from './experiments';
import { mainRepeat, repeatAt, setRepeat, updateCopies } from './edit';
import { blocker, getMethod } from './methods';
import { isFlat, parseDoc, problems, toScene } from './model';
import { sweepPoints } from './sweep';
import { TEMPLATES } from './templates';
import { runInput } from './view';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const ask = (f, request) => { const v = JSON.parse(f(JSON.stringify(request))); if (v.error) throw new Error(v.error); return v.ok; };
const run = (s, r) => { const o = solve(JSON.stringify(runInput(s, r))), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; };
const all = Object.entries(EXPERIMENTS).flatMap(([page, make]) => make().examples.map(e => ({ page, e }))), find = (page, id) => all.find(v => v.page === page && v.e.id === id).e;

test('every page opens with examples that are valid, distinct and survive saving', () => {
  expect(Object.keys(EXPERIMENTS)).toHaveLength(23);
  for (const [page, make] of Object.entries(EXPERIMENTS)) { const ids = make().examples.map(e => e.id); expect(ids.length, page).toBeGreaterThan(1); expect(new Set(ids).size).toBe(ids.length); }
  for (const { page, e } of all) { const at = `${page}/${e.id}`; expect(problems(e.doc.structure), at).toEqual([]); expect(parseDoc(JSON.stringify(e.doc)), at).toEqual(e.doc); if (e.sweep) expect(sweepPoints(e.sweep).length, at).toBeGreaterThan(15); }
});
/** Templates have a test of their own. A round laser is opened for its modes, and no method solves it with light from outside. */
const devices = ['vcsel', 'dipoles', 'grating-mirror', 'crystal-slab', 'solar-cell', 'templates'], papers = ['omnidirectional-mirror', 'broadband-grating', 'trapped-light', 'magnetic-sphere'], agree = list => {
  for (const { page, e } of list) {
    const s = e.doc.structure, exact = [];
    for (const r of e.doc.runs) { const m = getMethod(r.method), at = `${page}/${e.id}/${r.method}`; expect(m, at).toBeTruthy(); expect(blocker(m, s), at).toBeFalsy(); const v = run(s, r); expect(Number.isFinite(v.reflected ?? v.scattering?.scattering), at).toBe(true); if (isFlat(s) && r.method !== 'fem') exact.push(v.reflected); }
    for (const v of exact) expect(v, `${page}/${e.id}`).toBeCloseTo(exact[0], 2);
  }
};
test('every method an example starts with can solve it, and the exact ones agree', () => agree(all.filter(v => ![...devices, ...papers].includes(v.page))), 60000);
test('the same for whole devices', () => agree(all.filter(v => devices.includes(v.page) && !v.e.id.startsWith('t-') && !['vcsel', 'narrow'].includes(v.e.id))), 60000);
for (const page of papers) test(`and for ${page}`, () => agree(all.filter(v => v.page === page)), 60000);
test('every template is on the page of templates, and other pages use them unchanged', () => { expect(EXPERIMENTS.templates().examples.map(e => e.id)).toEqual(TEMPLATES.map(t => t.id)); for (const { e } of all.filter(v => v.e.id.startsWith('t-'))) expect(e.doc.structure).toEqual(TEMPLATES.find(t => t.id === e.id).structure); });
const R = (page, id, change = {}) => { const { doc } = find(page, id), s = { ...doc.structure, ...change }; return run(s, doc.runs[0]); };
test('the numbers printed on the pages come out of the examples', () => {
  expect(R('interface', 'air-glass').reflected).toBeCloseTo(0.0920, 4); expect(R('interface', 'air-glass', { polarization: 'TM' }).reflected).toBeCloseTo(0.0085, 4);
  expect(R('interface', 'brewster').reflected).toBeLessThan(1e-9); expect(R('interface', 'total').reflected).toBeCloseTo(1, 9);
  expect(R('thin-film', 'coating', { theta: 0 }).reflected).toBeLessThan(1e-9);
  const below = R('layer-stack', 'gold-below'), above = R('layer-stack', 'gold-above'); expect(below.reflected).toBeCloseTo(0.119, 3); expect(below.transmitted).toBeCloseTo(0.542, 3); expect(above.reflected).toBeCloseTo(0.275, 3); expect(1 - above.reflected - above.transmitted).toBeCloseTo(0.183, 3); expect(above.transmitted).toBeCloseTo(below.transmitted, 6);
  expect(R('bragg-mirrors', 'high', { wavelength: 528 }).reflected).toBeCloseTo(0.990, 3);
  expect(R('cavities', 'uneven', { wavelength: 534.5 }).transmitted).toBeCloseTo(0.498, 2);
});
test('the numbers printed on the pages about papers come out of the examples', () => {
  const near = (v, want, by) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(by), layers = (s, k) => ({ ...s, layers: s.layers.slice(0, k) }), of = (s, id = 'li') => run(s, { method: id, slot: 0, settings: {} });
  const m = find('omnidirectional-mirror', 'reflector').doc.structure; [73.6, 96.1, 99.5, 99.93, 99.991].forEach((v, i) => near(100 * of(layers(m, 2 * i + 1)).reflected, v, 0.05)); near(of(layers({ ...m, theta: 80 }, 5)).reflected, 0.9, 0.001); near(of({ ...m, theta: 80, wavelength: 15000 }).reflected, 0.938, 0.001);
  for (const w of [10050, 11000, 12000, 13300]) expect(of({ ...m, theta: 80, wavelength: w }).reflected).toBeGreaterThan(0.99); expect(R('omnidirectional-mirror', 'angles', { theta: 88 }).reflected).toBeGreaterThan(0.96); near(R('omnidirectional-mirror', 'weak', { theta: 50 }).reflected, 0.065, 0.001); near(R('omnidirectional-mirror', 'weak', { theta: 30 }).reflected, 0.999, 0.0005);
  // Equation 6 of the paper by Fink and co-authors, thicknesses in µm.
  const [n1, n2, h1, h2] = [4.6, 1.6, 0.8, 1.65], [a, b] = [Math.sqrt(n1 ** 2 - 1), Math.sqrt(n2 ** 2 - 1)], short = Math.PI * (h2 * n2 + h1 * n1) / Math.acos(-(n1 - n2) / (n1 + n2)), long = Math.PI * (h2 * b + h1 * a) / Math.acos(Math.abs((n1 ** 2 * b - n2 ** 2 * a) / (n1 ** 2 * b + n2 ** 2 * a))); near(long - short, 5.67, 0.005); near((long + short) / 2, 12.4, 0.005);
  const oxide = d => { const s = find('broadband-grating', 'broad').doc.structure; return run({ ...s, layers: d ? [s.layers[0], { ...s.layers[1], thickness: d }] : [s.layers[0]] }, { method: 'li', slot: 0, settings: { harmonics: 15 } }); }; for (const [d, r, side] of [[0, 0.144, 0.74], [100, 0.316, 0.66], [300, 0.947, 0.053], [500, 0.9964, 0.0036], [830, 0.99991, 0.00004]]) { const o = oxide(d); near(o.reflected, r, d > 400 ? 0.0001 : 0.001); near(o.orders.filter(q => q.m).reduce((t, q) => t + q.t, 0), side, d > 400 ? 0.0001 : 0.005); }
  near(R('broadband-grating', 'turned').reflected, 0.29, 0.01); const sphere = id => { const o = R('magnetic-sphere', id); return o.scattering.scattering / 230 ** 2; }; near(sphere('sphere'), 30.1, 0.05); near(sphere('electric'), 16.7, 0.05); near(sphere('four'), 26.8, 0.1); near(sphere('sphere') / sphere('glass'), 75, 1);
}, 60000);
test('repeated groups give the printed gaps and can be edited as one', () => {
  const xs = Array.from({ length: 401 }, (_, i) => 400 + i * 1.25), gap = id => { const s = { ...find('bragg-mirrors', id).doc.structure, theta: 0 }, g = mainRepeat(s); expect(g).toEqual({ first: 0, size: 2, count: 6 }); return ask(repeat, { scene: toScene(s), first: 0, count: 2, wavelengths: xs }).gaps.at(-1); };
  for (const [id, from, to] of [['high', 484.6, 635.9], ['low', 528.9, 572.8], ['detuned', 590, 766.7]]) { const g = gap(id); expect(g.from).toBeCloseTo(from, 0); expect(g.to).toBeCloseTo(to, 0); }
  const s = find('bragg-mirrors', 'high').doc.structure, g = mainRepeat(s), more = setRepeat(s, g, 9), fewer = setRepeat(s, g, 2); expect(more.layers).toHaveLength(18); expect(mainRepeat(more).count).toBe(9); expect(new Set(more.layers.map(l => l.id)).size).toBe(18); expect(fewer.layers).toEqual(s.layers.slice(0, 4));
  expect(updateCopies(s, g, 3, { thickness: 5 }).layers.map(l => l.thickness === 5)).toEqual(s.layers.map((_, i) => i % 2 === 1)); expect(repeatAt(find('cavities', 'defect').doc.structure, 12).count).toBeGreaterThan(3); expect(mainRepeat(find('thin-film', 'slab').doc.structure)).toBe(null);
});
test('the causality windows and the foil behave as the pages say', () => {
  const kk = id => { const { doc, look } = find('kramers-kronig', id), m = doc.structure.materials.find(v => v.id === 'sample').model; return ask(causality, { material: m, from: look.window[0], to: look.window[1], intervals: look.intervals, tails: look.tails }).worst[0]; };
  expect(kk('wide')).toBeCloseTo(0.0028, 3); expect(kk('narrow')).toBeCloseTo(0.068, 2); expect(kk('tails')).toBeLessThan(1e-5); expect(kk('coarse')).toBeCloseTo(0.15, 1);
  for (const { e } of all.filter(v => v.page === 'rcwa-incoherent')) { const s = e.doc.structure, c = ask(coherence, { scene: toScene(s), settings: { harmonics: 5 }, layer: s.layers.length - 1, spread: 100 }); for (let k = 0; k < 3; k++) expect(c.reflected[k] + c.transmitted[k]).toBeCloseTo(1, e.id === 'coated' ? 0 : 6); if (s.name === 'Relief on a foil') { expect(c.passes[0][0]).toBeCloseTo(0.033, 3); expect(c.passes[1][1]).toBeCloseTo(0.824, 3); expect(c.passes[1][0]).toBeCloseTo(0.088, 3); } }
  const thick = ask(stack, { scene: toScene(find('matrix-methods', 'thick').doc.structure) }); expect(thick.product).toBe(null); expect(Number.isFinite(thick.reflected)).toBe(true);
});
