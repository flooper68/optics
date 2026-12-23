import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cavity, initSync, solve } from '../../wasm/optics_core.js';
import { outline, pick, problems, toScene } from './model';
import { blocker, getMethod, settingsFor } from './methods';
import { sections } from './edit';
import { defaultSweep, outside, parameters, sweepProblem } from './sweep';
import { EXAMPLES, exampleDoc, exampleOpening, matchExample } from './published';
import { TEMPLATES } from './templates';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const get = id => TEMPLATES.find(t => t.id === id), run = (id, change = {}, method) => { const e = get(id), m = getMethod(method ?? e.reference), s = { ...e.structure, ...change }, r = solve(JSON.stringify({ scene: toScene(s), method: m.id, settings: settingsFor(m, s.kind, e.settings?.[m.id] ?? {}) })), j = JSON.parse(r.json); r.free(); if (j.error) throw new Error(`${id}, ${m.id}: ${j.error}`); return j.ok; };

test('there are 20 templates with names of their own', () => { expect(TEMPLATES.length).toBe(20); const all = [...TEMPLATES, ...EXAMPLES]; expect(new Set(all.map(e => e.id)).size).toBe(all.length); expect(new Set(all.map(e => e.title)).size).toBe(all.length); });
describe('every template', () => {
  for (const e of TEMPLATES) test(e.title, () => {
    const s = e.structure; expect(problems(s)).toEqual([]); expect(e.runs).toContain(e.reference); for (const id of e.runs) expect(blocker(getMethod(id, s.kind), s), id).toBeNull();
    expect(exampleDoc(e.id).structure).toEqual(s); expect(exampleOpening(e.id)).toEqual(e.opening); expect(matchExample(s)).toBeNull(); const used = new Set([s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])]); expect(s.materials.filter(m => m.id !== 'air' && !used.has(m.id)).map(m => m.id)).toEqual([]);
    for (const l of s.layers) for (const q of l.shapes) { for (const [, z] of outline(q, l.thickness)) { expect(z).toBeGreaterThanOrEqual(-1e-6); expect(z).toBeLessThanOrEqual(l.thickness + 1e-6); } expect(sections(s, q, l.thickness)).toBeArray(); }
    for (const p of parameters(s)) expect(sweepProblem(defaultSweep(s, p.id), p)).toBeNull(); const w = e.opening?.sweep; if (w) { const p = parameters(s).find(v => v.id === w.param); expect(sweepProblem(w, p)).toBeNull(); expect(outside(w, p.get)).toBe(false); }
    if (e.id !== 't-pillar') expect(Number.isFinite(pick(run(e.id), s.kind === 'body' || s.kind === 'finite' ? 'sca' : 'R'))).toBe(true);
  }, 30000);
});
describe('templates do what their names say', () => {
  const at = (id, q, change, method) => pick(run(id, change, method), q);
  test('mirrors, filters and coatings', () => {
    expect(at('t-bragg', 'R')).toBeGreaterThan(0.999); expect(at('t-filter', 'T')).toBeGreaterThan(0.95); expect(at('t-filter', 'T', { wavelength: 580 })).toBeLessThan(0.01); expect(at('t-coating', 'R')).toBeLessThan(0.001);
    expect(at('t-guided', 'R')).toBeGreaterThan(0.9); expect(at('t-guided', 'R', { wavelength: 610 })).toBeLessThan(0.05); expect(at('t-moth', 'R')).toBeLessThan(0.005); expect(at('t-woodpile', 'R')).toBeGreaterThan(0.99);
  }, 30000);
  test('gratings send light where they should', () => { expect(at('t-blazed', 't:1,0')).toBeGreaterThan(0.7); expect(at('t-slanted', 't:-1,0')).toBeGreaterThan(8 * at('t-slanted', 't:1,0')); expect(at('t-polarizer', 'T')).toBeGreaterThan(0.8); expect(at('t-polarizer', 'T', { polarization: 'TE' })).toBeLessThan(0.001); });
  test('the absorber hardly reflects at its own wavelength', () => { expect(at('t-absorber', 'R')).toBeLessThan(0.12); expect(at('t-absorber', 'R', { wavelength: 1300 })).toBeGreaterThan(0.85); }, 30000);
  test('two methods agree on the row of spheres', () => expect(Math.abs(at('t-antenna', 'sca') / at('t-antenna', 'sca', {}, 'boundary') - 1)).toBeLessThan(0.02), 30000);
  test('the pillar holds light, also when the search covers only its own line', () => { const s = get('t-pillar').structure, r = JSON.parse(cavity(JSON.stringify({ scene: toScene(s), degree: 5, from: 944, to: 945.2, count: 1 }))).ok.modes; expect(r.length).toBe(1); expect(r[0].q).toBeGreaterThan(1000); }, 60000);
});
