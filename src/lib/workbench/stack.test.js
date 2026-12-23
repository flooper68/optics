import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { causality, index, initSync, repeat, solve, stack } from '../../wasm/optics_core.js';
import tmm from '../optics/fixtures/planar-tmm-0.2.0.json';
import scipy from '../optics/fixtures/kk-scipy.json';
import { constant, layer, toScene } from './model';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const ask = (f, q) => { const r = JSON.parse(f(JSON.stringify(q))); if (r.error) throw new Error(r.error); return r.ok; };
const flat = (indices, depths, extra = {}) => ({ name: '', kind: 'grating', period: 500, periodY: 1, latticeAngle: 90, phi: 0, psi: 0, wavelength: 550, theta: 0, polarization: 'TE', superstrate: 'm0', substrate: `m${indices.length - 1}`, materials: indices.map(([n, k], i) => constant(`m${i}`, `m${i}`, n, k)), layers: depths.map((d, i) => layer(d, `m${i + 1}`)), ...extra });
/** Parabola through three samples of one layer. */
const near = (rows, z) => { const i = Math.min(Math.max(1, rows.findIndex(r => r[0] >= z)), rows.length - 2), p = rows.slice(i - 1, i + 2); return p.reduce((sum, a, k) => sum + a[1] * p.reduce((w, b, j) => j === k ? w : w * (z - b[0]) / (a[0] - b[0]), 1), 0); };
const size = ([re, im]) => Math.hypot(re, im);

