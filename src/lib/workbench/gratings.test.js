import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import lines from '../rcwa-reference.json';
import lattices from '../rcwa-2d-reference.json';
import { constant, layer, shape, toScene } from './model';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const run = (structure, method, harmonics) => { const o = solve(JSON.stringify({ scene: toScene(structure), method, settings: { harmonics } })), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; };
const materials = (above, below, solid, gap) => [constant('above', 'a', above), constant('below', 'b', below), constant('solid', 's', solid), constant('gap', 'g', gap)];
const base = { name: '', latticeAngle: 90, superstrate: 'above', substrate: 'below', phi: 0, psi: 0, polarization: 'TE' };

describe('line gratings against NanoEM, order by order', () => lines.forEach(({ settings: f, orders }, i) => test(`case ${i + 1}, ${f.polarization}`, () => {
  const s = { ...base, kind: 'grating', period: f.period, periodY: f.period, wavelength: f.wavelength, theta: f.angle, polarization: f.polarization, materials: materials(f.incidentIndex, f.substrateIndex, f.ridgeIndex, f.grooveIndex), layers: f.thickness ? [layer(f.thickness, 'gap', [shape('solid', f.period * f.fill)])] : [] };
  const r = run(s, 'li', f.harmonics);
  for (const o of orders) { const q = r.orders.find(v => v.m === o.order); expect(Math.abs((q?.r ?? 0) - o.reflection), `r ${o.order}`).toBeLessThan(1e-6); expect(Math.abs((q?.t ?? 0) - o.transmission), `t ${o.order}`).toBeLessThan(1e-6); }
})));
// The third case uses circular light, which this core does not offer.
describe('pillar lattices against a matrix exponential in SciPy, order by order', () => lattices.filter(f => f.settings.polarization !== 'circular').forEach(({ settings: f, orders }, i) => test(`case ${i + 1}, ${f.polarization}`, () => {
  const s = { ...base, kind: 'crossed', period: f.periodX, periodY: f.periodY, wavelength: f.wavelength, theta: f.theta, phi: f.phi, psi: f.polarization === 's' ? 90 : 0, materials: materials(f.incidentIndex, f.substrateIndex, f.pillarIndex, f.gapIndex), layers: [layer(f.thickness, 'gap', [shape('solid', f.periodX * f.fillX, { depth: f.periodY * f.fillY, topDepth: f.periodY * f.fillY })])] };
  const r = run(s, 'laurent', f.harmonics); for (const o of orders) { const q = r.orders.find(v => v.m === o.m && v.n === o.n); expect(Math.abs((q?.r ?? 0) - o.reflection), `r ${o.m} ${o.n}`).toBeLessThan(1e-6); expect(Math.abs((q?.t ?? 0) - o.transmission), `t ${o.m} ${o.n}`).toBeLessThan(1e-6); }
})));
