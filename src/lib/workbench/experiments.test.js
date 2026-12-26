import { expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { initSync, solve, stack, repeat, coherence, causality } from '../../wasm/optics_core.js';
import { EXPERIMENTS } from './experiments';
import { film } from '../measurement/ellipsometry';
import { widthOf } from '../measurement/examples';
import { contrast, brightness, finest, fringes, waves } from '../measurement/camera';
import { measure } from '../measurement/polarimeter';
import { apply, check, degree, muellerOf } from '../measurement/polarization';
import { anglesOf, catchOrders, jonesOfOrder, lights, mixing, muellerOfPair, pairOf, stages } from '../measurement/response';
import { seen } from '../measurement/signal';
import { voigt } from '../measurement/signal';
import { mainRepeat, repeatAt, setRepeat, updateCopies } from './edit';
import { blocker, getMethod } from './methods';
import { constant, isFlat, parseDoc, problems, toScene } from './model';
import { fins, holes } from './published';
import { parameters, sweepPoints, sweepProblem } from './sweep';
import { TEMPLATES } from './templates';
import { runInput } from './view';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const ask = (f, request) => { const v = JSON.parse(f(JSON.stringify(request))); if (v.error) throw new Error(v.error); return v.ok; };
const run = (s, r) => { const o = solve(JSON.stringify(runInput(s, r))), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; };
const all = Object.entries(EXPERIMENTS).flatMap(([page, make]) => make().examples.map(e => ({ page, e }))), find = (page, id) => all.find(v => v.page === page && v.e.id === id).e;

/** The pages about methods show on purpose where a method is wrong or declines. method-pages.test.js checks them. */
const aboutMethods = page => page.startsWith('method-') || page === 'precision';
test('every page opens with examples that are valid, distinct and survive saving', () => {
  expect(Object.keys(EXPERIMENTS).filter(p => !aboutMethods(p))).toHaveLength(38);
  for (const [page, make] of Object.entries(EXPERIMENTS)) { const ids = make().examples.map(e => e.id); expect(ids.length, page).toBeGreaterThan(1); expect(new Set(ids).size).toBe(ids.length); }
  for (const { page, e } of all) { const at = `${page}/${e.id}`; expect(problems(e.doc.structure), at).toEqual([]); expect(parseDoc(JSON.stringify(e.doc)), at).toEqual(e.doc); if (e.sweep) { expect(sweepPoints(e.sweep).length, at).toBeGreaterThan(15); expect(sweepProblem(e.sweep, parameters(e.doc.structure).find(p => p.id === e.sweep.param)), at).toBeNull(); } }
});
/** Templates have a test of their own. A round laser is opened for its modes, and no method solves it with light from outside. */
const devices = ['vcsel', 'micropillar-cavity', 'dipoles', 'grating-mirror', 'crystal-slab', 'solar-cell', 'templates'], papers = ['omnidirectional-mirror', 'broadband-grating', 'trapped-light', 'magnetic-sphere', 'flat-lens', 'tiny-holes', 'cooling-mirror', 'woodpile', 'guided-resonance', 'butterfly-wing', 'germanium-coating', 'perfect-absorber'], agree = list => {
  for (const { page, e } of list) {
    const s = e.doc.structure, exact = [];
    for (const r of e.doc.runs) { const m = getMethod(r.method), at = `${page}/${e.id}/${r.method}`; expect(m, at).toBeTruthy(); expect(blocker(m, s), at).toBeFalsy(); const v = run(s, r); expect(Number.isFinite(v.reflected ?? v.scattering?.scattering), at).toBe(true); if (isFlat(s) && r.method !== 'fem') exact.push(v.reflected); }
    for (const v of exact) expect(v, `${page}/${e.id}`).toBeCloseTo(exact[0], 2);
  }
};
test('every method an example starts with can solve it, and the exact ones agree', () => agree(all.filter(v => ![...devices, ...papers].includes(v.page) && !aboutMethods(v.page))), 400000);
test('the same for whole devices', () => agree(all.filter(v => devices.includes(v.page) && !v.e.id.startsWith('t-') && !(v.page === 'micropillar-cavity' || ['vcsel', 'narrow'].includes(v.e.id)))), 400000);
for (const page of papers) test(`and for ${page}`, () => agree(all.filter(v => v.page === page)), 400000);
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
}, 400000);
test('the numbers on the page about the flat lens', () => {
  const near = (v, want, by) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(by), fem = (s, resolution = 10) => run(s, { method: 'fem', slot: 0, settings: { resolution } }), s = id => find('flat-lens', id).doc.structure, high = h => { const f = s('fins'); return { ...f, layers: [{ ...f.layers[0], thickness: h }] }; };
  const o = fem(s('fins')); near(o.flipped, 0.943, 0.001); near(o.transmitted - o.flipped, 0.004, 0.0005); near(o.reflected, 0.052, 0.0005); near(fem(s('square')).flipped, 0, 1e-4); for (const [h, v] of [[400, 0.52], [800, 0.81], [1000, 0.22]]) near(fem(high(h)).flipped, v, 0.006);
  for (const [id, v, w] of [['violet', 0.94, 0.724], ['fins', 0.94, 0.93], ['red', 0.87, 0.89]]) { const f = s(id); near(fem(f).flipped, v, 0.006); near(fem({ ...f, materials: f.materials.map(m => m.id === 'tio2' ? constant('tio2', 'n = 2.4', 2.4) : m) }).flipped, w, 0.006); }
  const line = psi => fem({ ...s('fins'), circular: undefined, psi }); near(line(0).transmitted, 0.925, 0.001); near(line(90).transmitted, 0.969, 0.001); expect(line(0).flipped ?? null).toBeNull();
  for (const [turns, v, angle] of [[4, 0.84, 24.2], [3, 0.76, 33.1], [6, 0.88, 15.8]]) { const row = [1, -1].map(k => run(fins('green', Array.from({ length: turns }, (_, i) => k * 180 * i / turns)), { method: 'normal', slot: 0, settings: { harmonics: turns > 4 ? 8 : 6 } }).orders), at = (list, m) => list.find(q => q.m === m && !q.n); near(at(row[0], -1).t, v, 0.006); near(at(row[0], -1).angleT, angle, 0.05); expect(at(row[0], 1).t).toBeLessThan(0.01); near(at(row[1], 1).t, v, 0.006); }
}, 400000);
test('the numbers on the page about tiny holes', () => {
  const near = (v, want, by) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(by), at = (s, wavelength, method = 'eme', extra = { harmonics: 5 }) => run({ ...s, wavelength }, { method, slot: 0, settings: extra }), zero = o => o.orders.find(q => !q.m && !q.n).t;
  // The two main peaks are also higher than their neighbours on both sides.
  for (const [s, w, v] of [[holes(), 790, 0.83], [holes(), 816, 0.87], [holes(240), 782, 0.69], [holes(240), 792, 0.77], [holes(280, 200), 779, 0.74], [holes(280, 200), 830, 0.89], [holes(280, 400), 796, 0.85], [holes(280, 400), 809, 0.86], [holes(280, 500), 803, 0.82], [holes(280, 600), 804, 0.53], [holes(280, 320, 0, 700), 747, 0.88], [holes(280, 320, 0, 700), 782, 0.91], [holes(280, 320, 0, 800), 834, 0.77], [holes(280, 320, 0, 800), 852, 0.84]]) { const v0 = zero(at(s, w)); near(v0, v, 0.012); if (s.name === holes().name && s.layers[0].thickness === 320 && s.period === 750) for (const d of [-2, 2]) expect(zero(at(s, w + d)), `${w} ${d}`).toBeLessThan(v0); }
  for (const [w, v] of [[789, 0.83], [816, 0.87]]) near(zero(at(holes(), w, 'adaptive', { harmonics: 7 })), v, 0.012);
  // Silver that does not absorb, and air on one side replaced by glass.
  const clear = w => { const s = holes(), [, n, k] = s.materials[1].model.samples.reduce((a, b) => Math.abs(b[0] - w) < Math.abs(a[0] - w) ? b : a); return { ...s, materials: [s.materials[0], constant('ag', 'No loss', 0, Math.sqrt(k * k - n * n))] }; };
  expect(zero(at(clear(816), 816))).toBeGreaterThan(0.99); const glass = { ...holes(), substrate: 'g', materials: [...holes().materials, constant('g', 'Silica', 1.46)] }; near(zero(at(glass, 840)), 0.063, 0.003);
  for (const [w, v, by] of [[535, 0.055, 0.006], [555, 0, 0.002], [620, 0.075, 0.006], [900, 0.011, 0.002]]) near(zero(at(holes(), w)), v, by);
}, 400000);
test('rows of red fins lose more, and the green fin has two narrow dips', () => {
  const fem = (s, resolution) => run(s, { method: 'fem', slot: 0, settings: { resolution } }), near = (v, want, by) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(by);
  // The coarse grid of six fins stays about 1 % below the settled value.
  for (const [turns, v, back, resolution, by] of [[3, 0.63, 0.26, 10, 0.006], [4, 0.64, 0.26, 8, 0.006], [6, 0.735, 0.175, 8, 0.01]]) { const o = fem(fins('red', Array.from({ length: turns }, (_, i) => 180 * i / turns)), resolution); near(o.orders.find(q => q.m === -1 && !q.n).t, v, by); near(o.reflected, back, 0.006); }
  for (const method of ['fem', 'normal']) { const at = wavelength => run({ ...fins('green'), wavelength }, { method, slot: 0, settings: method === 'fem' ? { resolution: 12 } : { harmonics: 6 } }).flipped; for (const dip of [518, 568]) expect(at(dip)).toBeLessThan(0.4); for (const beside of [514, 524, 562, 574]) expect(at(beside)).toBeGreaterThan(0.85); }
}, 400000);
test('a turned fin shifts the light by twice its angle', () => {
  // Order 0 far below the fins, as the average of Ex and Ey over a row of the field.
  const wave = (turn, extra = {}) => [0, 1].map(component => { const o = solve(JSON.stringify({ ...runInput({ ...fins('green', [turn]), ...extra }, { method: 'normal', slot: 0, settings: { harmonics: 5 } }), field: { nx: 32, nz: 4, above: -500, below: 1500, component } })), f = JSON.parse(o.json).ok.field, v = o.field, at = 2 * (f.nz - 1) * f.nx; o.free(); let re = 0, im = 0; for (let i = 0; i < f.nx; i++) { re += v[at + 2 * i] / f.nx; im += v[at + 2 * i + 1] / f.nx; } return [re, im]; });
  const phase = turn => { const [[a, b], [c, d]] = wave(turn); return Math.atan2(a + d, c - b) * 180 / Math.PI; }, off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), start = phase(0); for (const t of [15, 30, 45, 60, 90, 135]) expect(off(phase(t), start - 2 * t), `turn ${t}`).toBeLessThan(3);
  const angle = ([re, im]) => Math.atan2(im, re) * 180 / Math.PI, along = angle(wave(0, { circular: undefined, psi: 0 })[0]), across = angle(wave(0, { circular: undefined, psi: 90 })[1]); expect(off(along - across, 174.5)).toBeLessThan(1);
}, 400000);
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

