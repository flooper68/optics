import { readFileSync } from 'node:fs';
import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { BoxRun, initSync } from '../../wasm/optics_core.js';
import { strength, level, wayAt, type Point } from '../field3d/recording';
import { BALL, READ, WHEEL, blocks, depth, exact, faults, moment, moments, placed, problem, raster, said, settled, sweep, type Drive, type Fineness } from './drive';
import { Live, type Report } from './engine';
import { FINENESS } from './kinds';
import { blankSpace, issues, parseSpace, waysFor, type Form, type SpaceDoc } from './model';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url).pathname) });
const doc = (form: Form, change: Partial<Drive> = {}): SpaceDoc => { const d = blankSpace(form); return { ...d, values: { ...d.values, ...change } }; };
/** Quick and rough, but every law of physics still holds on it. */ const ROUGH = { ball: 8, along: 12, through: 2, steps: 32, loose: 2 };
/** The same steps as in the worker of the page. */
function solve(d: SpaceDoc, method: string, list?: number[], grid: Fineness = ROUGH) { const live = new Live(d, false), box = new BoxRun(JSON.stringify(problem(d.values as Drive, d.form === 'plate', grid, method, { moments: list?.map(t => t * 1e-3) }))); for (let share = 0; share < 1;) { share = box.advance(8); live.add(JSON.parse(box.report()) as Report, box.fields()); } box.free(); return live; }
const mean = (d: SpaceDoc, live: Live) => settled(d.values as Drive, d.form === 'plate', live.report!.probes, Math.round(1 / d.values.speed / live.report!.dt))!;
/** Turns a place about the axis of a block, by the right hand, as the drawing does. */
const turned = (p: Point, axis: Point, angle: number): Point => { const [c, s] = [Math.cos(angle), Math.sin(angle)], [x, y, z] = p, [u, v, w] = axis, k = (x * u + y * v + z * w) * (1 - c); return [x * c + (v * z - w * y) * s + u * k, y * c + (w * x - u * z) * s + v * k, z * c + (u * y - v * x) * s + w * k]; };

