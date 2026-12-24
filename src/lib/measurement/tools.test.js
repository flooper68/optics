import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { coherence, initSync } from '../../wasm/optics_core.js';
import { constant, layer, toScene } from '../workbench/model';
import { PLANS, measure } from './polarimeter';
import { apply, check, degree, muellerOf, polarizer, retarder } from './polarization';
import { anglesOf, muellerOfPair, pairOf } from './response';
import { IDEAL, readMeasurement } from './settings';
import { poisson, random } from './signal';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const near = (a, b, tol = 1e-9) => a.forEach((v, i) => expect(Math.abs(v - b[i]), `entry ${i}: ${v} against ${b[i]}`).toBeLessThan(tol)), none = { tilt: 0, delay: 0, leak: 0 };
const sample = muellerOf(retarder(70, 25)).map((v, i) => 0.6 * v + 0.2 * muellerOf(polarizer(80))[i]);
describe('a polarimeter for the light of the workbench', () => {
  test('finds the matrix with every complete set of angles', () => { for (const plan of ['best', 'quarter', 'eight']) { const r = measure(sample, plan, none); near(r.m, sample); expect(r.known).toEqual([true, true, true, true]); expect(r.values.length).toBe(PLANS[plan].set.length); } });
  test('says what a polarizer alone cannot find', () => { const r = measure(sample, 'blind', none); expect(r.known).toEqual([true, true, true, false]); for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) expect(Math.abs(r.m[i] - sample[i])).toBeLessThan(1e-9); });
  test('faults that the calibration does not know change the matrix, and some make it impossible', () => {
    // Plates that are all turned too far act like a sample that turns the polarization, which is possible. A plate with a wrong delay makes one sign of the error impossible.
    const air = muellerOf([[1, 0], [0, 0], [0, 0], [1, 0]]), off = f => measure(air, 'eight', { ...none, ...f }).m, far = m => Math.max(...m.map((v, i) => Math.abs(v - air[i]))); expect(far(off({ tilt: 1 }))).toBeGreaterThan(0.02); expect(far(off({ delay: 5 }))).toBeGreaterThan(0.02);
    expect([check(off({ delay: 5 })).possible, check(off({ delay: -5 })).possible]).toContain(false); });
  test('noise grows by about what the condition number allows', () => { const rnd = random(3), N = 1e6; let sum = 0; for (let t = 0; t < 40; t++) { const r = measure(sample, 'best', none, v => poisson(v * N, rnd) / N); sum += r.m.reduce((a, v, i) => a + (v - sample[i]) ** 2, 0); } const size = Math.sqrt(sum / 40 / 16); expect(size).toBeGreaterThan(2e-4); expect(size).toBeLessThan(4e-3); });
});
describe('averaged light', () => {
  const plate = (theta, glass = 1.5) => ({ name: '', kind: 'grating', period: 500, periodY: 1, latticeAngle: 90, phi: 0, psi: 0, wavelength: 600, theta, polarization: 'TE', superstrate: 'air', substrate: 'air', layers: [layer(50000, 'glass')], materials: [constant('air', 'Air', 1), constant('glass', 'Glass', glass)] }), ask = (s, spread) => JSON.parse(coherence(JSON.stringify({ scene: toScene(s), settings: { harmonics: 0 }, layer: 0, spread, polarized: true }))).ok.polarized[0];
  const pair = v => ({ p: v[0], s: v[1], cross: [v[2], v[3]] });
  test('the matrix of a pair is that of the amplitudes behind it', () => { const j = [[0.3, 0.4], [0, 0], [0, 0], [-0.2, 0.6]]; near(muellerOfPair(pairOf(j)), muellerOf(j), 1e-12); });
  test('a thick plate loses polarization, but never more than is possible', () => {
    // At the Brewster angle p is not reflected at all, so the reflected light has only one polarization left.
    const brewster = Math.atan(1.5) * 180 / Math.PI, lost = v => degree(apply(muellerOfPair(pair(v)), [1, 0, 1, 0])); expect(lost(ask(plate(brewster), 200).r[2])).toBeCloseTo(1, 9);
    for (const theta of [0, 40, 75]) { const q = ask(plate(theta), 200), m = muellerOfPair(pair(q.r[2])); expect(check(m).possible).toBe(true); near(q.r[1], q.r[2], 2e-4); if (theta) expect(lost(q.r[2])).toBeLessThan(0.99999); expect(lost(q.r[0])).toBeCloseTo(1, 9); }
    expect(lost(ask(plate(0), 200).r[2])).toBeCloseTo(1, 9); const seen = anglesOf(pair(ask(plate(40), 200).r[2])); expect(seen.psi).toBeLessThan(45); expect(seen.delta).toBeCloseTo(180, 6);
  });
});
test('settings survive a file, and old files get an ideal instrument', () => {
  const m = { ...IDEAL, view: 'camera', thick: { layer: 'a', lost: false, spread: 20 }, meter: { on: true, plan: 'best', tilt: 1, delay: -2, leak: 0.01 }, camera: { magnification: 40, pixel: 3, fill: 0.8, focus: -200 } }; expect(readMeasurement(JSON.parse(JSON.stringify(m)))).toEqual(m);
  const old = JSON.parse(JSON.stringify(IDEAL)); delete old.thick; delete old.meter; delete old.camera; expect(readMeasurement(old)).toEqual(IDEAL); expect(readMeasurement({ meter: 5, camera: 'x', thick: 3 })).toEqual(IDEAL);
});
