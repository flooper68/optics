import { expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import { constant, layer, shape, toScene } from '../workbench/model';
import { brightness, contrast, finest, finestStep, fringes, overPixels, waves } from './camera';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const run = (s, method, settings, field) => { const q = solve(JSON.stringify({ scene: toScene(s), method, settings, field })), o = JSON.parse(q.json), data = q.field; q.free(); if (o.error) throw new Error(o.error); return { ...o.ok, data }; };
const base = { name: '', period: 1500, periodY: 1500, latticeAngle: 90, phi: 0, psi: 0, wavelength: 600, theta: 0, polarization: 'TE', superstrate: 'air', substrate: 'air', materials: [constant('air', 'Air', 1), constant('glass', 'Glass', 1.8)] };
const bars = { ...base, kind: 'grating', layers: [layer(400, 'air', [{ ...shape('glass', 500), x: 200 }])] }, setup = { side: 'transmitted', wavelength: 600, n: 1, focus: 0, crossed: false, phi: 0 };
const mean = list => brightness([list.find(f => !f.k[0] && !f.k[1])], 0);

test('the orders add up to the field that the solver finds far below the pattern', () => {
  // Each order carries the power |E|² cos θ, so its field is its amplitude divided by √cos θ.
  for (const theta of [0, 15]) { const s = { ...bars, theta }, below = 6000, o = run(s, 'li', { harmonics: 12 }, { nx: 48, nz: 3, above: 0, below, component: 0 }), c0 = Math.cos(theta * Math.PI / 180), z1 = o.field.z1, z = o.field.z0 + (z1 - o.field.z0) * 2.5 / 3;
    const list = waves(o.orders.map(q => ({ ...q, et: q.et?.map(v => v * Math.sqrt(c0 / Math.sqrt(1 - q.k[0] ** 2))) })), { ...setup, focus: z - 400 }), f = fringes(list); expect(list.length).toBe(5); let top = 0;
    for (let i = 0; i < 48; i++) { const x = o.field.x0 + (o.field.x1 - o.field.x0) * (i + 0.5) / 48, at = 2 * (2 * 48 + i), want = o.data[at] ** 2 + o.data[at + 1] ** 2; top = Math.max(top, want); expect(Math.abs(brightness(f, x) - want), `${theta} ${x}`).toBeLessThan(2e-3); } expect(top).toBeGreaterThan(1); }
}, 60000);
test('lines give the same picture as a pattern in x and as one in x and y', () => {
  for (const [polarization, psi] of [['TE', 90], ['TM', 0]]) for (const side of ['transmitted', 'reflected']) { const line = run({ ...bars, polarization, theta: 10 }, 'li', { harmonics: 8 }), solid = run({ ...bars, kind: 'crossed', periodY: 300, theta: 10, psi, layers: [layer(400, 'air', [{ ...shape('glass', 500), x: 200, depth: 300, topDepth: 300 }])] }, 'li', { harmonics: 8 });
    const a = fringes(waves(line.orders, { ...setup, side, focus: 700 })), b = fringes(waves(solid.orders, { ...setup, side, focus: 700, crossed: true })), all = side === 'reflected' ? line.reflected : line.transmitted; expect(mean(a)).toBeCloseTo(all, 9);
    for (let x = -750; x < 750; x += 50) expect(Math.abs(brightness(a, x) - brightness(b, x, 90)), `${polarization} ${side} ${x}`).toBeLessThan(0.02 * Math.max(0.05, all)); }
}, 60000);
test('turning the pattern with the light turns the picture', () => {
  // A square pattern with one bar: light along y on the turned bar is light along x on the first one.
  const bar = (w, d) => [layer(300, 'air', [{ ...shape('glass', w), topWidth: w, depth: d, topDepth: d }])], a = run({ ...base, kind: 'crossed', theta: 20, psi: 30, layers: bar(900, 400) }, 'normal', { harmonics: 4 }), b = run({ ...base, kind: 'crossed', theta: 20, phi: 90, psi: 30, layers: bar(400, 900) }, 'normal', { harmonics: 4 });
  for (const side of ['transmitted', 'reflected']) { const u = fringes(waves(a.orders, { ...setup, side, crossed: true })), v = fringes(waves(b.orders, { ...setup, side, crossed: true, phi: 90 })); for (const [x, y] of [[0, 0], [200, 100], [-430, 610]]) expect(Math.abs(brightness(u, x, y) - brightness(v, -y, x))).toBeLessThan(2e-3); }
}, 60000);
test('two orders make plain fringes, and pixels wash them out', () => {
  const two = [{ m: 0, n: 0, k: [0, 0], et: [0, 0, 1, 0] }, { m: 1, n: 0, k: [0.5, 0], et: [0, 0, 0, 1] }], f = fringes(waves(two, setup)), row = list => Array.from({ length: 1201 }, (_, i) => brightness(list, i)); expect(finest(f)).toBeCloseTo(1200, 9); expect(contrast(row(f))).toBeCloseTo(1, 5);
  expect(contrast(row(overPixels(f, 600)))).toBeCloseTo(2 / Math.PI, 5); expect(contrast(row(overPixels(f, 1200)))).toBeLessThan(1e-9); expect(mean(overPixels(f, 777))).toBeCloseTo(2, 12);
  const one = fringes(waves(two.slice(0, 1), setup)); expect(finest(one)).toBeNull(); expect(contrast(row(one))).toBe(0);
  // Without p or s in common the two orders pass each other.
  expect(finest(fringes(waves([two[0], { ...two[1], et: [1, 0, 0, 0] }], setup)))).toBeNull();
});
test('fringes along a diagonal are finer than their step along a row of pixels', () => {
  const f = fringes(waves([{ m: 0, n: 0, k: [0, 0], et: [0, 0, 1, 0] }, { m: 1, n: 1, k: [0.5, 0.5], et: [0, 0, 1, 0] }], { ...setup, crossed: false })); expect(finestStep(f)).toBeCloseTo(1200, 9); expect(finest(f)).toBeCloseTo(1200 / Math.SQRT2, 9);
});
