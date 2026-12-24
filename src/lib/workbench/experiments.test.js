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
  expect(Object.keys(EXPERIMENTS)).toHaveLength(19);
  for (const [page, make] of Object.entries(EXPERIMENTS)) { const ids = make().examples.map(e => e.id); expect(ids.length, page).toBeGreaterThan(1); expect(new Set(ids).size).toBe(ids.length); }
  for (const { page, e } of all) { const at = `${page}/${e.id}`; expect(problems(e.doc.structure), at).toEqual([]); expect(parseDoc(JSON.stringify(e.doc)), at).toEqual(e.doc); if (e.sweep) expect(sweepPoints(e.sweep).length, at).toBeGreaterThan(15); }
});
/** Templates have a test of their own. A round laser is opened for its modes, and no method solves it with light from outside. */
const devices = ['vcsel', 'dipoles', 'grating-mirror', 'crystal-slab', 'solar-cell', 'templates'], agree = list => {
  for (const { page, e } of list) {
    const s = e.doc.structure, exact = [];
    for (const r of e.doc.runs) { const m = getMethod(r.method), at = `${page}/${e.id}/${r.method}`; expect(m, at).toBeTruthy(); expect(blocker(m, s), at).toBeFalsy(); const v = run(s, r); expect(Number.isFinite(v.reflected), at).toBe(true); if (isFlat(s) && r.method !== 'fem') exact.push(v.reflected); }
    for (const v of exact) expect(v, `${page}/${e.id}`).toBeCloseTo(exact[0], 2);
  }
};
test('every method an example starts with can solve it, and the exact ones agree', () => agree(all.filter(v => !devices.includes(v.page))), 60000);
test('the same for whole devices', () => agree(all.filter(v => devices.includes(v.page) && !v.e.id.startsWith('t-') && !['vcsel', 'narrow'].includes(v.e.id))), 60000);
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
