import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { cavity, initSync, repeat, solve } from '../../wasm/optics_core.js';
import { SUN, current, photons, resonance } from './devices';
import { getMethod, settingsFor } from './methods';
import { air, constant, layer, toScene } from './model';
import { EXAMPLES, exampleDoc, exampleOpening, vcsel } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const modes = (structure, request) => { const r = JSON.parse(cavity(JSON.stringify({ scene: toScene(structure), ...request }))); if (r.error) throw new Error(r.error); return r.ok; };
const tools = (e, custom) => ({ solve: async s => { const m = getMethod(e.reference), r = solve(JSON.stringify({ scene: toScene(s), method: m.id, settings: settingsFor(m, s.kind, custom) })), j = JSON.parse(r.json); r.free(); if (j.error) throw new Error(j.error); return j.ok; }, modes: async r => modes(e.structure, r), pair: async (s, wavelengths) => { const r = JSON.parse(repeat(JSON.stringify({ scene: toScene(s), first: 0, count: 2, wavelengths }))); if (r.error) throw new Error(r.error); return r.ok; } });
/** Largest difference that is accepted, in the unit of the printed value. */
const ALLOWED = { vcsel: { wavelength: 0.02, damping: 0.02, index: 0.0005 }, 'mirror-tm': { contact: 1, gap: 1 }, 'mirror-te': { contact: 1, gap: 1 }, slab: { position: 2e-4, half: 0.03 }, wires: { wide: 0.2, tall: 0.2 },
  // The printed range of the mirror comes from an approximate formula, checked below.
  reflector: { range: 0.4, centre: 0.1, d0: 0.06, e45: 0.06, e80: 0.06, m45: 0.08, m80: 0.12 }, broad: { from: 0.025, to: 0.01 }, broader: { from: 0.005, to: 0.005, from3: 0.01, to3: 0.015 }, trapped: { low: 0.5, high: 2, along: 0.005 }, sphere: { magnetic: 1.5, height: 0.2, electric: 1.5, four: 1.5 }, fins: { best: 1 },
  // The paper prints measurements; the page compares the parts of the balance.
  cooling: { sun: 0.6, net: 8, below: 1.3 },
  // Another method in the paper, on a grid that it does not describe.
  guided: { first: 0.003, firstHalf: 0.25, second: 0.0035, secondHalf: 0.06, dark: 0.001, quality: 10 },
  butterfly: { alongAt: 3, along: 0.005, acrossAt: 4, across: 0.005 }, germanium: { back: 1.5, gold: 0.5, film: 3, dip10: 32, dip20: 30 },
  // The volume is 5.8 here, so the light is a little less crowded than printed.
  pillar: { volume: 1, faster: 6.5 }, absorber: { at: 28, left: 0.02 },
  // Read from a measured curve, a slope the inventors give, and what they expected from it.
  rods3d: { five: 2, cell: 0.6, eight: 0.4 },
  // The paper simplifies the silver around the holes, so its peaks lie at shorter wavelengths. The page explains it.
  'silver-holes': { first: 9, second: 29 } };

