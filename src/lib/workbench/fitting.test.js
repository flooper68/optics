import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { initSync, solve as core } from '../../wasm/optics_core.js';
import { SCAN } from '../measurement/examples';
import { around, fitStructure, invent, likely, readTable, tableOf, unknowns, withValues } from './fitting';
import { blocker, getMethod, settingsFor } from './methods';
import { constant, problems, toScene } from './model';
import { blankDoc, EXAMPLES } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const known = new Map();
const by = (method, custom = {}) => async s => { const key = JSON.stringify({ scene: toScene(s), method, settings: settingsFor(getMethod(method, s.kind), s.kind, custom) }); if (known.has(key)) return known.get(key); const o = core(key), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); known.set(key, v.ok); return v.ok; };
const li = by('li'), range = (a, b, n) => Array.from({ length: n }, (_, i) => a + i * (b - a) / (n - 1));
/** A film on a substrate. */
const film = (thickness = 400, n = 1.46, base = [3.88, 0.02]) => { const s = structuredClone(blankDoc('grating').structure); return { ...s, name: 'Film', wavelength: 633, theta: 0, superstrate: 'air', substrate: 'base', materials: [constant('air', 'Air', 1), constant('film', 'Film', n), constant('base', 'Base', ...base)], layers: [{ id: 'l1', thickness, material: 'film', shapes: [] }] }; };
const free = (s, axis, ...list) => list.map(([id, from, to]) => { const unknown = unknowns(s, axis).find(u => u.id === id); if (!unknown) throw new Error(`No ${id}`); const [a, b] = around(unknown); return { unknown, from: from ?? a, to: to ?? b }; });
const off = (v, truth, error) => Math.abs(v - truth) / error;

describe('reading a table', () => {
  const s = film();
  test('names, units and percent', () => { const q = readTable('Wavelength (µm); R (%); T\n0,5; 12,5; 0,4\n0,6; 13; 0,5\n', s); expect(q.axis).toBe('wavelength'); expect(q.x).toEqual([500, 600]); expect(q.columns.map(c => [c.kind, c.values])).toEqual([['R', [0.125, 0.13]], ['T', [0.4, 0.5]]]); expect(q.notes.length).toBe(2); });
  test('without names the first column is the wavelength and the second the reflection', () => { const q = readTable('500 0.1\n510 0.2\n520 0.3', s); expect(q.x).toEqual([500, 510, 520]); expect(q.columns[0].kind).toBe('R'); });
  test('angles, energies and ellipsometry', () => { const q = readTable('angle,psi,delta\n60,20,150\n70,10,-90', s); expect(q.axis).toBe('theta'); expect(q.columns.map(c => c.kind)).toEqual(['psi', 'delta']); expect(readTable('E (eV)\tR\n2\t0.1\n1\t0.2', s).x[0]).toBeCloseTo(619.92, 2); });
  test('gaps stay gaps, and unknown columns are named', () => { const q = readTable('nm,R,colour\n500,,3\n510,0.2,4', s); expect(q.columns[0].values).toEqual([null, 0.2]); expect(q.notes[0]).toContain('colour'); });
  test('the many ways to write the same table', () => {
    const same = ['wavelength (nm),R,T\n500,0.312,0.5\n510,0.3,0.6', '# wavelength (nm), R, T\n500,0.312,0.5\n510,0.3,0.6', 'wavelength;T;R\nnm;%;%\n500;50;31,2\n510;60;30', '"500,0","0,312","0,5"\n"510,0","0,3","0,6"', '500,0 0,312 0,5\n510,0 0,3 0,6', '\uFEFFWavelength (µm)\tReflectance %\tTransmittance %\r\n0.5\t31.2\t50\r\n0.51\t30\t60\r\n', 'nm,%R,%T\n500,31.2,50\n510,30,60', 'nm, R, T\n500, 31.2%, 50%\n510, 30%, 60%', 'wavenumber (cm-1),R,T\n20000,0.312,0.5\n19607.84,0.3,0.6', 'Spectrum (nm),R,T\n500,0.312,0.5\n510,0.3,0.6', '# made by a program\n# wavelength T R\n500 0.5 0.312\n510 0.6 0.3'];
    for (const t of same) { const q = readTable(t, s), of = k => q.columns.find(c => c.kind === k).values; expect(q.x[0], t).toBeCloseTo(500, 6); expect(q.x[1], t).toBeCloseTo(510, 2); [['R', [0.312, 0.3]], ['T', [0.5, 0.6]]].forEach(([k, v]) => v.forEach((u, i) => expect(of(k)[i], t).toBeCloseTo(u, 9))); }
  });
  test('small percentages stay small, and a commented ellipsometry table keeps its names', () => { expect(readTable('nm,R\n500,0.5%\n510,0.6%', s).columns[0].values[0]).toBeCloseTo(0.005, 9); expect(readTable('nm,R,T\n500,0.5,99.1\n510,0.6,99', s).columns[0].values[0]).toBeCloseTo(0.005, 9); const q = readTable('# wavelength (nm), psi, delta\n500,20,150\n510,21,151', s); expect(q.columns.map(c => c.kind)).toEqual(['psi', 'delta']); expect(q.columns[0].values[0]).toBe(20); });
  test('AOI is an angle, and an unknown first column is refused', () => { expect(readTable('AOI,Rp\n60,0.1\n70,0.2', s).axis).toBe('theta'); expect(() => readTable('sample,R\n60,0.1\n70,0.2', s)).toThrow('sample'); });
  test('for a single object absorption is a cross section', () => { const c = structuredClone(EXAMPLES.find(e => e.id === 'cylinder').structure); expect(readTable('wavelength, absorption\n500,3\n510,4', c).columns[0]).toEqual({ kind: 'abs', values: [3, 4], percent: false }); });
  test('what cannot be used gives a sentence', () => { for (const t of ['', 'hello', '500 0.1', 'nm,colour\n1,2\n2,3', 'angle,R\n95,0.1\n20,0.2', 'nm,ext\n500,3\n600,4']) expect(() => readTable(t, s), t).toThrow(/[.]$/); });
  test('a table that is written can be read again', async () => { const q = await invent(s, 'wavelength', [500, 550, 600], ['R', 'T'], li), b = readTable(tableOf(q), s); expect(b.x).toEqual(q.x); b.columns.forEach((c, i) => c.values.forEach((v, j) => expect(v).toBeCloseTo(q.columns[i].values[j], 4))); });
});

