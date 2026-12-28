import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { BoxRun, initSync, methods, size } from '../../wasm/optics_core.js';
import run from '../../data/capacitor.json';
import { METHODS } from '../workbench/methods';
import { readFile } from '../workbench/storage';
import { around, levelAt, strength, unpack, wayAt } from '../field3d/recording';
import { LOOP, STRAIGHT, capacitance, faults, moments, problem, simple, switched } from './circuit';
import { Live, type Report } from './engine';
import { DETAILS, FORMS, SPACES, WAYS, blankSpace, issues, keyOf, parseSpace, toProblem, type Detail, type Form, type SpaceDoc } from './model';
import { fromFormula, fromRest, fromWaves, magnetic, swing } from './read';

const root = new URL('../../../', import.meta.url).pathname; initSync({ module: readFileSync(`${root}src/wasm/optics_core_bg.wasm`) });
/** The same steps as in the worker of the page. */
function solve(d: SpaceDoc, method: string, list: number[]) { const still = method === 'still', live = new Live(d, still), box = new BoxRun(JSON.stringify(toProblem(d, method, list, 8))); let share = 0, pieces = 0; while (share < 1) { share = box.advance(700); live.add(JSON.parse(box.report()) as Report, box.fields() as Float32Array); pieces++; } box.free(); return { live, pieces }; }

