import { describe, expect, test } from 'bun:test';
import { absorbance, alpha, cone, depth, perThz, photonsPerMw, toEv, toThz, widthGhz } from './quantities';
import { collect, gratingAngles, sphere, substitution } from './collection';
import { analyzer, angles, film, pseudo, ratio } from './ellipsometry';
import { four as fourSettings, ideal, inverse, reads, readings, recover, recoverMatrix, table, turning } from './polarimeter';
import { acquire, blurred, decay, erf, expected, five, four, lifetime, lorentz, poisson, random, seen, share, smooth, steps, step, unwrap, voigt } from './signal';
import { fit, spread } from './fit';
import { muellerOf, polarizer, retarder, stokesOf } from './polarization';
import { abs2, arg, c } from './complex';
const RAD = Math.PI / 180, order = (m, r, t, a, b = a) => ({ m, n: 0, r, t, angleR: a, angleT: b });
const least = (x, y) => { let best = 0; for (let i = 1; i < y.length; i++) if (y[i] < y[best]) best = i; return x[best]; };
/** Half width of a sampled line, by going down from the top on both sides. */
const width = f => { let lo = 0, hi = 50; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; f(m) > f(0) / 2 ? lo = m : hi = m; } return 2 * lo; };

describe('quantities', () => {
  test('known values', () => {
    expect(toThz(1550)).toBeCloseTo(193.414, 3); expect(toEv(633)).toBeCloseTo(1.9587, 4); expect(photonsPerMw(633)).toBeCloseTo(3.1866e15, -12); expect(widthGhz(1, 1550)).toBeCloseTo(124.78, 2);
    expect(absorbance(0.1)).toBeCloseTo(1, 12); expect(absorbance(0)).toBeNull(); expect(cone(1)).toBeCloseTo(2 * Math.PI, 12); expect(alpha(1, 1000) * depth(1, 1000) * 1e-7).toBeCloseTo(1, 12); expect(depth(0, 500)).toBeNull();
  });
  test('the same power, whichever way the spectrum is divided', () => {
    // A black body at 5778 K peaks at 501.5 nm per nm, and at 339.7 THz, that is 882.5 nm, per THz.
    const x = Array.from({ length: 40000 }, (_, i) => 200 + i * 0.1), b = x.map(l => 1 / (l ** 5 * (Math.exp(14387768.8 / (l * 5778)) - 1))), per = x.map((l, i) => -perThz(b[i], l)); expect(Math.abs(least(x, b.map(v => -v)) - 501.5)).toBeLessThan(0.3); expect(Math.abs(least(x, per) - 882.5)).toBeLessThan(1);
    let a = 0, f = 0; for (let i = 1; i < x.length; i++) { a += (b[i] + b[i - 1]) / 2 * (x[i] - x[i - 1]); f -= (per[i] + per[i - 1]) / 2 * (toThz(x[i - 1]) - toThz(x[i])); } expect(f / a).toBeCloseTo(1, 6);
  });
});
describe('collected power', () => {
  const orders = [order(-1, 0.1, 0.2, -30), order(0, 0.3, 0.15, 0), order(1, 0.1, 0.15, 30)], c = { side: 'reflected', na: 1, axis: 'normal' };
  test('limits', () => {
    expect(collect(orders, c).caught).toBeCloseTo(0.5, 12); expect(collect(orders, { ...c, na: 0 }).caught).toBe(0); expect(collect(orders, { ...c, order: [1, 0] }).caught).toBeCloseTo(0.1, 12); expect(collect(orders, { ...c, dark: true }).caught).toBeCloseTo(0.2, 12);
    expect(collect(orders, { ...c, na: 0.49 }).caught).toBeCloseTo(0.3, 12); expect(collect(orders, { ...c, na: 0.5 }).caught).toBeCloseTo(0.5, 12); const t = collect(orders, { ...c, na: 0.2, side: 'transmitted' }); expect(t.caught + t.missed).toBeCloseTo(t.all, 12);
    expect(collect([{ ...orders[0], angleR: null }], c).list).toHaveLength(0); const tilted = [order(0, 0.5, 0, 40), order(1, 0.2, 0, 10)]; expect(collect(tilted, { ...c, na: 0.1, axis: 'specular' }).caught).toBeCloseTo(0.5, 12); expect(collect(tilted, { ...c, na: 0.1 }).caught).toBe(0);
    // Directions out of the plane of incidence: 20° along x and 20° along y are 27.99° apart.
    const cross = [{ ...order(0, 1, 0, 20), k: [0.34, 0] }, { ...order(0, 1, 0, 20), n: 1, k: [0, 0.34] }]; expect(collect(cross, { ...c, axis: 'specular' }).list[1].off).toBeCloseTo(Math.acos(Math.cos(20 * RAD) ** 2) / RAD, 9);
  });
  test('grating equation', () => { const a = gratingAngles(1000, 600, 0); expect(a.map(v => v.m)).toEqual([-1, 0, 1]); expect(a[2].angle).toBeCloseTo(36.8699, 4); expect(gratingAngles(500, 600, 0)).toHaveLength(1); });
  test('sphere: the sum over all bounces', () => {
    const s = sphere(0.97, 0.04); let light = 0.97, all = 0; for (let i = 0; i < 4000; i++) { all += light; light *= 0.97 * 0.96; } expect(s.multiplier).toBeCloseTo(all, 9); expect(sphere(0.99, 0).multiplier).toBeCloseTo(99, 9);
    const r = substitution(0.5, 0.99, 0.98, 0.02, 0.01); expect(r.ratio).toBeLessThan(r.truth); expect(substitution(0.99, 0.99, 0.98, 0.02, 0.01).ratio).toBeCloseTo(1, 12);
  });
});
describe('ellipsometry', () => {
  test('a bare surface', () => {
    const b = Math.atan(1.5) / RAD, at = angles(film(600, b, [], { n: 1.5, k: 0 }), 1e-9); expect(at.psi).toBeLessThan(1e-6); expect(at.delta).toBeNull(); expect(angles(film(600, b - 5, [], { n: 1.5, k: 0 })).delta).toBeCloseTo(180, 9); expect(Math.min(angles(film(600, b + 5, [], { n: 1.5, k: 0 })).delta, 360 - angles(film(600, b + 5, [], { n: 1.5, k: 0 })).delta)).toBeCloseTo(0, 6);
    const n = film(600, 0, [], { n: 2, k: 1 }); expect(n.rp[0]).toBeCloseTo(-n.rs[0], 12); expect(n.rp[1]).toBeCloseTo(-n.rs[1], 12); expect(angles(n).psi).toBeCloseTo(45, 9); expect(angles(n).delta).toBeCloseTo(180, 9);
    // Absorbing surfaces have Δ between 0° and 180° in this convention, and their constants come back.
    for (const [N, k] of [[3.87, 0.016], [0.2, 3.4], [2.4, 1.1]]) { const a = angles(film(633, 70, [], { n: N, k })); expect(a.delta).toBeGreaterThan(0); expect(a.delta).toBeLessThan(180); const p = pseudo(a.psi, a.delta, 70); expect(p.n).toBeCloseTo(N, 8); expect(p.k).toBeCloseTo(k, 8); }
  });
  test('films against Airy’s sum of all passes', () => {
    for (const [n, k, d, theta] of [[1.46, 0, 120, 65], [2.1, 0.05, 340, 50], [1.8, 0.6, 60, 75]]) for (const p of [true, false]) {
      const kx = Math.sin(theta * RAD), N = [[1, 0], [n, k], [3.87, 0.016]], q = N.map(([a, b]) => { const x = a * a - b * b - kx * kx, y = 2 * a * b, r = Math.hypot(x, y); return [Math.sqrt((r + x) / 2), Math.sqrt(Math.max(0, (r - x) / 2))]; });
      const M = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], D = (a, b) => { const s = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / s, (a[1] * b[0] - a[0] * b[1]) / s]; }, P = (a, b) => [a[0] + b[0], a[1] + b[1]], S = (a, b) => [a[0] - b[0], a[1] - b[1]];
      const f = (i, j) => { const [u, v] = p ? [M(M(N[j], N[j]), q[i]), M(M(N[i], N[i]), q[j])] : [q[i], q[j]]; return D(S(u, v), P(u, v)); }, t = (i, j) => { const [u, v] = p ? [M(M(N[i], N[j]), q[i]), P(M(M(N[j], N[j]), q[i]), M(M(N[i], N[i]), q[j]))] : [q[i], P(q[i], q[j])]; return D([2 * u[0], 2 * u[1]], v); };
      const w = 4 * Math.PI * d / 633, e = [Math.exp(-w * q[1][1]) * Math.cos(w * q[1][0]), Math.exp(-w * q[1][1]) * Math.sin(w * q[1][0])]; let sum = f(0, 1), wave = M(M(t(0, 1), t(1, 0)), M(f(1, 2), e)); for (let i = 0; i < 400; i++) { sum = P(sum, wave); wave = M(wave, M(M(f(1, 0), f(1, 2)), e)); }
      const r = film(633, theta, [{ n, k, thickness: d }], { n: 3.87, k: 0.016 }), v = p ? r.rp : r.rs; expect(v[0]).toBeCloseTo(sum[0], 11); expect(v[1]).toBeCloseTo(sum[1], 11);
    }
  });
  test('readings behind an analyzer', () => { const f = film(633, 70, [{ n: 1.46, k: 0, thickness: 100 }], { n: 3.87, k: 0.016 }), { psi, delta } = angles(f), { a, b } = analyzer(psi, delta), I = A => abs2([f.rp[0] * Math.cos(A) + f.rs[0] * Math.sin(A), f.rp[1] * Math.cos(A) + f.rs[1] * Math.sin(A)]), mean = (I(0) + I(Math.PI / 2)) / 2; for (const A of [0.2, 1, 2.3]) expect(I(A) / mean).toBeCloseTo(1 + a * Math.cos(2 * A) + b * Math.sin(2 * A), 10); expect(arg(ratio({ psi, delta }))).toBeCloseTo(-(delta > 180 ? delta - 360 : delta) * RAD, 10); });
});
describe('polarimeter', () => {
  const lights = [[1, 1, 0, 0], [2, 0.3, -1.1, 0.7], [1, 0, 0, 0], [1, 0, 0, -1]];
  test('light comes back from its readings', () => { for (const s of lights) for (const set of [fourSettings, turning(8)]) { const q = ideal(132), r = recover(readings(s, set, q), set, q); s.forEach((v, i) => expect(r.stokes[i]).toBeCloseTo(v, 10)); expect(r.left).toBeLessThan(1e-12); expect(r.rank).toBe(4); } });
  test('the best four settings', () => { const k = d => inverse(fourSettings.map(s => reads(s, ideal(d)))).condition; expect(k(131.8)).toBeCloseTo(Math.sqrt(3), 2); expect(k(90)).toBeGreaterThan(2.5); for (const d of [110, 150]) expect(k(d)).toBeGreaterThan(k(132)); });
  test('too few or poor settings are found out', () => { expect(inverse(turning(3).map(s => reads(s, ideal()))).rank).toBe(3); expect(inverse(turning(8).map(s => reads(s, ideal(180)))).rank).toBe(3); expect(inverse(turning(8).map(s => reads(s, ideal(180)))).condition).toBe(Infinity); });
  test('errors of the instrument show up as wrong light', () => { const real = { delay: 95, leak: 0, tilt: 1 }, set = turning(16), s = [1, 1, 0, 0], r = recover(readings(s, set, real), set, ideal(90)); expect(Math.abs(r.stokes[3])).toBeLessThan(0.1); expect(Math.hypot(r.stokes[1] - 1, r.stokes[2])).toBeGreaterThan(0.02); const right = recover(readings(s, set, real), set, real); expect(right.stokes[1]).toBeCloseTo(1, 10); });
  test('a whole matrix comes back', () => { const m = muellerOf(retarder(70, 25)).map((v, i) => 0.6 * v + 0.4 * muellerOf(polarizer(80))[i]), q = ideal(132), t = table(m, turning(6), turning(6), q), r = recoverMatrix(t, turning(6), turning(6), q); r.m.forEach((v, i) => expect(v).toBeCloseTo(m[i], 9)); expect(r.rank).toBe(16); });
});
describe('signals', () => {
  const d = { efficiency: 0.6, dark: 5, read: 4, well: 20000, bits: 12, exposure: 0.1 };
  test('noise has the stated mean and spread', () => {
    for (const mean of [0.7, 40, 700, 5000]) { const r = random(7), n = 20000, v = Array.from({ length: n }, () => poisson(mean, r)), a = v.reduce((s, x) => s + x, 0) / n, s = v.reduce((t, x) => t + (x - a) ** 2, 0) / (n - 1); expect(Math.abs(a - mean)).toBeLessThan(4.5 * Math.sqrt(mean / n)); expect(Math.abs(s / mean - 1)).toBeLessThan(4.5 * Math.sqrt((2 + 1 / mean) / n)); }
    const r = random(3), n = 20000, e = expected(30000, d), g = step(d), v = Array.from({ length: n }, () => acquire(30000, d, r) * g), a = v.reduce((s, x) => s + x, 0) / n, s = v.reduce((t, x) => t + (x - a) ** 2, 0) / n; expect(Math.abs(a - e.light - e.dark)).toBeLessThan(4.5 * e.noise / Math.sqrt(n)); expect(s / (e.noise ** 2 + g * g / 12)).toBeCloseTo(1, 1);
    expect([1, 2, 3].map(() => acquire(30000, d, random(5)))).toEqual(Array(3).fill(acquire(30000, d, random(5)))); expect(acquire(1e9, d, random(1))).toBeGreaterThan(4080); expect(expected(1e9, d).full).toBe(true);
  });
  test('pixels', () => {
    for (const [w, L] of [[3, 10], [9, 10], [20, 10]]) { let re = 0, im = 0; for (let i = 0; i < 20000; i++) { const x = (i + 0.5) / 20000 * w - w / 2; re += Math.cos(2 * Math.PI * x / L) / 20000; im += Math.sin(2 * Math.PI * x / L) / 20000; } expect(blurred(w, L)).toBeCloseTo(Math.hypot(re, im), 6); }
    expect(seen(1, 10)).toBeCloseTo(10, 9); expect(seen(9, 10)).toBeCloseTo(90, 9); expect(seen(10, 10)).toBe(Infinity);
  });
  test('responses', () => {
    let s = 0; for (let i = 0; i < 20000; i++) s += Math.exp(-(((i + 0.5) * 3e-5 * 2) ** 2)) * 6e-5; expect(erf(1.2)).toBeCloseTo(2 / Math.sqrt(Math.PI) * s, 8); expect(erf(2.4999)).toBeCloseTo(erf(2.5001), 4); expect(erf(3)).toBeCloseTo(0.9999779095030014, 13);
    for (const k of ['gauss', 'lorentz', 'box']) { expect(share(k, 2, -1e9, 1e9)).toBeCloseTo(1, 8); const peak = share(k, 2, -1e-3, 1e-3); if (k !== 'box') expect(share(k, 2, 1 - 1e-3, 1 + 1e-3) / peak).toBeCloseTo(0.5, 5); }
    const x = Array.from({ length: 4001 }, (_, i) => 1000 + (i - 2000) * 0.01), flat = x.map(() => 0.37); expect(smooth(x, flat, 1000, 'gauss', 1).value).toBeCloseTo(0.37, 12); expect(smooth(x, x.map(v => lorentz(v, 1000, 1)), 1000.004, 'gauss', 0).value).toBeCloseTo(1, 3); expect(smooth(x, flat, 980, 'gauss', 1).lost).toBeCloseTo(0.5, 9);
    for (const [line, w] of [[1, 0.5], [1, 2]]) { const y = x.map(v => lorentz(v, 1000, line)), seenWidth = width(o => smooth(x, y, 1000 + o, 'gauss', w).value); expect(Math.abs(seenWidth / voigt(line, w) - 1)).toBeLessThan(2e-3); }
  });
  test('decays', () => {
    for (const [t, tau, w] of [[0.3, 1, 0.5], [2, 1, 0.5], [-0.2, 1, 0.8], [0.1, 0.02, 1]]) { const s = w / 2.3548200450309493; let sum = 0; const n = 200000, end = Math.min(40 * tau, 10); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * end; sum += Math.exp(-u / tau) * Math.exp(-((t - u) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)) * end / n; } expect(Math.abs(decay(t, tau, w) / sum - 1)).toBeLessThan(1e-5); }
    expect(lifetime(1e5, 1550) * 1e12).toBeCloseTo(82.29, 1);
  });
  test('phase steps', () => {
    const q = Math.PI / 2; for (const p of [-3, -1, 0.4, 2.8]) { expect(four(steps(p, 0.3, [0, q, 2 * q, 3 * q]))).toBeCloseTo(p, 12); expect(five(steps(p, 0.3, [-2 * q, -q, 0, q, 2 * q]))).toBeCloseTo(p, 12); }
    const worst = (f, s) => Math.max(...Array.from({ length: 200 }, (_, i) => { const p = -3 + i * 0.03, e = f(steps(p, 0.5, s, 1.05)) - p; return Math.abs(e - 2 * Math.PI * Math.round(e / 2 / Math.PI)); })); const off = worst(five, [-2 * q, -q, 0, q, 2 * q]); expect(off).toBeLessThan(0.004); expect(worst(four, [0, q, 2 * q, 3 * q])).toBeGreaterThan(20 * off);
    const p = Array.from({ length: 50 }, (_, i) => i * 0.7), w = p.map(v => Math.atan2(Math.sin(v), Math.cos(v))); unwrap(w).forEach((v, i) => expect(v).toBeCloseTo(p[i], 10));
  });
});
describe('fits', () => {
  test('a straight line has a closed solution', () => {
    const x = [0, 1, 2, 3, 4], y = [1.1, 2.9, 5.2, 7.1, 8.8], noise = x.map(() => 0.2), mx = 2, my = y.reduce((a, b) => a + b) / 5, b = x.reduce((t, v, i) => t + (v - mx) * (y[i] - my), 0) / 10, r = fit(p => x.map(v => p[0] + p[1] * v), y, noise, [0, 0], [1e-3, 1e-3], [-10, -10], [10, 10]);
    expect(r.values[1]).toBeCloseTo(b, 8); expect(r.values[0]).toBeCloseTo(my - b * mx, 8); expect(r.sigma[1]).toBeCloseTo(0.2 / Math.sqrt(10), 8); expect(r.sigma[0]).toBeCloseTo(0.2 * Math.sqrt(0.2 + 0.4), 8); expect(r.correlation[0][1]).toBeCloseTo(-Math.sqrt(4 / 6), 6);
  });
  test('two parameters that act alike cannot be told apart', () => { const f = p => [1, 2, 3].map(x => p[0] * p[1] * x); const s = spread(q => f(q), [2, 3], [1e-3, 1e-3]); expect(s.sigma[0] > 1e3 || !Number.isFinite(s.sigma[0])).toBe(true); });
  test('thickness and index of a film from Ψ and Δ', () => {
    const waves = Array.from({ length: 30 }, (_, i) => 400 + 15 * i), model = ([n, d]) => waves.flatMap(w => { const a = angles(film(w, 70, [{ n, k: 0, thickness: d }], { n: 3.9, k: 0.02 })); return [Math.cos(2 * a.psi * RAD), Math.sin(2 * a.psi * RAD) * Math.cos(a.delta * RAD)]; }), data = model([1.46, 312]), r = fit(model, data, data.map(() => 0.005), [1.5, 290], [1e-4, 1e-2], [1.2, 10], [2.5, 900]); expect(r.values[0]).toBeCloseTo(1.46, 6); expect(r.values[1]).toBeCloseTo(312, 4); expect(r.settled).toBe(true);
    const far = fit(model, data, data.map(() => 0.005), [1.5, 60], [1e-4, 1e-2], [1.2, 10], [2.5, 900]); expect(far.chi).toBeGreaterThan(100);
  });
  test('stokes of a wave', () => expect(stokesOf([c(1), c(0, 1)])[0]).toBe(2));
});
