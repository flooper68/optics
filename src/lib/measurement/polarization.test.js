import { describe, expect, test } from 'bun:test';
import { abs2, c, cis, mul } from './complex';
import { act, apply, chain, check, degree, diattenuation, eigenvalues, ellipse, isLight, jonesFrom, jonesOf, mixture, muellerOf, normalized, polarizer, purity, retarder, stokesOf } from './polarization';
const near = (a, b, p = 12) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], p));
const S = Math.SQRT1_2, H = [c(1), c(0)], V = [c(0), c(1)], D = [c(S), c(S)];
describe('polarized light', () => {
  test('known states', () => {
    near(stokesOf(H), [1, 1, 0, 0]); near(stokesOf(V), [1, -1, 0, 0]); near(stokesOf(D), [1, 0, 1, 0]);
    // exp(−iωt) with y a quarter turn ahead in phase, (1, i): x = cos ωt, y = sin ωt. That turns from x to y, anticlockwise for the receiver, so left-handed.
    near(stokesOf([c(S), c(0, S)]), [1, 0, 0, -1]); expect(ellipse([1, 0, 0, -1]).right).toBe(false); expect(ellipse([2, 0, 1.2, 1.6]).angle).toBeCloseTo(45, 10);
  });
  test('Malus’s law and wave plates against the textbook', () => {
    for (const a of [0, 20, 45, 70, 90]) expect(stokesOf(act(polarizer(a), H))[0]).toBeCloseTo(Math.cos(a * Math.PI / 180) ** 2, 12);
    expect(apply(muellerOf(polarizer(33)), [1, 0, 0, 0])[0]).toBeCloseTo(0.5, 12);
    for (const a of [10, 30]) near(stokesOf(act(retarder(180, a), H)), [1, Math.cos(4 * a * Math.PI / 180), Math.sin(4 * a * Math.PI / 180), 0]);
    // Fast axis along x: y falls behind by a quarter. The field D becomes (1, −i·…): with exp(−iωt) a later phase is a factor exp(+iδ).
    near(stokesOf(act(retarder(90, 0), D)), [1, 0, 0, -1]);
    // Printed in Goldstein, Polarized Light: ideal polarizer and quarter-wave plate.
    near(muellerOf(polarizer(0)), [0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const q = muellerOf(retarder(90, 0)); near([q[0], q[5], q[10], q[15]], [1, 1, 0, 0]); expect(Math.abs(q[11])).toBeCloseTo(1, 12); expect(q[14]).toBeCloseTo(-q[11], 12);
  });
  test('Jones and Mueller give the same light', () => {
    let k = 1; const r = () => (k = k * 16807 % 2147483647) / 2147483647 - 0.5;
    for (let i = 0; i < 20; i++) { const j = [0, 1, 2, 3].map(() => c(r(), r())), v = [c(r(), r()), c(r(), r())]; near(apply(muellerOf(j), stokesOf(v)), stokesOf(act(j, v))); const back = jonesFrom(muellerOf(j)); near(muellerOf(back), muellerOf(j), 10); near(muellerOf(j.map(x => mul(x, cis(1.3)))), muellerOf(j)); expect(check(muellerOf(j)).single).toBe(true); expect(purity(muellerOf(j))).toBeCloseTo(1, 9); near(stokesOf(jonesOf(stokesOf(v))), stokesOf(v), 10); }
  });
  test('mixtures lose polarization, coherent sums do not', () => {
    const a = polarizer(0), b = polarizer(90), mix = mixture([{ m: muellerOf(a), weight: 1 }, { m: muellerOf(b), weight: 1 }]); near(mix, [0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(check(mix).single).toBe(false); expect(check(mix).possible).toBe(true); expect(jonesFrom(mix)).toBeNull(); expect(purity(mix)).toBeCloseTo(1 / Math.sqrt(3), 12);
    // The same two halves added as fields are plain glass: diagonal light stays diagonal.
    expect(degree(apply(mix, stokesOf(D)))).toBeCloseTo(0, 12); expect(degree(stokesOf(D))).toBeCloseTo(1, 12);
    const all = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; expect(purity(all)).toBe(0); near(check(all).values, [0.25, 0.25, 0.25, 0.25]);
  });
  test('impossible or empty cases say so', () => {
    expect(isLight([1, 0.9, 0.9, 0])).toBe(false); expect(degree([0, 0, 0, 0])).toBeNull(); expect(ellipse([1, 0, 0, 0])).toBeNull(); expect(jonesOf([1, 0.5, 0, 0])).toBeNull(); expect(normalized(Array(16).fill(0))).toBeNull(); expect(diattenuation(Array(16).fill(0))).toBeNull();
    // Diagonal (1, 1, 1, −1) keeps every state inside the sphere, yet no element does it.
    expect(check([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1]).possible).toBe(false); expect(check(muellerOf(polarizer(0)).map(v => 3 * v)).passive).toBe(false);
  });
  test('elements in a row', () => { near(chain(muellerOf(polarizer(90)), muellerOf(polarizer(0))), Array(16).fill(0)); expect(stokesOf(act(polarizer(90, 1e-4), H))[0]).toBeCloseTo(1e-4, 14); near(eigenvalues([[c(2), c(0, 1)], [c(0, -1), c(2)]]), [3, 1]); expect(diattenuation(muellerOf(polarizer(12, 0.25)))).toBeCloseTo(0.6, 12); expect(abs2(c(3, 4))).toBe(25); });
});