describe('fitting a structure', () => {
  const LONG = 200000;
  test('the thickness and index of a film come back from its spectrum, within the stated errors', async () => {
    const s = film(400, 1.46), q = await invent(film(437, 1.52), 'wavelength', range(450, 900, 46), ['R'], li, 3), f = await fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', ['t:l1'], ['n:film']) }, li);
    expect(off(f.best.values[0], 437, f.best.error[0])).toBeLessThan(3); expect(off(f.best.values[1], 1.52, f.best.error[1])).toBeLessThan(3); expect(f.best.error[0]).toBeLessThan(3); expect(f.best.misfit).toBeLessThan(1.3); expect(f.best.trend).toBe(false); expect(f.rival).toBeNull();
  }, LONG);
  test('repeated made-up measurements scatter as much as the fit states', async () => {
    const s = film(400, 1.46), miss = []; for (let seed = 1; seed <= 24; seed++) { const q = await invent(film(420, 1.5), 'wavelength', range(450, 900, 24), ['R'], li, seed), f = await fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', ['t:l1', 380, 460], ['n:film', 1.4, 1.6]) }, li); miss.push((f.best.values[0] - 420) / f.best.error[0]); }
    const spread = Math.sqrt(miss.reduce((t, v) => t + v * v, 0) / miss.length); expect(spread).toBeGreaterThan(0.6); expect(spread).toBeLessThan(1.45);
  }, LONG);
  test('one colour and one angle leave more than one thickness, and the second one is reported', async () => {
    const s = film(200, 1.46), q = await invent(s, 'theta', [68, 69, 70, 71], ['psi', 'delta'], li, 2), f = await fitStructure({ structure: s, readings: q, noise: [0.1, 0.3], free: free(s, 'theta', ['t:l1', 0, 800]) }, li);
    expect(off(f.best.values[0], 200, f.best.error[0])).toBeLessThan(4); const wide = await fitStructure({ structure: s, readings: q, noise: [3, 9], free: free(s, 'theta', ['t:l1', 0, 800]) }, li); expect(wide.rival).not.toBeNull(); expect(Math.abs(wide.rival.values[0] - wide.best.values[0])).toBeGreaterThan(200);
  }, LONG);
  test('a wrong model is noticed: the misses follow a trend', async () => {
    const s = film(400, 1.46, [3.5, 0.02]), q = await invent(film(437, 1.52), 'wavelength', range(450, 900, 46), ['R'], li, 3), f = await fitStructure({ structure: s, readings: q, noise: [0.002], free: free(s, 'wavelength', ['t:l1']) }, li); expect(f.best.trend).toBe(true); expect(f.best.misfit).toBeGreaterThan(1.3);
  }, LONG);
  test('a value that stops at the end of its range is named', async () => { const s = film(400), q = await invent(film(437), 'wavelength', range(500, 800, 20), ['R'], li, 1), f = await fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', ['t:l1', 390, 420]) }, li); expect(f.best.atEdge).toEqual([0]); }, LONG);
  test('values that no reading can tell apart have no error to state', async () => { const s = film(400); s.layers.push({ ...s.layers[0], id: 'l2', thickness: 100 }); const q = await invent(s, 'wavelength', range(500, 800, 20), ['R'], li, 1), f = await fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', ['t:l1'], ['t:l2']) }, li); expect(f.best.error.every(e => e === Infinity || e > 1000)).toBe(true); }, LONG);
  test('the width and height of grating ridges come back from p and s spectra', async () => {
    const s = structuredClone(EXAMPLES.find(e => e.id === 'rods').structure), ridge = s.layers.flatMap(l => l.shapes)[0]; Object.assign(ridge, { profile: 'trapezoid', width: 0.5 * s.period, topWidth: 0.5 * s.period }); const height = unknowns(s, 'wavelength').find(u => u.id.startsWith('t:')), width = unknowns(s, 'wavelength').find(u => u.id.startsWith('w:')), truth = width.set(height.set(s, height.get * 1.07), width.get * 0.94), solve = by('li', { harmonics: 8 });
    const q = await invent(truth, 'wavelength', range(s.wavelength * 0.8, s.wavelength * 1.2, 24), ['Rp', 'Rs'], solve, 5), f = await fitStructure({ structure: s, readings: q, noise: [0.005, 0.005], free: [height, width].map(unknown => { const [from, to] = around(unknown); return { unknown, from, to }; }) }, solve);
    expect(off(f.best.values[0], height.get * 1.07, f.best.error[0])).toBeLessThan(3.5); expect(off(f.best.values[1], width.get * 0.94, f.best.error[1])).toBeLessThan(3.5); expect(f.best.misfit).toBeLessThan(1.4);
    const back = withValues(s, [{ unknown: height }, { unknown: width }], f.best.values); expect(unknowns(back, 'wavelength').find(u => u.id === width.id).get).toBeCloseTo(f.best.values[1], 2);
  }, LONG);
  test('the measured oxide film gives the same thickness and index as the page about fitting', async () => {
    // The instrument reports x = −sin 2Ψ cos Δ and y = sin 2Ψ sin Δ. That leaves Ψ or 90° − Ψ; on this film p light is the stronger one, so Ψ lies above 45°.
    const s = { ...film(115, 1.45, [3.882, 0.019]), wavelength: SCAN.wavelength }, xy = SCAN.angles.map((_, i) => [SCAN.values[2 * i], SCAN.values[2 * i + 1]]), text = ['angle,psi,delta', ...xy.map(([x, y], i) => { const up = Math.asin(Math.min(1, Math.hypot(x, y))) * 90 / Math.PI; return `${SCAN.angles[i]},${90 - up},${Math.atan2(y, -x) * 180 / Math.PI}`; })].join('\n');
    const q = readTable(text, s), f = await Promise.all([false, true].map(turn => fitStructure({ structure: s, readings: q, noise: [0.3, 1], turn, free: free(s, 'theta', ['t:l1', 60, 200], ['n:film', 1.3, 1.6]) }, li))), best = f.sort((a, b) => a.best.misfit - b.best.misfit)[0];
    expect(best.best.trend).toBe(true); expect(best.best.values[0]).toBeGreaterThan(118); expect(best.best.values[0]).toBeLessThan(126); expect(Math.abs(best.best.values[1] - 1.459)).toBeLessThan(0.03);
  }, LONG);
  test('places that cannot be built are passed over, and the result can be built', async () => {
    const s = structuredClone(EXAMPLES.find(e => e.id === 'rods').structure), ridge = s.layers.flatMap(l => l.shapes)[0]; Object.assign(s, { period: 500 }); Object.assign(ridge, { profile: 'trapezoid', width: 430, topWidth: 430, x: 0 }); const list = unknowns(s, 'wavelength'), period = list.find(u => u.id === 'period'), width = list.find(u => u.id.startsWith('w:')), solve = by('li', { harmonics: 6 }), truth = width.set(period.set(s, 460), 455);
    const q = await invent(truth, 'wavelength', range(550, 800, 30), ['Rp', 'Rs'], solve, 4), f = await fitStructure({ structure: s, readings: q, noise: [0.005, 0.005], free: [period, width].map(unknown => { const [from, to] = around(unknown); return { unknown, from, to }; }) }, solve); expect(problems(withValues(s, [{ unknown: period }, { unknown: width }], f.best.values))).toEqual([]); expect(f.best.values[0]).toBeGreaterThanOrEqual(f.best.values[1] - 0.01); expect(f.best.misfit).toBeLessThan(2);
  }, LONG);
  test('a wide range of a thick film still leads to the right thickness', async () => { const s = film(10000, 1.46), q = await invent(film(11300, 1.46), 'wavelength', range(500, 900, 101), ['R'], li, 1), f = await fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', ['t:l1']) }, li); expect(Math.abs(f.best.values[0] - 11300)).toBeLessThan(20); expect(f.best.misfit).toBeLessThan(1.3); }, LONG);
  test('for round objects the diameter is offered first, and nothing their series cannot follow', async () => { for (const id of ['cylinder', 'sphere']) { const s = structuredClone(EXAMPLES.find(e => e.id === id).structure), m = getMethod('multipole', s.kind), list = unknowns(s, 'wavelength', t => !blocker(m, t)), u = list.find(v => v.id === likely(list)); expect(u.id.startsWith('d:'), id).toBe(true); expect(list.some(v => v.id.startsWith('t:') || v.id.startsWith('w:')), id).toBe(false);
    const solve = by('multipole'), q = await invent(u.set(s, u.get * 1.05), 'wavelength', range(s.wavelength * 0.85, s.wavelength * 1.15, 16), ['ext'], solve, 2), noise = [0.01 * Math.max(...q.columns[0].values)], [from, to] = around(u), f = await fitStructure({ structure: s, readings: q, noise, free: [{ unknown: u, from, to }] }, solve); expect(off(f.best.values[0], u.get * 1.05, f.best.error[0]), id).toBeLessThan(4); } }, LONG);
  test('readings outside the measured range of a material are named', async () => { const s = structuredClone(EXAMPLES.find(e => e.id === 'germanium').structure), q = readTable('nm,R\n380,0.1\n500,0.2\n600,0.3', s); await expect(fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', [`t:${s.layers[0].id}`]) }, li)).rejects.toThrow(/At 380 nm.*measured from/); });
  test('no noise is refused instead of guessed', async () => { const s = film(), q = await invent(s, 'wavelength', [500, 600, 700], ['R'], li); await expect(fitStructure({ structure: s, readings: q, noise: [0], free: free(s, 'wavelength', ['t:l1']) }, li)).rejects.toThrow('above zero'); });
  test('it can be stopped', async () => { const c = new AbortController(), s = film(), q = await invent(s, 'wavelength', [500, 600, 700], ['R'], li); const p = fitStructure({ structure: s, readings: q, noise: [0.005], free: free(s, 'wavelength', ['t:l1']) }, li, () => c.abort(), c.signal); await expect(p).rejects.toThrow('Stopped'); });
});
