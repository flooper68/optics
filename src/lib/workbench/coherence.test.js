import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { coherence, initSync, solve } from '../../wasm/optics_core.js';
import fixtures from '../rcwa-incoherent-reference.json';
import tables from '../rcwa-material-data.json';
import { constant, layer, shape, toScene } from './model';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const run = (structure, at, spread = 0, harmonics = 3) => { const r = JSON.parse(coherence(JSON.stringify({ scene: toScene(structure), settings: { harmonics }, layer: at, spread }))); if (r.error) throw new Error(r.error); return r.ok; };
/** Complex index of an original table at one wavelength. */
function index(name, w) { const rows = tables[name].rows, i = rows.findIndex(r => r[0] >= w), [a, b] = [rows[Math.max(0, i - 1)], rows[i]], t = b[0] === a[0] ? 0 : (w - a[0]) / (b[0] - a[0]); const re = a[1] + t * (b[1] - a[1]), im = a[2] + t * (b[2] - a[2]), m = Math.hypot(re, im); return [Math.sqrt((m + re) / 2), Math.sqrt(Math.max(0, m - re) / 2)]; }
function specimen({ wavelength, angle, polarization, coatingThickness: d = 0, placement = 'substrate', spacerThickness }) {
  const period = 1e6 / 740, ridge = () => [shape('polymer', period / 2)], thin = d ? [layer(d, 'air', [shape('coating', period / 2)]), layer(530 - d, 'air', ridge()), layer(d, 'coating', ridge())] : [layer(530, 'air', ridge())], bulk = layer(spacerThickness, 'polymer');
  return { name: '', kind: 'grating', period, periodY: 1, latticeAngle: 90, phi: 0, psi: 0, wavelength, theta: angle, polarization, superstrate: 'air', substrate: 'air', layers: placement === 'cap' ? [bulk, ...thin] : [...thin, bulk],
    materials: [constant('air', 'Air', 1), constant('polymer', 'Polymer', ...index('CCL_grid_substrate', wavelength)), constant('coating', 'Coating', ...index('CCL_grid_coating', wavelength))] };
}
test('matches the original SciApp calculation, order by order', () => {
  for (const f of fixtures) { const s = specimen(f.settings), r = run(s, f.settings.placement === 'cap' ? 0 : s.layers.length - 1);
    for (const o of r.orders) for (const [i, model] of [[0, 'coherent'], [2, 'incoherent']]) for (const q of ['r', 't']) expect(Math.abs(o[q][i] - f[model][q][o.m + 3]), `${JSON.stringify(f.settings)} ${model} ${q} ${o.m}`).toBeLessThan(3e-7); }
});
const slab = { name: '', kind: 'grating', period: 500, periodY: 1, latticeAngle: 90, phi: 0, psi: 0, wavelength: 600, theta: 0, polarization: 'TE', superstrate: 'air', substrate: 'air', layers: [layer(50000, 'glass')], materials: [constant('air', 'Air', 1), constant('glass', 'Glass', 1.5)] };
test('a plain slab without interference reflects 2R/(1 + R)', () => { const r = run(slab, 0, 200, 0); expect(r.reflected[2]).toBeCloseTo(0.08 / 1.04, 10); expect(r.reflected[1]).toBeCloseTo(0.08 / 1.04, 4); expect(r.reflected[2] + r.transmitted[2]).toBeCloseTo(1, 10); });
test('the coherent value is the one the Fourier modal method gives', () => { const s = specimen({ wavelength: 633, angle: 6, polarization: 'TM', spacerThickness: 50000 }), r = run(s, 1, 0, 5), q = solve(JSON.stringify({ scene: toScene(s), method: 'li', settings: { harmonics: 5 } })), o = JSON.parse(q.json).ok; q.free(); expect(r.reflected[0]).toBeCloseTo(o.reflected, 7); expect(r.transmitted[0]).toBeCloseTo(o.transmitted, 7); expect(r.reflected[1]).toBe(r.reflected[0]); expect(Math.abs(run(s, 1, 100, 5).reflected[1] - r.reflected[0])).toBeGreaterThan(1e-4); });
test('refuses layers it cannot treat', () => { expect(() => run(slab, 1)).toThrow('Choose a layer'); expect(() => run(slab, 0, 20000)).toThrow('three times'); expect(() => run({ ...slab, materials: [slab.materials[0], constant('glass', 'Glass', 1.5, 0.1)] }, 0)).toThrow('transparent'); expect(() => run({ ...slab, layers: [layer(300, 'air', [shape('glass', 100)])] }, 0)).toThrow('uniform'); });
