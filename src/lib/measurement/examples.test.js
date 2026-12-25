import { describe, expect, test } from 'bun:test';
import { answer, contrast, image, overtone } from './nearfield';
import { SCAN, averagedPlate, fitScan, readout, invent, misfit, oxide, planck, plate, powers, precision, ringing, solutions, solveFilm, stored, widthOf, yieldFrom } from './examples';
import { angles, film } from './ellipsometry';
import { perThz } from './quantities';
import { smooth } from './signal';
const tip = { radius: 30, half: 300, swing: 30 }, peak = (f, a, b, n = 20000) => { let best = a; for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; if (f(x) > f(best)) best = x; } return best; };
describe('near field', () => {
  test('nothing below the tip gives no overtone', () => { for (const n of [1, 2, 3]) expect(Math.hypot(...overtone(n, 0, [0, 0], tip))).toBeLessThan(1e-14); expect(image([1, 0])).toEqual([0, 0]); });
  test('a metal reflects its image whole, and the signal dies with the height', () => { expect(image([-5000, 1000])[0]).toBeCloseTo(1, 3); const s = [0, 10, 30, 100].map(z => Math.hypot(...overtone(3, z, [1, 0], tip))); for (let i = 1; i < 4; i++) expect(s[i]).toBeLessThan(s[i - 1]); });
  test('higher overtones die faster', () => { const keep = n => Math.hypot(...overtone(n, 20, [0.8, 0.1], tip)) / Math.hypot(...overtone(n, 0, [0.8, 0.1], tip)); expect(keep(2)).toBeGreaterThan(keep(3)); expect(keep(3)).toBeGreaterThan(keep(4)); });
  test('an overtone equals the plain integral over one tap', () => { let re = 0, im = 0; const N = 20001; for (let i = 0; i < N; i++) { const a = Math.PI * (i + 0.5) / N, v = answer(tip.swing * (1 + Math.cos(a)), [0.8, 0.1], tip); re += v[0] * Math.cos(3 * a) / N; im += v[1] * Math.cos(3 * a) / N; } const o = overtone(3, 0, [0.8, 0.1], tip); expect(o[0]).toBeCloseTo(re, 8); expect(o[1]).toBeCloseTo(im, 8); });
  test('gold is brighter than silicon, silicon brighter than a weak dielectric', () => { expect(contrast(3, 0, [-5000, 1000], [11.7, 0], tip).size).toBeGreaterThan(1.3); expect(contrast(3, 0, [-5000, 1000], [11.7, 0], tip).size).toBeLessThan(5); expect(contrast(3, 0, [2, 0], [11.7, 0], tip).size).toBeLessThan(1); expect(contrast(3, 0, [11.7, 0], [11.7, 0], tip).size).toBeCloseTo(1, 12); });
});
test('a spectrum per nm and one per THz peak where Wien says', () => { expect(peak(x => planck(x, 5800), 200, 2000) * 5800 / 2897771.955).toBeCloseTo(1, 3); expect(peak(x => perThz(planck(x, 5800), x), 200, 3000) * 5800 / 5099436).toBeCloseTo(1, 3); });
describe('plate', () => {
  test('it equals the film solver', () => { for (const w of [500, 551.3, 632.8]) { const { rs } = film(w, 0, [{ n: 1.5, k: 0, thickness: 20000 }], { n: 1, k: 0 }); expect(plate(w, 1.5, 20000)).toBeCloseTo(rs[0] ** 2 + rs[1] ** 2, 10); } });
  test('strong averaging leaves the sum of the powers', () => { expect(powers(1.5)).toBeCloseTo(0.076923, 5); expect(averagedPlate(600, 1.5, 20000, 0, 600, 401)).toBeCloseTo(powers(1.5), 4); expect(averagedPlate(600, 1.5, 20000, 0, 0)).toBe(plate(600, 1.5, 20000)); });
});
describe('resonances', () => {
  const x = Array.from({ length: 4001 }, (_, i) => -10 + i * 0.005);
  test('one line without scattering, two with it', () => { expect(widthOf(x, x.map(v => stored(v, 1, 0)))).toBeCloseTo(1, 3); const y = x.map(v => stored(v, 1, 4)), top = Math.max(...y); expect(y[2000]).toBeLessThan(0.3 * top); expect(Math.abs(x[y.indexOf(top)])).toBeCloseTo(2, 1); });
  test('the area under the line stays, so scattering takes nothing', () => { const wide = Array.from({ length: 40001 }, (_, i) => -200 + i * 0.01), area = s => wide.reduce((t, v) => t + stored(v, 1, s), 0) * 0.01; expect(area(4) / area(0)).toBeCloseTo(1, 2); expect(area(0)).toBeCloseTo(Math.PI / 2, 1); });
  test('the ring-down agrees with the coupled waves step by step', () => { // da/dt = −a/2τ + iπs b, and the same for b
    const s = 0.7, tau = 1.3, h = 1e-4; let a = [1, 0], b = [0, 0]; for (let i = 0; i < 15000; i++) { const f = (p, q) => [-p[0] / (2 * tau) - Math.PI * s * q[1], -p[1] / (2 * tau) + Math.PI * s * q[0]], m = f(a, b), n = f(b, a), am = [a[0] + h / 2 * m[0], a[1] + h / 2 * m[1]], bm = [b[0] + h / 2 * n[0], b[1] + h / 2 * n[1]], u = f(am, bm), v = f(bm, am); a = [a[0] + h * u[0], a[1] + h * u[1]]; b = [b[0] + h * v[0], b[1] + h * v[1]]; }
    expect(a[0] ** 2 + a[1] ** 2).toBeCloseTo(ringing(1.5, tau, s), 5); });
  test('a wide spectrometer shows a wide line', () => { const y = x.map(v => stored(v, 1, 0)), seen = x.map(v => smooth(x, y, v, 'lorentz', 1).value); expect(widthOf(x, seen)).toBeGreaterThan(1.8); expect(widthOf(x, seen)).toBeLessThan(2.1); });
});
describe('inference', () => {
  test('noise of 0.02° leaves about 0.01 nm when only the thickness is open', () => { const q = invent([632.8], 100, 1.457, 0.02, 3), f = solveFilm(q, 95, 1.457, false); expect(Math.abs(f.values[0] - 100)).toBeLessThan(5 * f.sigma[0]); expect(f.sigma[0]).toBeLessThan(0.05); });
  test('one wavelength has several answers, five have one', () => { const one = invent([632.8], 100, 1.457, 0.02, 3), a = solutions(one, 1.457, false), period = 632.8 / (2 * Math.sqrt(1.457 ** 2 - Math.sin(70 * Math.PI / 180) ** 2)); expect(a.filter(f => f.chi < 12).map(f => Math.round((f.values[0] - 100) / period)).sort()).toEqual([0, 1, 2]); expect(misfit(one, 100 + period, 1.457)).toBeCloseTo(misfit(one, 100, 1.457), 3);
    const b = solutions(invent([450, 500, 550, 600, 650], 100, 1.457, 0.02, 3), 1.457, false); expect(Math.abs(b[0].values[0] - 100)).toBeLessThan(0.1); expect(b[1].chi).toBeGreaterThan(1000 * b[0].chi); });
  test('for a very thin film thickness and index cannot be told apart', () => { const thin = precision([632.8], 2, 1.457, 0.02), thick = precision([632.8], 100, 1.457, 0.02); expect(thin.sigma[1]).toBeGreaterThan(20 * thick.sigma[1]); expect(Math.abs(thin.correlation[0][1])).toBeGreaterThan(0.99); });
  test('the stated uncertainty is the scatter of repeated fits', () => { const w = [450, 550, 650], list = Array.from({ length: 200 }, (_, i) => solveFilm(invent(w, 100, 1.457, 0.05, i + 1), 99, 1.457, false).values[0]), mean = list.reduce((a, b) => a + b) / 200, sd = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / 199); expect(sd / solveFilm(invent(w, 100, 1.457, 0.05, 1), 99, 1.457, false).sigma[0]).toBeGreaterThan(0.85); expect(Math.abs(mean - 100)).toBeLessThan(4 * sd / Math.sqrt(200)); });
  test('the oxide shifts Δ by the amount in the literature', () => { const a = oxide([632.8], 0.001, 1.457), b = oxide([632.8], 1, 1.457); expect((a[1] - b[1]) / 10).toBeGreaterThan(0.25); expect((a[1] - b[1]) / 10).toBeLessThan(0.35); });
});
test('two lifetimes give the yield', () => { const kr = 0.03, kn = 0.02; expect(yieldFrom(1 / (kr + kn), 1 / (1.4 * kr + kn), 1.4)).toBeCloseTo(0.6, 12); });

