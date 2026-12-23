import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { initSync, solve, volume } from '../../wasm/optics_core.js';
import { DEFAULT_RCWA, solveRCWA } from '../rcwa';
import { derivedVolume1D } from '../rcwa-derived-volume';
import { sampleBeam } from '../rcwa-beam';
import { DEFAULT_INCOHERENT, solveIncoherent } from '../rcwa-incoherent';
import { derivedStackVolume } from '../rcwa-stack-volume';
import { constant, layer, shape, toScene } from './model';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const ask = q => { const o = volume(JSON.stringify(q)), v = JSON.parse(o.json), data = o.field; o.free(); if (v.error) throw new Error(v.error); return { ...v.ok, data, count: v.ok.size[0] * v.ok.size[1] * v.ok.size[2] }; };
const NAMES = ['electric', 'magnetic', 'flux', 'fluxZ', 'energy', 'absorption', 'Ex', 'Ey', 'Ez', 'Hx', 'Hy', 'Hz'];
const grating = (s, more = {}) => ({ name: '', kind: 'grating', period: s.period, periodY: s.period, latticeAngle: 90, superstrate: 'a', substrate: 'b', wavelength: s.wavelength, theta: s.angle, phi: 0, psi: 0, polarization: s.polarization, materials: [constant('a', 'a', s.incidentIndex), constant('b', 'b', s.substrateIndex), constant('r', 'r', s.ridgeIndex), constant('g', 'g', s.grooveIndex), constant('m', 'm', s.spacerIndex ?? 1)], layers: [layer(s.thickness, 'g', [shape('r', s.period * s.fill)])], ...more });
const N = 16, stretch = N / (N - 1);
/** The old volumes put samples on the edges of the window, the new ones in the middle of cells. The window is widened to hit the same points. */
const window = b => { const w = (b.xMax - b.xMin) * stretch, h = (b.zMax - b.zMin) * stretch, mid = (b.zMax + b.zMin) / 2; return { width: w, depth: w, from: mid - h / 2, to: mid + h / 2 }; };
function compare(old, now, skip = () => false, tolerance = 1e-5) {
  NAMES.forEach((name, q) => { const peak = Math.max(1, old.peaks[name]); let worst = 0; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const depth = now.from + (z + .5) / N * (now.to - now.from); if (skip(name, depth)) continue; const a = old.values[name][x + N * (N - 1 - z)], b = now.data[q * now.count + z * N + x]; if (Number.isNaN(a) && Number.isNaN(b)) continue; worst = Math.max(worst, Math.abs(a - b) / peak); } expect(worst, name).toBeLessThan(tolerance); });
}
describe('all field quantities agree with the first field reconstruction', () => {
  for (const polarization of ['TE', 'TM']) for (const kind of ['plane', 'beam']) test(`${polarization}, ${kind}`, () => {
    const s = { ...DEFAULT_RCWA, polarization, angle: 12, incidentIndex: 1.2, harmonics: 7 }, illumination = { kind, radius: 2, samples: 41 }, bounds = { xMin: -2100, xMax: 2100, zMin: -600, zMax: s.thickness + 600 };
    const now = ask({ scene: toScene(grating(s)), settings: { harmonics: 7 }, size: [N, 1, N], ...window(bounds), beam: kind === 'beam' ? { radius: 2, samples: 41 } : undefined });
    // Inside the grating the new core divides Ex by the local permittivity instead of a truncated series.
    const mixed = ['electric', 'Ex', 'flux', 'fluxZ', 'energy']; compare(derivedVolume1D(solveRCWA(s), illumination, N, bounds), now, (name, z) => polarization === 'TM' && mixed.includes(name) && z > 0 && z < s.thickness);
    if (kind === 'beam') expect(now.solutions).toBe(41);
  });
  for (const placement of ['cap', 'substrate']) for (const polarization of ['TE', 'TM']) test(`thickness average, ${placement}, ${polarization}`, () => {
    const s = { ...DEFAULT_INCOHERENT, placement, polarization, thicknessSpread: 60, averageSamples: 61, spacerThickness: 5000, period: 1351, harmonics: 4, ridgeMaterial: 'air', gapMaterial: 'air', spacerMaterial: 'air' }, r = solveIncoherent(s), old = derivedStackVolume(r, 'averaged', N);
    const lines = grating(s).layers[0], air = layer(s.spacerThickness, 'g'), layers = placement === 'cap' ? [air, { ...lines, shapes: [] }] : [{ ...lines, shapes: [] }, air], shift = placement === 'cap' ? s.spacerThickness : 0, w = window(old.bounds);
    const now = ask({ scene: toScene(grating({ ...s, grooveIndex: 1 }, { layers })), settings: { harmonics: 4 }, size: [N, 1, N], ...w, from: w.from + shift, to: w.to + shift, average: { layer: placement === 'cap' ? 0 : 1, spread: 60 } }); compare(old, now, () => false, 1e-4);
  });
});
describe('powers that the field must carry', () => {
  // Iref is the intensity along the beam, so a power per area of the surface carries cos θ.
  const s = { ...DEFAULT_RCWA, angle: 20 }, tilt = Math.cos(20 * Math.PI / 180), metal = (m, n, k) => ({ ...constant(m, m, n), model: { kind: 'constant', n, k } });
  const plane = (v, z) => { const nxy = v.size[0] * v.size[1]; let sum = 0; for (let i = 0; i < nxy; i++) sum += v.data[3 * v.count + z * nxy + i]; return sum / nxy; };
  const power = (scene, method, harmonics) => { const o = solve(JSON.stringify({ scene, method, settings: { harmonics } })), v = JSON.parse(o.json); o.free(); return v.ok; };
  test('the flow below a line grating is the transmitted power, and absorption takes the rest', () => {
    for (const polarization of ['TE', 'TM']) { const g = grating({ ...s, polarization, grooveIndex: 1, thickness: 200 }); g.materials[2] = metal('r', 1.5, .4); g.layers[0].shapes = []; g.layers[0].material = 'r';
      const scene = toScene(g), r = power(scene, 'li', 5), v = ask({ scene, settings: { harmonics: 5 }, size: [24, 1, 400], width: s.period, depth: s.period, from: 0, to: 200 }), below = ask({ scene, settings: { harmonics: 5 }, size: [24, 1, 2], width: s.period, depth: s.period, from: 210, to: 220 });
      expect(plane(below, 0)).toBeCloseTo(r.transmitted * tilt, 5); let sum = 0; for (let i = 0; i < v.count; i++) sum += v.data[5 * v.count + i]; expect(sum / v.count * .2).toBeCloseTo((1 - r.reflected - r.transmitted) * tilt, 4); }
  });
  for (const circular of [false, true]) test(`pillars, ${circular ? 'circular' : 'linear'} light`, () => {
    const g = { ...grating({ ...s, grooveIndex: 1 }), kind: 'crossed', periodY: s.period * .8, phi: 30, psi: 25, layers: [layer(s.thickness, 'g', [shape('r', s.period * .5, { depth: s.period * .4, topDepth: s.period * .4 })])] }, scene = { ...toScene(g), circular }, r = power(scene, 'li', 3);
    const v = ask({ scene, settings: { harmonics: 3 }, size: [24, 24, 2], width: s.period, depth: s.period * .8, from: s.thickness + 20, to: s.thickness + 40 }); expect(plane(v, 0)).toBeCloseTo(r.transmitted * tilt, 4); expect(v.arrows.filter(a => !a.up).reduce((t, a) => t + a.power, 0)).toBeCloseTo(r.transmitted, 6);
  });
});
test('a beam in one cross-section agrees with the first beam code', () => {
  const s = { ...DEFAULT_RCWA, angle: 15, harmonics: 6 }, nx = 40, nz = 20, periods = 2, scene = toScene(grating(s)), above = 500, w = s.period, h = s.thickness + 2 * above;
  const part = k => { const o = solve(JSON.stringify({ scene, method: 'li', settings: { harmonics: 6 }, field: { nx, nz, above, below: above, y: 0, component: 0 }, beam: { radius: 2, samples: 41, part: k, parts: 2 }, periods })), v = JSON.parse(o.json), data = o.field; o.free(); return { ...v.ok, data }; }, a = part(0), b = part(1), f = a.field, cells = nx * 5;
  expect(f.nx).toBe(cells); expect(f.x1 - f.x0).toBeCloseTo(5 * w, 6);
  const dx = 5 * w / cells, dz = h / nz, old = sampleBeam(s, { kind: 'beam', radius: 2, samples: 41 }, cells, nz, { xMin: -2.5 * w + dx / 2, xMax: 2.5 * w - dx / 2, zMin: -above + dz / 2, zMax: s.thickness + above - dz / 2 });
  let worst = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < cells; i++) for (const [q, c] of [[old.real, 0], [old.imaginary, 1]]) { const k = 2 * (j * cells + i) + c; worst = Math.max(worst, Math.min(Math.abs(q[j * cells + i] - a.data[k] - b.data[k]), Math.abs(q[(nz - 1 - j) * cells + i] - a.data[k] - b.data[k]))); }
  expect(worst).toBeLessThan(1e-4);
});
test('a horizontal cut through pillars agrees with the vertical cuts it crosses', () => {
  const s = { ...DEFAULT_RCWA }, g = { ...grating({ ...s, grooveIndex: 1 }), kind: 'crossed', periodY: 400, phi: 30, psi: 25, layers: [layer(200, 'g', [shape('r', s.period * .5, { depth: 200, topDepth: 200 })])] }, scene = toScene(g);
  const cut = field => { const o = solve(JSON.stringify({ scene, method: 'li', settings: { harmonics: 3 }, field: { nx: 12, above: 100, below: 100, component: 0, ...field } })), v = JSON.parse(o.json), data = o.field; o.free(); return { ...v.ok.field, data }; };
  const top = cut({ nz: 10, plan: 150 }), side = cut({ nz: 40, y: -60 }); expect([top.z0, top.z1].map(Math.round)).toEqual([-200, 200]); // y = −60 is row 3 of ten; z = 150 lies between rows 24 and 25.
  for (let i = 0; i < 24; i++) expect(Math.abs(top.data[3 * 24 + i] - (side.data[24 * 24 + i] + side.data[25 * 24 + i]) / 2)).toBeLessThan(.02);
});
