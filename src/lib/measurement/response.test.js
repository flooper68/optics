import { describe, expect, test } from 'bun:test';
import { film } from './ellipsometry';
import { anglesOf, averaged, catchOrders, indexOf, jonesOfOrder, lights, mixing, pairOf, stages } from './response';
import { IDEAL, readMeasurement } from './settings';
import { apply, degree, muellerOf } from './polarization';

const order = (m, r, t, k, up, down) => ({ m, n: 0, r, t, angleR: up, angleT: down, k: [k, 0] }), deg = v => v * 180 / Math.PI;
// Straight down on a grating of 1000 nm at 500 nm: the first orders leave at 30° in air and at 19.47° in glass.
const orders = [order(-1, 0.05, 0.2, -0.5, -30, -deg(Math.asin(0.5 / 1.5))), order(0, 0.1, 0.4, 0, 0, 0), order(1, 0.05, 0.2, 0.5, 30, deg(Math.asin(0.5 / 1.5)))];
describe('light in a cone', () => {
  test('the index of the medium follows from the angles', () => { expect(indexOf(orders, 'reflected')).toBeCloseTo(1, 9); expect(indexOf(orders, 'transmitted')).toBeCloseTo(1.5, 9); expect(indexOf([orders[1]], 'reflected')).toBeNull(); });
  test('the same numerical aperture catches the same orders on both sides', () => {
    for (const [side, n] of [['reflected', 1], ['transmitted', 1.5]]) { const at = na => catchOrders(orders, { ...IDEAL, side, na }, n).caught, all = side === 'reflected' ? 0.2 : 0.8, zero = side === 'reflected' ? 0.1 : 0.4; expect(at(0.49)).toBeCloseTo(zero, 12); expect(at(0.51)).toBeCloseTo(all, 12); }
    expect(catchOrders(orders, { ...IDEAL, dark: true }).caught).toBeCloseTo(0.1, 12); expect(catchOrders(orders, { ...IDEAL, order: [1, 0] }).caught).toBeCloseTo(0.05, 12);
  });
});
describe('stages of a reading', () => {
  const x = Array.from({ length: 401 }, (_, i) => 500 + 0.05 * i), line = x.map(v => 1 / (1 + ((v - 510) / 0.5) ** 2)), m = { ...IDEAL, width: 1, kernel: 'lorentz' };
  test('a wide spectrometer lowers and widens a line', () => { const s = stages(x, line, line, m, true), top = Math.max(...s.expected.filter(v => v !== null)); // Two Lorentzians of 1 nm add up to one of 2 nm, half as high. At the ends the response reaches out of the range.
    expect(s.expected[200]).toBe(top); expect(top).toBeGreaterThan(0.49); expect(top).toBeLessThan(0.53); expect(s.cut).toBeGreaterThan(0); expect(s.expected[0]).toBeNull(); expect(s.coarse).toBe(false); });
  test('bandwidth does nothing to a sweep of an angle, and waits for a complete sweep', () => { expect(stages(x, line, line, m, false).expected).toEqual(line); expect(stages(x, line, [null, ...line.slice(1)], m, true).expected.every(v => v === null)).toBe(true); expect(stages([0, 10], [1, 1], [1, 1], m, true).coarse).toBe(true); });
  test('made-up readings scatter as much as stated and repeat for the same start', () => {
    const flat = Array.from({ length: 4000 }, (_, i) => i), y = flat.map(() => 0.3), at = { ...IDEAL, noise: true, electrons: 5000, read: 20 }, s = stages(flat, y, y, at, false), mean = s.readings.reduce((a, v) => a + v, 0) / 4000, sd = Math.sqrt(s.readings.reduce((a, v) => a + (v - mean) ** 2, 0) / 3999);
    expect(Math.abs(mean - 0.3)).toBeLessThan(4 * sd / Math.sqrt(4000) + 2e-4); expect(sd / s.error[0]).toBeGreaterThan(0.95); expect(sd / s.error[0]).toBeLessThan(1.05); expect(stages(flat, y, y, at, false).readings).toEqual(s.readings); expect(stages(flat, y, y, { ...at, seed: 2 }, false).readings).not.toEqual(s.readings); });
});
describe('polarization of an order', () => {
  test('columns of the Jones matrix are the answers to p and to s', () => { const p = { ...orders[1], er: [0.1, 0.2, 0.3, 0] }, s = { ...orders[1], er: [0, 0.4, -0.5, 0.1] }, j = jonesOfOrder(p, s, 'reflected'); expect(j).toEqual([[0.1, 0.2], [0, 0.4], [0.3, 0], [-0.5, 0.1]]); expect(jonesOfOrder(p, orders[1], 'reflected')).toBeNull();
    const M = muellerOf(j); expect(apply(M, lights.p)[0]).toBeCloseTo(0.01 + 0.04 + 0.09, 12); expect(apply(M, lights.s)[0]).toBeCloseTo(0.16 + 0.26, 12); expect(mixing(j)).toBeCloseTo((0.16 + 0.09) / (0.14 + 0.42), 12); for (const l of ['p', 's', 'diagonal', 'right']) expect(degree(apply(M, lights[l]))).toBeCloseTo(1, 9); });
});
describe('Ψ and Δ', () => {
  const at = (w, d = 1000) => { const { rp, rs } = film(w, 70, [{ n: 1.46, k: 0, thickness: d }], { n: 3.88, k: 0.02 }); return pairOf([rp, [0, 0], [0, 0], rs]); };
  test('they equal the size and the phase of rp/rs', () => { const q = anglesOf({ p: 0.04, s: 0.16, cross: [0.08 * Math.cos(1), 0.08 * Math.sin(1)] }); expect(q.psi).toBeCloseTo(deg(Math.atan(0.5)), 9); expect(q.delta).toBeCloseTo(360 - deg(1), 9); expect(q.polarized).toBeCloseTo(1, 12); });
  test('a thick film in a wide band depolarizes, a thin one does not', () => { const x = Array.from({ length: 201 }, (_, i) => 580 + 0.5 * i), over = d => anglesOf(averaged(x, x.map(w => at(w, d)), 630, 'gauss', 10)).polarized; expect(over(20)).toBeGreaterThan(0.9999); expect(over(20000)).toBeLessThan(0.97); });
  test('one missing reflection leaves Δ open', () => { expect(anglesOf({ p: 0, s: 0.2, cross: [0, 0] }).delta).toBeNull(); expect(anglesOf({ p: 0, s: 0, cross: [0, 0] }).polarized).toBeNull(); });
});
test('settings from a file are checked', () => { expect(readMeasurement(undefined)).toBeUndefined(); expect(readMeasurement({})).toEqual(IDEAL); expect(readMeasurement({ view: 'x', na: 99, width: -1, order: [1, 0.5], electrons: 'a', seed: 2.4 })).toEqual({ ...IDEAL, na: 4, seed: 2 }); expect(readMeasurement(JSON.parse(JSON.stringify({ ...IDEAL, order: [1, -1], width: 2 })))).toEqual({ ...IDEAL, order: [1, -1], width: 2 }); });
