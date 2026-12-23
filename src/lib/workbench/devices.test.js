import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cavity, initSync, solve } from '../../wasm/optics_core.js';
import { SUN, current, photons, resonance } from './devices';
import { getMethod, settingsFor } from './methods';
import { air, constant, layer, toScene } from './model';
import { EXAMPLES, exampleDoc, exampleOpening, vcsel } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const modes = (structure, request) => { const r = JSON.parse(cavity(JSON.stringify({ scene: toScene(structure), ...request }))); if (r.error) throw new Error(r.error); return r.ok; };
const tools = (e, custom) => ({ solve: async s => { const m = getMethod(e.reference), r = solve(JSON.stringify({ scene: toScene(s), method: m.id, settings: settingsFor(m, s.kind, custom) })), j = JSON.parse(r.json); r.free(); if (j.error) throw new Error(j.error); return j.ok; }, modes: async r => modes(e.structure, r) });
/** Largest difference that is accepted, in the unit of the printed value. */
const ALLOWED = { vcsel: { wavelength: 0.02, damping: 0.02, index: 0.0005 }, 'mirror-tm': { contact: 1, gap: 1 }, 'mirror-te': { contact: 1, gap: 1 }, slab: { position: 2e-4, half: 0.03 }, wires: { wide: 0.2, tall: 0.2 } };

describe('published devices', () => {
  for (const e of EXAMPLES.filter(v => v.published?.derive)) test(e.title, async () => {
    const got = await e.published.derive(tools(e, e.structure.kind === 'crossed' ? { harmonics: e.id === 'wires' ? 3 : 5 } : {}), e.structure);
    for (const v of e.published.values) { expect(ALLOWED[e.id][v.quantity], v.label).toBeNumber(); expect(Math.abs(got[v.quantity] - v.value), `${v.label}: ${got[v.quantity]}`).toBeLessThan(ALLOWED[e.id][v.quantity]); }
  }, 60000);
  test('each opens with its own panel', () => { expect(exampleOpening('vcsel').tab).toBe('modes'); expect(exampleOpening('wires').tab).toBe('sunlight'); expect(exampleOpening('rods')).toBeUndefined(); });
});
describe('modes', () => {
  test('a flat cavity has its mode where the ordinary method finds the dip of the mirror', () => {
    const s = { ...exampleDoc('rods').structure, kind: 'grating', theta: 0, period: 200, wavelength: 600, materials: [air, constant('h', 'High', 2.3), constant('l', 'Low', 1.45)], layers: [...Array.from({ length: 5 }, () => [layer(600 / 4 / 2.3, 'h'), layer(600 / 4 / 1.45, 'l')]).flat(), layer(300, 'air'), ...Array.from({ length: 5 }, () => [layer(600 / 4 / 1.45, 'l'), layer(600 / 4 / 2.3, 'h')]).flat()], substrate: 'air' };
    s.layers = s.layers.map(l => ({ ...l, shapes: [] })); const m = modes(s, { from: 580, to: 620, count: 1, gain: 'h' }).modes[0]; let best = [0, 0];
    for (let w = m.wavelength - 3; w < m.wavelength + 3; w += 0.05) { const r = solve(JSON.stringify({ scene: toScene({ ...s, wavelength: w }), method: 'li', settings: settingsFor(getMethod('li'), 'grating', { harmonics: 0 }) })), t = JSON.parse(r.json).ok.transmitted; r.free(); if (t > best[0]) best = [t, w]; }
    expect(best[0]).toBeGreaterThan(0.99); expect(Math.abs(best[1] - m.wavelength)).toBeLessThan(0.1); expect(m.threshold.gain).toBeGreaterThan(0);
  });
  test('a smaller aperture needs more gain and has a shorter wavelength', () => { const [a, b] = [7000, 6000].map(d => modes(vcsel(d, 3), { from: 979, to: 982, count: 1, gain: 'well' }).modes[0]); expect(b.wavelength).toBeLessThan(a.wavelength); expect(b.threshold.gain).toBeGreaterThan(a.threshold.gain); }, 60000);
  test('the picture is brightest on the axis, in the cavity', () => { const s = vcsel(6000, 2), f = modes(s, { from: 980.4, to: 980.8, count: 1, field: [12, 240] }).field, i = f.values.indexOf(1), depth = f.height * (Math.floor(i / f.nr) + 0.5) / f.nz; expect(i % f.nr).toBe(0); expect(depth).toBeGreaterThan(3500); expect(depth).toBeLessThan(4100); expect(f.values.every(v => v >= 0 && v <= 1)).toBe(true); }, 60000);
  test('says why other shapes are refused', () => { expect(() => modes(exampleDoc('cube').structure, { from: 590, to: 610 })).toThrow('upright round cylinders'); });
});
describe('sunlight', () => {
  test('silicon can give at most 44 mA/cm² below 1107 nm', () => { expect(Math.abs(current([[300, 1], [1107, 1]], 'global') - 43.8)).toBeLessThan(0.6); expect(photons(SUN.to + 50, 'global')).toBe(0); });
  test('a narrow line is found again', () => { const r = resonance(Array.from({ length: 15 }, (_, i) => [10 + i * 0.1, 0.3 + 0.02 * i + (0.02 + 0.03 * (10 + i * 0.1 - 10.73)) / ((10 + i * 0.1 - 10.73) ** 2 + 0.15 ** 2)])); expect(r.position).toBeCloseTo(10.73, 3); expect(r.half).toBeCloseTo(0.15, 3); });
});