test('a real scan of an oxide film: what each fit finds, as on the page', () => {
  expect(SCAN.angles).toHaveLength(31);
  const [one, two, tilt, silicon] = ['one', 'two', 'tilt', 'silicon'].map(k => fitScan(k));
  expect(one.values[0]).toBeCloseTo(122.2, 1); expect(two.values[0]).toBeCloseTo(122, 1); expect(two.values[1]).toBeCloseTo(1.459, 3); expect(two.error[0]).toBeCloseTo(0.13, 2);
  expect(tilt.values[0]).toBeCloseTo(125, 1); expect(tilt.left / two.left).toBeGreaterThan(0.6); expect(tilt.left / two.left).toBeLessThan(0.7); expect(tilt.values[1]).toBeCloseTo(1.44, 2); expect(tilt.values[2]).toBeCloseTo(0.74, 1);
  expect(silicon.values[0]).toBeCloseTo(135.9, 1); expect(silicon.values[1]).toBeCloseTo(1.372, 3); expect(silicon.values[2]).toBeCloseTo(3.14, 1); expect(silicon.left / two.left).toBeCloseTo(0.27, 2);
  for (const [start, at, times] of [[60, 77.6, 3.85], [300, 392, 5.57]]) { const f = fitScan('two', start); expect(f.values[0]).toBeCloseTo(at, 0); expect(f.left / two.left).toBeCloseTo(times, 1); }
});
test('the readout of the instrument is the same as Ψ and Δ', () => { const f = film(632.8, 70, [{ n: 1.46, k: 0, thickness: 122 }], { n: 3.882, k: 0.019 }), { psi, delta } = angles(f), r = Math.PI / 180, [x, y] = readout(70, 122, 1.46); expect(x).toBeCloseTo(-Math.sin(2 * psi * r) * Math.cos(delta * r), 10); expect(y).toBeCloseTo(Math.sin(2 * psi * r) * Math.sin(delta * r), 10); });