describe('flat layers against tmm 0.2.0', () => {
  for (const f of tmm.cases) test(`${f.name}, ${f.pol}`, () => {
    const s = flat(f.indices, f.depths, { wavelength: f.wavelength, theta: f.angle * 180 / Math.PI, polarization: f.pol === 's' ? 'TE' : 'TM' }), r = ask(stack, { scene: toScene(s) });
    expect(Math.abs(r.reflected - f.R)).toBeLessThan(1e-8); expect(Math.abs(r.transmitted - f.T)).toBeLessThan(1e-8);
    const sign = f.pol === 's' ? 1 : -1; expect(size([r.r[0] - sign * f.r[0], r.r[1] - sign * f.r[1]])).toBeLessThan(1e-8);
    if (r.direct && r.largest < 1e6) expect(size([r.direct[0][0] - r.r[0], r.direct[0][1] - r.r[1]])).toBeLessThan(1e-8);
    expect(Math.abs(r.parts.reduce((a, p) => a + p.absorbed, 0) - (1 - f.R - f.T))).toBeLessThan(1e-7);
    for (const q of f.fields ?? []) { const p = r.parts[q.layer - 1]; expect(Math.abs(near(r.depth.filter(d => d[0] > p.top && d[0] < p.bottom), p.top + q.z) - q.e2)).toBeLessThan(1e-3 * Math.max(1, q.e2)); }
    // The methods of the workbench give the same powers.
    for (const method of ['li', 'laurent', 'differential']) { const o = solve(JSON.stringify({ scene: toScene(s), method, settings: { harmonics: 1 } })), v = JSON.parse(o.json); o.free(); expect(v.error).toBeUndefined(); expect(Math.abs(v.ok.reflected - f.R), method).toBeLessThan(1e-6); expect(Math.abs(v.ok.transmitted - f.T), method).toBeLessThan(1e-6); }
  });
  test('a thick absorbing film breaks the product but not the stable solution', () => { const r = ask(stack, { scene: toScene(flat([[1, 0], [0.3, 6], [1.5, 0]], [20000], { theta: 30 })) }); expect(r.product).toBeNull(); expect(r.reflected).toBeGreaterThan(0.95); expect(r.reflected).toBeLessThan(1); expect(r.steps[1].transfer).toBeNull(); });
});
describe('repeated layers', () => {
  const mirror = (extra) => flat([[1, 0], [2.3, 0], [1.5, 0], [1.5, 0]], [60, 130], extra), xs = Array.from({ length: 217 }, (_, i) => 350 + 3 * i), cell = (s, wavelengths) => ask(repeat, { scene: toScene(s), first: 0, count: 2, wavelengths });
  test('match the analytic dispersion of two layers', () => { const r = cell(mirror(), xs); xs.forEach((w, i) => { const a = 2 * Math.PI * 2.3 * 60 / w, b = 2 * Math.PI * 1.5 * 130 / w, x = Math.cos(a) * Math.cos(b) - 0.5 * (2.3 / 1.5 + 1.5 / 2.3) * Math.sin(a) * Math.sin(b); if (Math.abs(x) <= 1) { expect(Math.cos(r.phase[i] * Math.PI)).toBeCloseTo(x, 9); expect(r.decay[i]).toBeCloseTo(0, 9); } else expect(Math.cosh(r.decay[i])).toBeCloseTo(Math.abs(x), 9); }); });
  test('refine the edges whatever the first grid is', () => { const range = n => Array.from({ length: n }, (_, i) => 400 + 500 * i / (n - 1)), a = cell(mirror(), range(151)).gaps, b = cell(mirror(), range(601)).gaps; expect(a.length).toBe(b.length); a.forEach((g, i) => { expect(g.from).toBeCloseTo(b[i].from, 6); expect(g.to).toBeCloseTo(b[i].to, 6); }); const main = a.find(g => g.from > 500); expect(main.from).toBeCloseTo(590, 0); expect(main.to).toBeCloseTo(766.7, 0); });
  test('absorption leaves no sharp gap', () => { const s = mirror(); s.materials[1] = constant('m1', 'm1', 2.3, 0.01); const r = cell(s, xs); expect(r.lossy).toBe(true); expect(r.gaps).toEqual([]); expect(Math.min(...r.decay)).toBeGreaterThan(0); });
});
describe('Kramers–Kronig', () => {
  const material = { kind: 'oscillator', epsilonInfinity: 1, terms: [{ strength: 9, omega0: 3, gamma: 0.3 }] }, run = q => ask(causality, { material, from: 0.1, to: 8, intervals: 512, ...q }), at = (r, w) => { const i = r.energy.findIndex(e => e >= w), [a, b] = [i - 1, i]; return r.rebuilt[a] + (w - r.energy[a]) / (r.energy[b] - r.energy[a]) * (r.rebuilt[b] - r.rebuilt[a]); };
  // The check samples fixed energies, so each window is shifted to put one of them on the reference frequency.
  test('matches scipy quadrature with a Cauchy weight', () => { for (const f of scipy.rows) { const r = run({ from: f.start, to: f.end, intervals: 8192 }), i = r.energy.findIndex(e => Math.abs(e - f.omega) < 1e-9); if (i >= 0) expect(Math.abs(r.rebuilt[i] - 1 - f.expected)).toBeLessThan(1e-6); else expect(Math.abs(at(r, f.omega) - 1 - f.expected)).toBeLessThan(0.35); } expect(scipy.rows.some(f => run({ from: f.start, to: f.end }).energy.some(e => Math.abs(e - f.omega) < 1e-9))).toBe(true); });
  test('a narrow window misses, and supplied tails repair it', () => { const a = run({ from: 2, to: 4, intervals: 4096 }), b = run({ from: 2, to: 4, intervals: 4096, tails: 1 }), c = run({ from: 2, to: 4, intervals: 4096, tails: 0.5 }); expect(a.worst[0]).toBeGreaterThan(0.05); expect(b.worst[0]).toBeLessThan(1e-5); expect(c.worst[0]).toBeCloseTo(a.worst[0] / 2, 4); });
  test('free electrons and a background work too', () => { const r = run({ material: { kind: 'oscillator', epsilonInfinity: 4, terms: [{ strength: 80, omega0: 0, gamma: 0.1 }] }, from: 0, to: 20, intervals: 16384, tails: 1 }); expect(r.background).toBe(4); expect(r.worst[0]).toBeLessThan(1e-4); });
  test('only a model has tails', () => { expect(() => run({ material: { kind: 'constant', n: 2, k: 0.1 }, tails: 1 })).toThrow('oscillator'); });
});
test('index and stack read materials alike', () => { const m = { kind: 'oscillator', epsilonInfinity: 1, terms: [{ strength: 9, omega0: 3, gamma: 0.3 }] }, [[n, k]] = ask(index, { material: m, wavelengths: [500] }); const s = flat([[1, 0], [1, 0], [1, 0]], [100], { wavelength: 500 }); s.materials[1] = { ...s.materials[1], model: m }; const a = ask(stack, { scene: toScene(s) }), b = ask(stack, { scene: toScene(flat([[1, 0], [n, k], [1, 0]], [100], { wavelength: 500 })) }); expect(a.reflected).toBeCloseTo(b.reflected, 12); });