describe('a wheel above a plate', () => {
  const d = doc('plate'), live = solve(d, 'spread', moments(d.values as Drive, 16).list), { rec } = live, drive = d.values as Drive;
  test('the drawn magnets stand where the solver has them, with the same poles', () => { for (const time of [25, 43.75, 168.75]) for (const b of blocks(drive, true)) { const a = 2 * Math.PI * (b.phase + drive.speed * time * 1e-3), at = turned(b.center.map((v, i) => v - b.through[i]) as Point, b.axis, a).map((v, i) => v + b.through[i]) as Point, way = turned(b.strength, b.axis, a), seen = wayAt(rec, 1, time, at), l = Math.hypot(...seen) * Math.hypot(...way); expect(seen.reduce((s, v, i) => s + v * way[i], 0) / l).toBeGreaterThan(.9); } });
  test('the plate is pushed down and along with the near side of the wheel', () => { const m = mean(d, live); expect(m.mean.away).toBeGreaterThan(1); expect(m.mean.along).toBeGreaterThan(1); expect(m.change).toBeLessThan(.02); });
  test('all the work becomes heat, and shorter steps bring the two together', () => { const miss = [16, 32, 64].map(steps => { const m = steps === 32 ? mean(d, live).mean : mean(d, solve(d, 'spread', undefined, { ...ROUGH, steps })).mean; return Math.abs(m.work / m.heat - 1); }); expect(miss[1]).toBeLessThan(.5 * miss[0]); expect(miss[2]).toBeLessThan(.5 * miss[1]); expect(miss[2]).toBeLessThan(.05); });
  test('the other method, which has no grid in the air, gives nearly the same', () => { const { mean: a } = mean(d, live), { mean: b } = mean(d, solve(d, 'volume')), whole = Math.hypot(a.away, a.along); expect(Math.abs(a.along - b.along) / whole).toBeLessThan(.15); expect(Math.abs(a.away - b.away) / whole).toBeLessThan(.15); });
  test('the picture grows with its own colour scale and holds every moment', () => { expect(rec.times.length).toBe(33); expect(rec.frames.map(f => f.length)).toEqual([33, 33]); const top = Math.max(...rec.frames[0].map(f => f.reduce((m, v) => Math.max(m, v), 0))), q = rec.quantities[0]; expect(top).toBeGreaterThan(200); expect(strength(q, top / 255)).toBeGreaterThan(5); expect(level(q, 0)).toBe(0); });
  test('the arrows get force and torque at every time of the curves', () => { const p = rec.scene.push!; expect(p.force.map(l => l.length)).toEqual(Array(3).fill(rec.curves.times.length)); expect(p.torque.length).toBe(3); expect(Math.abs(p.force[1].at(-1)!)).toBeLessThan(.02 * Math.abs(p.force[0].at(-1)!)); });
});
test('beside a ball, the magnet pushes it away, and the ball turns the other way', () => { const want = exact(BALL), m = mean(doc('ball'), solve(doc('ball'), 'volume')).mean; expect(want.torque).toBeLessThan(0); for (const k of ['away', 'along', 'torque', 'heat'] as const) expect([k, Math.abs(m[k] / want[k] - 1) < .12]).toEqual([k, true]); });
test('a cube so close to the ball pushes 0.5% to 0.8% less than a point with the same strength, as the page says', () => {
  // Both on the same cells, so that the error of the grid drops out.
  const push = (body: object) => { const p = problem(BALL, false, { ...ROUGH, ball: 10 }, 'volume') as unknown as { magnets: { body: object }[] }; p.magnets[0].body = body; const box = new BoxRun(JSON.stringify(p)); while (box.advance(700) < 1); const { probes } = JSON.parse(box.report()) as Report; box.free(); return probes[READ.force].values.reduce((a, v) => a + v, 0); };
  const { body } = (problem(BALL, false, ROUGH, 'volume') as { magnets: { body: object }[] }).magnets[0], less = 1 - push(body) / push({ dot: { at: placed(BALL, false).magnet.map(v => v / 1e3), moment: [moment(BALL), 0, 0] } }); expect(less).toBeGreaterThan(.0045); expect(less).toBeLessThan(.0085);
});
test('on the coarsest grid of the app, both methods are close to the exact solution', () => { const d = doc('ball'), want = exact(BALL); for (const [method, most] of [['spread', .04], ['volume', .04]] as const) { const { mean: m } = mean(d, solve(d, method, undefined, FINENESS.draft)); for (const k of ['away', 'along', 'torque', 'heat'] as const) expect([method, k, Math.abs(m[k] / want[k] - 1) < most]).toEqual([method, k, true]); } }, 120000);
test('on the axis, the ball turns with the magnet', () => expect(exact({ ...BALL, angle: 0 }).torque).toBeGreaterThan(0));
test('a result that still changes is told from a settled one', () => { const line = (f: (i: number) => number) => [{ values: Array.from({ length: 64 }, (_, i) => f(i)) }, ...Array.from({ length: 7 }, () => ({ values: Array(64).fill(1) }))]; expect(settled(WHEEL, true, line(i => 5 + Math.sin(i * Math.PI / 8)), 32)!.change).toBeLessThan(1e-9); expect(settled(WHEEL, true, line(i => 5 - 5 * Math.exp(-i / 30)), 32)!.change).toBeGreaterThan(.1); expect(settled(WHEEL, true, line(() => 1), 65)).toBeNull(); });
test('impossible drives are named', () => { expect(faults(WHEEL, true)).toEqual([]); expect(faults(BALL, false)).toEqual([]); for (const ring of [20, 30, 34]) expect(faults({ ...WHEEL, ring }, true)[0]).toContain('overlap'); expect(faults({ ...WHEEL, ring: 35 }, true)).toEqual([]); expect(faults({ ...BALL, far: 60 }, false)[0]).toContain('touches'); expect(faults({ ...WHEEL, thick: 50, width: 60 }, true)[0]).toContain('plate'); expect(issues(doc('plate', { ring: 20 })).length).toBe(1); });
test('the wheel is strong outside and weak inside, above a plate and beside a ball', () => {
  for (const plate of [true, false]) {
    // Each block as one small magnet at its middle, turned to its place.
    const all = blocks(WHEEL, plate).map(b => ({ at: turned(b.center.map((v, i) => v - b.through[i]) as Point, b.axis, 2 * Math.PI * b.phase), way: turned(b.strength, b.axis, 2 * Math.PI * b.phase) }));
    const field = (p: Point) => Math.hypot(...[0, 1, 2].map(i => all.reduce((s, { at, way }) => { const r = p.map((v, k) => v - at[k]), l = Math.hypot(...r), d = way.reduce((q, v, k) => q + v * r[k], 0); return s + 3 * r[i] * d / l ** 5 - way[i] / l ** 3; }, 0)));
    const mean = (far: number) => Array.from({ length: 16 }, (_, i) => i * Math.PI / 8).reduce((s, a) => s + field((plate ? [far * Math.cos(a), 0, far * Math.sin(a)] : [far * Math.cos(a), far * Math.sin(a), 0]) as Point), 0) / 16;
    expect(mean(WHEEL.ring + 20)).toBeGreaterThan(1.5 * mean(WHEEL.ring - 20));
  }
});
test('the magnet leaves exactly the gap', () => { for (const d of [WHEEL, { ...WHEEL, blocks: 1 }]) expect(placed(d, true).magnet[2] - sweep(d)).toBeCloseTo(d.gap, 3); });
test('fast magnets reach less deep', () => { expect(depth(WHEEL)).toBeCloseTo(14.78, 1); expect(depth({ ...WHEEL, speed: 40 })).toBeCloseTo(depth(WHEEL) / 2, 6); });
test('the pictures have places right on both sides of the metal, in order', () => { for (const [d, plate] of [[WHEEL, true], [BALL, false], [{ ...WHEEL, length: 40, width: 40, thick: 1 }, true], [{ ...WHEEL, length: 400, thick: 50 }, true]] as const) { const r = raster(d, plate); for (const l of [r.x, r.y, r.z]) expect(l.every((v, i) => !i || v > l[i - 1])).toBe(true); if (plate) expect(r.z).toEqual(expect.arrayContaining([-.3, .3])); expect(r.x.length * r.y.length * r.z.length).toBeLessThan(60000); } });
test('the exact solution is offered only where it holds', () => { expect(waysFor('ball', BALL).map(w => w.id)).toEqual(['spread', 'volume', 'exact']); expect(waysFor('ball', { ...BALL, blocks: 8 }).map(w => w.id)).toEqual(['spread', 'volume']); expect(waysFor('plate', WHEEL).map(w => w.id)).toEqual(['spread', 'volume']); });
test('a file with three blocks or half a turn is refused', () => { expect(() => parseSpace(JSON.stringify(doc('plate', { blocks: 3 })))).toThrow('Shape'); expect(() => parseSpace(JSON.stringify(doc('plate', { turns: 1.5 })))).toThrow('whole number'); });
test('every picture belongs to a step, and none lies after the last one', () => { for (const g of Object.values(FINENESS)) expect(g.steps % 32).toBe(0); for (const speed of [.5, 7, 10, 11, 13, 15, 17.3, 120]) for (const turns of [1, 2, 3, 12]) { const { list, parts } = moments({ ...WHEEL, speed, turns }, 32); expect(list.length).toBe(32 * turns); expect(list.at(-1)! * 1e-3).toBeLessThanOrEqual(turns / speed); expect(parts.at(-1)!.to).toBe(list.at(-1)!); expect(turns / speed * 1e3 - list.at(-1)!).toBeLessThan(2e-4); } });
test('nothing is pushed without a current', () => expect(said(WHEEL, true, Array(8).fill(0)).heat).toBe(0));