describe('published devices', () => {
  for (const e of EXAMPLES.filter(v => v.published?.derive)) test(e.title, async () => {
    const got = await e.published.derive(tools(e, e.structure.kind === 'crossed' ? { harmonics: ['wires', 'trapped', 'guided'].includes(e.id) ? 3 : 5, ...(e.id === 'absorber' ? { resolution: 10 } : {}) } : {}), e.structure);
    for (const v of e.published.values) { expect(ALLOWED[e.id][v.quantity], v.label).toBeNumber(); expect(Math.abs(got[v.quantity] - v.value), `${v.label}: ${got[v.quantity]}`).toBeLessThan(ALLOWED[e.id][v.quantity]); }
  }, 60000);
  test('each opens with its own panel', () => { expect(exampleOpening('vcsel').tab).toBe('modes'); /* Too large for a plane wave, so there is no field to show at first. */ expect(exampleOpening('vcsel').show).toBe('structure'); expect(exampleOpening('wires').tab).toBe('sunlight'); expect(exampleOpening('rods')).toBeUndefined(); });
});
describe('modes', () => {
  test('a flat cavity has its mode where the ordinary method finds the dip of the mirror', () => {
    const s = { ...exampleDoc('rods').structure, kind: 'grating', theta: 0, period: 200, wavelength: 600, materials: [air, constant('h', 'High', 2.3), constant('l', 'Low', 1.45)], layers: [...Array.from({ length: 5 }, () => [layer(600 / 4 / 2.3, 'h'), layer(600 / 4 / 1.45, 'l')]).flat(), layer(300, 'air'), ...Array.from({ length: 5 }, () => [layer(600 / 4 / 1.45, 'l'), layer(600 / 4 / 2.3, 'h')]).flat()], substrate: 'air' };
    s.layers = s.layers.map(l => ({ ...l, shapes: [] })); const m = modes(s, { from: 580, to: 620, count: 1, gain: 'h' }).modes[0]; let best = [0, 0];
    for (let w = m.wavelength - 3; w < m.wavelength + 3; w += 0.05) { const r = solve(JSON.stringify({ scene: toScene({ ...s, wavelength: w }), method: 'li', settings: settingsFor(getMethod('li'), 'grating', { harmonics: 0 }) })), t = JSON.parse(r.json).ok.transmitted; r.free(); if (t > best[0]) best = [t, w]; }
    expect(best[0]).toBeGreaterThan(0.99); expect(Math.abs(best[1] - m.wavelength)).toBeLessThan(0.1); expect(m.threshold.gain).toBeGreaterThan(0);
  });
  // Light needs a sheet of dipoles with gain that makes up for what both sides carry away: the sum of their admittances, seen from the well.
  test('a thin sheet of dipoles reaches its threshold where the mode finder says', () => {
    const s = vcsel(6000, 5); s.layers = s.layers.map(l => ({ ...l, material: l.shapes[0]?.material ?? l.material, shapes: [] })); s.kind = 'grating'; const n = s.layers.map(l => s.materials.find(m => m.id === l.material).model.n), at = s.layers.findIndex(l => l.material === 'well'), d = s.layers[at].thickness;
    const side = (list, end, k) => list.reduceRight(([a, b], [m, h]) => { const c = Math.cos(m * k * h), q = Math.sin(m * k * h), x = [a * c, b * c - m * q], y = [c + b * q / m, -a * q / m], z = y[0] ** 2 + y[1] ** 2; return [(x[0] * y[0] + x[1] * y[1]) / z, (x[1] * y[0] - x[0] * y[1]) / z]; }, [end, 0]);
    const stack = (from, to) => s.layers.slice(from, to).map((l, i) => [n[from + i], l.thickness]), both = w => { const k = 2 * Math.PI / w, a = side([[n[at], d / 2], ...stack(0, at).reverse()], 1, k), b = side([[n[at], d / 2], ...stack(at + 1)], 3.53, k); return [a[0] + b[0], a[1] + b[1]]; };
    let [a, b] = [980, 981]; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (both(a)[1] * both(c)[1] <= 0) b = c; else a = c; } const index = both(a)[0] / (2 * n[at] * (2 * Math.PI / a) * d);
    const t = modes(s, { from: 978, to: 983, count: 1, gain: 'well' }).modes[0].threshold; expect(Math.abs(a - t.wavelength)).toBeLessThan(0.001); expect(Math.abs(index / Math.abs(t.index) - 1)).toBeLessThan(0.01);
  });
  test('a mode is found although a mirror layer is optically thicker than any layer of the cavity', () => {
    const c = (id, n) => constant(id, id, n), pair = () => [layer(80, 'l'), layer(70, 'h')], s = { ...exampleDoc('rods').structure, kind: 'grating', theta: 0, wavelength: 980, superstrate: 'air', substrate: 'h', materials: [air, c('h', 3.5), c('l', 3.0), c('b', 3.2), c('w', 3.9)], layers: [...Array.from({ length: 15 }, () => pair().reverse()).flat(), ...Array.from({ length: 10 }, () => [layer(9.5, 'b'), layer(5, 'w')]).flat(), ...Array.from({ length: 25 }, pair).flat()] };
    const m = modes(s, { from: 940, to: 1020, count: 1 }).modes[0]; expect(m).toBeDefined(); expect(m.q).toBeGreaterThan(500);
  });
  test('a smaller aperture needs more gain and has a shorter wavelength', () => { const [a, b] = [7000, 6000].map(d => modes(vcsel(d, 3), { from: 979, to: 982, count: 1, gain: 'well' }).modes[0]); expect(b.wavelength).toBeLessThan(a.wavelength); expect(b.threshold.gain).toBeGreaterThan(a.threshold.gain); }, 60000);
  test('the picture is brightest on the axis, in the cavity', () => { const s = vcsel(6000, 2), f = modes(s, { from: 980.4, to: 980.8, count: 1, field: [12, 240] }).field, i = f.values.indexOf(1), depth = f.height * (Math.floor(i / f.nr) + 0.5) / f.nz; expect(i % f.nr).toBe(0); expect(depth).toBeGreaterThan(3500); expect(depth).toBeLessThan(4100); expect(f.values.every(v => v >= 0 && v <= 1)).toBe(true); }, 60000);
  test('says why other shapes are refused', () => { expect(() => modes(exampleDoc('cube').structure, { from: 590, to: 610 })).toThrow('upright round cylinders'); });
});
describe('sunlight', () => {
  test('silicon can give at most 44 mA/cm² below 1107 nm', () => { expect(Math.abs(current([[300, 1], [1107, 1]], 'global') - 43.8)).toBeLessThan(0.6); expect(photons(SUN.to + 50, 'global')).toBe(0); });
  test('a narrow line is found again', () => { const r = resonance(Array.from({ length: 15 }, (_, i) => [10 + i * 0.1, 0.3 + 0.02 * i + (0.02 + 0.03 * (10 + i * 0.1 - 10.73)) / ((10 + i * 0.1 - 10.73) ** 2 + 0.15 ** 2)])); expect(r.position).toBeCloseTo(10.73, 3); expect(r.half).toBeCloseTo(0.15, 3); });
});