test('the page of the capacitor still offers the problem of its published run', () => { const list = [...Array.from({ length: 200 }, (_, i) => (i + 1) * 2e-12), ...Array.from({ length: 224 }, (_, i) => 400e-12 + (i + 1) * 25e-12)]; expect(JSON.stringify(problem(LOOP, false, DETAILS.finest, { moments: list }))).toBe(readFileSync(`${root}public/simulations/capacitor-problem.json`, 'utf8')); });
test('one table of methods: the app offers what the solver can do, and nothing else', () => {
  const lines = JSON.parse(methods()) as { name: string; equation: string; kinds: string[] }[], light = new Map<string, string[]>(); for (const l of lines) if (l.equation === 'light') light.set(l.name, [...light.get(l.name) ?? [], ...l.kinds]);
  expect([...light.keys()].sort()).toEqual(METHODS.map(m => m.id).sort()); for (const m of METHODS) expect([m.id, ...light.get(m.id)!.toSorted()]).toEqual([m.id, ...m.kinds.toSorted()]);
  for (const w of WAYS) expect(lines.some(l => l.name === w.id && l.kinds.includes('space'))).toBe(!w.formula);
});
describe('files', () => {
  test('a structure in time survives saving and opening', () => { for (const f of Object.keys(FORMS) as Form[]) { const d = { ...blankSpace(f), name: 'Mine', detail: 'fine' as const }; expect(parseSpace(JSON.stringify(d))).toEqual(d); expect(readFile(JSON.stringify(d))).toEqual({ space: d }); } });
  test('damaged files are refused in words', () => { const d = blankSpace('loop'), with_ = (o: object) => () => parseSpace(JSON.stringify({ ...d, ...o })); expect(with_({ form: 'toString' })).toThrow('not a structure in time'); expect(with_({ values: { ...d.values, gap: 'x' } })).toThrow('missing sizes'); expect(with_({ values: { ...d.values, gap: 99 } })).toThrow('Distance'); expect(with_({ detail: 'constructor' })().detail).toBe('draft'); expect(() => parseSpace('{')).toThrow('not a JSON file'); });
  test('the examples of the pages can be solved', () => { for (const make of Object.values(SPACES)) for (const e of make().examples) { expect(issues(e.doc)).toEqual([]); expect(parseSpace(JSON.stringify(e.doc))).toEqual(e.doc); } });
});
describe('values', () => {
  test('impossible circuits are named', () => { expect(faults(LOOP, false)).toEqual([]); expect(faults(STRAIGHT, true)).toEqual([]); expect(faults({ ...LOOP, width: 9 }, false)[0]).toContain('touches'); expect(faults({ ...LOOP, height: 11, gap: 5 }, false)[0]).toContain('too short'); expect(faults({ ...STRAIGHT, can: 12 }, true)[0]).toContain('can'); });
  // Every field at its lowest and highest value, as far as the structure is possible, must give a grid that the solver accepts, and numbers after the first steps.
  test('the solver accepts the whole range of every field', () => {
    const tried: Record<string, number> = {};
    for (const f of Object.keys(FORMS) as Form[]) { const { kind, pieces, start } = FORMS[f], circuit = kind.id === 'circuit', coil = kind.id === 'coil', ways = circuit ? (f === 'loop' ? ['waves', 'still'] : ['waves']) : coil ? ['tone', 'slot'] : ['spread', 'volume'];
      for (const q of pieces.flatMap(p => p.fields)) for (const v of [q.min, q.max]) {
        const d = { ...blankSpace(f), values: { ...start, [q.key]: v } }; if (issues(d).length) continue; tried[f] = (tried[f] ?? 0) + 1;
        for (const m of ways) { const r = JSON.parse(size(JSON.stringify(toProblem(d, m)))); expect([f, m, q.key, v, r.error]).toEqual([f, m, q.key, v, undefined]); expect(r.ok.cells).toBeGreaterThan(m === 'volume' || m === 'slot' ? 50 : 1e4); }
        const first = circuit ? 1e-12 : coil ? 1 : 1 / d.values.speed / 32, r = new BoxRun(JSON.stringify(toProblem(circuit ? { ...d, values: { ...d.values, time: Math.min(d.values.time, .5) } } : d, kind.main, [first]))); r.advance(3);
        const { probes } = JSON.parse(r.report()) as Report; expect([f, q.key, v, probes.every(p => p.values.length > 0 && p.values.every(Number.isFinite))]).toEqual([f, q.key, v, true]); if (!circuit && !coil) expect(probes[7].values.at(-1)).toBeGreaterThan(0); r.free();
      } }
    for (const f of Object.keys(FORMS)) expect([f, tried[f] > 10]).toEqual([f, true]);
  }, 400000);
  test('finer grids have more cells', () => { const cells = (Object.keys(DETAILS) as Detail[]).map(detail => JSON.parse(size(JSON.stringify(toProblem({ ...blankSpace('loop'), detail }, 'waves')))).ok); for (let i = 1; i < cells.length; i++) expect(cells[i].cells).toBeGreaterThan(cells[i - 1].cells); /* The published data keeps six digits. */ expect(+cells[3].cells.toPrecision(6)).toBe(run.cells.fine); expect(cells[3].steps).toBe(run.fine.steps); });
});
describe('the simple circuit', () => {
  test('two discs: exact capacitance', () => { expect(capacitance(10, 1) * 1e12).toBeCloseTo(3.27006, 4); expect(capacitance(1, 1000) / (4 * 8.8541878128e-15)).toBeCloseTo(1, 2); });
  test('the formula gives the published numbers, and also circuits that do not swing', () => { const s = simple(LOOP); expect(s.henry / run.simple.henry).toBeCloseTo(1, 4); expect(s.period! / run.simple.period).toBeCloseTo(1, 4); expect(s.peak! / run.simple.peak).toBeCloseTo(1, 4); const calm = simple({ ...LOOP, ohm: 400 }); expect(calm.peak).toBeUndefined(); /* At 260 Ω it still swings, but by less than anyone can see. */ expect(fromFormula({ ...LOOP, ohm: 260 }).peak).toBeUndefined(); expect(fromFormula(LOOP).peak).toBeCloseTo(run.simple.peak, 3); expect(calm.volt(0)).toBe(0); expect(calm.volt(1e-6)).toBeCloseTo(1, 6); });
});
test('a draft in the browser is close to the finest run, and its picture grows with it', () => {
  /* Long enough for the first peak. */ const short = { ...LOOP, time: 2.2 }, d = { ...blankSpace('loop'), values: short }, { live, pieces } = solve(d, 'waves', moments(short, false, 12, 12).list.map(t => t * 1e-12)), { rec, report } = live, w = fromWaves(rec, short); expect(pieces).toBeGreaterThan(3);
  expect(Math.abs(w.peak! / run.swing.peak - 1)).toBeLessThan(.02); expect(w.period).toBeUndefined(); expect(Math.abs(w.farad! / fromFormula(LOOP).farad! - 1)).toBeLessThan(.05);
  const e = report!.energy.at(-1)![1]; expect(Math.abs((e.given - e.stored - e.heat - e.left) / e.given)).toBeLessThan(1e-3);
  expect(rec.times.length).toBe(25); expect(rec.frames[0].length).toBe(25); expect(rec.times.every((t, i) => !i || t > rec.times[i - 1])).toBe(true); expect(around(rec.times, 0)).toEqual([0, 0, 0]);
  // The upper plate is positive, so the field points down, and it is about 1 V over 1 mm.
  expect(wayAt(rec, 0, 2200, [5, 0, 0])[2]).toBeLessThan(-.97); expect(strength(rec.quantities[0], levelAt(rec, 0, 2200, [0, 0, 0]))).toBeGreaterThan(850);
}, 400000);
test('a switch that closes slowly lowers the first peak', () => {
  // Expected values: the same circuit solved step by step in a separate program.
  for (const [rise, at, peak] of [[20, 30, 1.543], [300, 400, 1.523], [1000, 1300, 1.358], [1500, 1800, 1.212]]) expect(Math.abs(fromFormula({ ...LOOP, rise, at }).peak! - peak)).toBeLessThan(.002);
});
test('small loops swing fast, and their swing is still read', () => { const small = { ...LOOP, radius: 4, gap: 5, width: 8, height: 15, wire: 1, ohm: 10 }, s = switched(small), times = Array.from({ length: 300 }, (_, i) => i * 5), w = swing(times, times.map(t => s.volt(t * 1e-12)), small); expect(Math.abs(w.peak! / s.peak! - 1)).toBeLessThan(.002); expect(Math.abs(w.period! / (s.period! * 1e9) - 1)).toBeLessThan(.02); });
test('the highest voltage counts, also when it is not the first top', () => { const c = { ...LOOP, radius: 4, gap: 1, width: 25, height: 21, ohm: 5, rise: 1000, at: 1300 }, s = switched(c), times = Array.from({ length: 900 }, (_, i) => i * 10); expect(Math.abs(swing(times, times.map(t => s.volt(t * 1e-12)), c).peak! / s.peak! - 1)).toBeLessThan(.002); });
test('the swing is read from the published curves as in the published numbers', async () => { const rec = unpack(new Uint8Array(gunzipSync(readFileSync(`${root}public/simulations/capacitor.bin.gz`)))), w = fromWaves(rec, LOOP); expect(Math.abs(w.peak! / run.swing.peak - 1)).toBeLessThan(.002); expect(Math.abs(w.period! / (run.swing.period * 1e9) - 1)).toBeLessThan(.005); });
test('the state at rest has the same charge', () => { const { live } = solve({ ...blankSpace('loop') }, 'still', [0]); expect(Math.abs(fromRest(live.report!.probes).farad! / fromFormula(LOOP).farad! - 1)).toBeLessThan(.05); expect(live.rec.frames[0].length).toBe(1); expect(wayAt(live.rec, 0, 0, [5, 0, 0])[2]).toBeLessThan(-.97); }, 400000);
test('on straight wires, the magnetic field follows Maxwell’s formula', () => { const d = blankSpace('straight'), { live } = solve(d, 'waves', moments(STRAIGHT, true, 60, 24).list.map(t => t * 1e-12)); for (const t of [1600, 1900, 2200]) { const m = magnetic(live.rec, STRAIGHT, t)!; expect(Math.abs(m.seen / m.formula - 1)).toBeLessThan(.05); } }, 400000);
test('two documents share a result only when their values and grid are equal', () => { const d = blankSpace('loop'); expect(keyOf({ ...d, name: 'x' })).toBe(keyOf(d)); expect(keyOf({ ...d, detail: 'fine' })).not.toBe(keyOf(d)); expect(keyOf({ ...d, values: { ...d.values, gap: 2 } })).not.toBe(keyOf(d)); });