test('phases of films from the solver equal the formula for films, and turned bars mix p and s', () => {
  const lit = (page, id, way, change = {}) => { const { doc } = find(page, id), o = run({ ...doc.structure, polarization: way === 'p' ? 'TM' : 'TE', psi: way === 'p' ? 0 : 90, ...change }, doc.runs[0]); return o.orders.find(v => !v.m && !v.n); }, jones = (page, id, change) => jonesOfOrder(lit(page, id, 'p', change), lit(page, id, 's', change), 'reflected');
  const fixed = { substrate: 'b', materials: [constant('air', 'Air', 1), constant('oxide', 'Film', 1.46), constant('b', 'Below', 3.88, 0.02)] };
  for (const theta of [20, 56, 70, 85]) for (const wavelength of [450, 632.8]) { const j = jones('ellipsometry', 'oxide', { ...fixed, theta, wavelength }), { rp, rs } = film(wavelength, theta, [{ n: 1.46, k: 0, thickness: 100 }], { n: 3.88, k: 0.02 }); for (const [a, b] of [[j[0], rp], [j[3], rs]]) { expect(a[0]).toBeCloseTo(b[0], 9); expect(a[1]).toBeCloseTo(b[1], 9); } expect(mixing(j)).toBeLessThan(1e-20); }
  expect(mixing(jones('ellipsometry', 'bars'))).toBeGreaterThan(0.2); for (const phi of [0, 90]) expect(mixing(jones('ellipsometry', 'bars', { phi }))).toBeLessThan(1e-12);
  // The energy in both columns of the matrix is the reflected share of the order.
  const p = lit('ellipsometry', 'bars', 'p'); expect(p.er.reduce((t, v) => t + v * v, 0)).toBeCloseTo(p.r, 10);
});

test('the examples of the camera, the polarimeter and the averaged light do what the pages say', () => {
  const picture = id => { const { doc } = find('camera', id), s = doc.structure, m = doc.measurement, o = run(s, doc.runs[0]), list = catchOrders(o.orders, m, 1).list.filter(v => v.caught).map(v => v.order), f = fringes(waves(list, { side: m.side, wavelength: s.wavelength, n: 1, focus: m.camera.focus, crossed: s.kind === 'crossed', phi: s.phi })); return { o, m, f, count: list.length, contrast: contrast(Array.from({ length: 300 }, (_, i) => brightness(f, i * s.period / 300))) }; };
  const small = picture('small'), few = picture('coarse'); expect(small.o.orders.find(v => v.m === 1).angleR).toBeCloseTo(23.6, 1); expect(small.count).toBe(1); expect(small.contrast).toBeLessThan(1e-9); expect(few.count).toBe(3); expect(few.contrast).toBeGreaterThan(0.5); expect(finest(few.f)).toBeCloseTo(750, 6); expect(seen(few.m.camera.pixel / few.m.camera.magnification, 1.5)).toBeCloseTo(6, 6);
  const at = id => { const { doc } = find('polarimetry', id), [p, s] = ['p', 's'].map(w => run({ ...doc.structure, polarization: w === 'p' ? 'TM' : 'TE', psi: w === 'p' ? 0 : 90 }, doc.runs[0]).orders.find(q => !q.m && !q.n)), { plan, ...faults } = doc.measurement.meter; return measure(muellerOf(jonesOfOrder(p, s, 'reflected')), plan, faults); }; expect(check(at('turned').m).possible).toBe(false); expect(check(at('right').m).possible).toBe(true); expect(at('blind').known).toEqual([true, true, true, false]);
  const mean = (id, m, side) => { const { doc } = find('averaging', id), s = doc.structure, i = s.layers.findIndex(l => l.id === doc.measurement.thick.layer), v = ask(coherence, { scene: toScene(s), settings: { harmonics: 15 }, layer: i, spread: 200, polarized: true }).polarized.find(q => q.m === m)[side][2]; return degree(apply(muellerOfPair({ p: v[0], s: v[1], cross: [v[2], v[3]] }), lights.diagonal)); }; expect(mean('plate', 0, 'r')).toBeCloseTo(0.9885, 4); expect(mean('ruled', -1, 't')).toBeCloseTo(0.903, 3);
}, 400000);

test('the numbers printed on the pages about measurements come out of the examples', () => {
  const o = find('power', 'missing'), v = run(o.doc.structure, o.doc.runs[0]), got = na => catchOrders(v.orders, { ...o.doc.measurement, na }, 1.5).caught; expect(v.transmitted).toBeCloseTo(0.908, 3); expect(got(0.4)).toBeCloseTo(0.123, 3); expect(got(0.75)).toBeCloseTo(0.614, 3); expect(got(1.45)).toBeCloseTo(v.transmitted, 9);
  const c = find('power', 'band'), xs = sweepPoints(c.sweep), w = parameters(c.doc.structure)[0], y = xs.map(x => run(w.set(c.doc.structure, x), c.doc.runs[0]).transmitted), s = stages(xs, y, y, c.doc.measurement, true).expected.map(q => q ?? 0); expect(widthOf(xs, y)).toBeCloseTo(0.786, 2); expect(widthOf(xs, s)).toBeCloseTo(1.485, 2); expect(voigt(widthOf(xs, y), 1)).toBeCloseTo(widthOf(xs, s), 2); expect(Math.max(...s)).toBeCloseTo(0.63, 2);
  const at = (page, id, change = q => q) => { const { doc } = find(page, id), z = way => run({ ...change(doc.structure), polarization: way === 'p' ? 'TM' : 'TE', psi: way === 'p' ? 0 : 90 }, doc.runs[0]).orders.find(q => !q.m && !q.n), a = anglesOf(pairOf(jonesOfOrder(z('p'), z('s'), 'reflected'))); return [a.psi, a.delta]; }, near = (a, b) => a.forEach((q, i) => expect(q).toBeCloseTo(b[i], 1));
  near(at('ellipsometry', 'oxide'), [41.03, 79.72]); near(at('ellipsometry', 'bare'), [10.51, 179.34]); near(at('ellipsometry', 'thin'), [10.56, 173.6]);
  const one = at('scatterometry', 'width'), wide = at('scatterometry', 'width', q => ({ ...q, layers: q.layers.map(l => ({ ...l, shapes: l.shapes.map(b => ({ ...b, width: 41, topWidth: 41 })) })) })), tall = at('scatterometry', 'width', q => ({ ...q, layers: q.layers.map(l => ({ ...l, thickness: 61 })) })); expect(wide[0] - one[0]).toBeCloseTo(-0.31, 2); expect(wide[1] - one[1]).toBeCloseTo(-0.76, 2); expect(tall[0] - one[0]).toBeCloseTo(0.155, 2); expect(tall[1] - one[1]).toBeCloseTo(-1.29, 2);
}, 400000);
