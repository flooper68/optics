import { readFileSync } from 'node:fs';
import { expect } from 'bun:test';
import { test } from '../../testing/regression';
import { BoxRun, initSync } from '../../wasm/optics_core.js';
import team from '../../data/team-15.json';
import { find, largest, misses, signal, skin, slotProblem, TEAM, toneProblem, type Coil, type Place, type Scan, type Signal, type Slot } from './coil';
import type { Report } from './engine';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url).pathname) });
/** As in the worker of the page. */
const solve = (p: object): Report => { const box = new BoxRun(JSON.stringify(p)); while (box.advance(1) < 1); const r = JSON.parse(box.report()) as Report; box.free(); return r; };
const { coils, plate, slot } = TEAM, line = (...xs: number[]): Place[] => xs.map(x => [x, 0]);
/** Readings of the measurement, in ohms, at every `each`-th place. */
const readings = (each: number): Scan[] => team.experiments.map((e, i) => { const rows = e.rows.filter((_, k) => k % each === 0); return { coil: coils[i], places: line(...rows.map(r => r[0])), signal: rows.map(([, l, r]): [number, number] => [r, 2 * Math.PI * e.frequency * l * (e.unit === 'mH' ? 1e-3 : 1e-6)]) }; });

test('the currents of the benchmark reach as deep as its source says', () => { expect(Math.abs(skin(coils[0], plate) / 3.04 - 1)).toBeLessThan(.005); expect(Math.abs(skin(coils[1], plate) / 1.09 - 1)).toBeLessThan(.005); });
test('a miss is a share of the largest change that was wanted', () => { const want: Signal = [[3, 4], [0, 1]]; expect(largest(want)).toBe(5); expect(misses([[3, 4], [0, 1.5]], want)).toEqual([0, .1]); });
test('the problems of both methods describe the same coil, plate and slot', () => {
  const places = line(0, 9), a = slotProblem(coils[0], plate, slot, places), b = toneProblem(coils[0], plate, slot, places); expect(a.magnets).toEqual(b.magnets); expect(a.scan).toEqual(b.scan); expect(a.fill[1]).toEqual(b.fill[1]);
  // The lower face of the coil hangs above the plate by the printed distance.
  const c = b.magnets[0].body.coil; expect((c.center[2] - c.length / 2) * 1e3).toBeCloseTo(.88, 9); expect(b.space.to[0]).toBeGreaterThan(b.fill[0].shape.block.to[0] * 3);
});
test('the plate is wide enough for a long slot under a small coil, for both methods', () => {
  const small: Coil = { inner: 1, outer: 3, height: 2, turns: 100, lift: .5, frequency: 7000 }, long: Slot = { length: 20, depth: 2, width: .3 }, places = line(0, 2);
  for (const p of [slotProblem(small, plate, long, places), toneProblem(small, plate, long, places)]) { const [metal, flaw] = p.fill.map(f => f.shape.block.to[0]); expect(metal).toBeGreaterThan(flaw * 1.4); }
  for (const [axis, from, to] of toneProblem(small, plate, long, places).space.fine) expect(from, `axis ${axis}`).toBeLessThan(to);
});
test('without a slot, only the plate is asked for', () => { const p = toneProblem(coils[0], plate, null, line(0), { scale: 3 }); expect(p.fill).toHaveLength(1); expect(p.probes).toEqual([{ resistance: {} }, { inductance: {} }]); });
test('the solver in the browser gives the measured signal of the slot', () => { const high = readings(9)[1], got = signal(high.coil, solve(slotProblem(high.coil, plate, slot, high.places, 1.5))); expect(Math.max(...misses(got, high.signal))).toBeLessThan(.05); });

/** A made-up instrument, quick to calculate: deeper slots are felt less and less, and long ones have two far peaks. */
const made = (c: Coil, length: number, depth: number): Signal => [0, 4, 8, 12, 16].map(x => { const d = c.frequency > 2000 ? 1.5 : 5, deep = 1 - Math.exp(-depth / d), at = (s: number) => Math.exp(-(((x + s * length / 2) / 7) ** 2)); return [length * deep * at(1) * .3, length * deep ** 2 * (at(1) + at(-1))]; });
test('length and depth come back from readings without an error', async () => {
  for (const [length, depth] of [[12.6, 5], [4, 9], [25, .8]]) { const scans: Scan[] = coils.map(coil => ({ coil, places: line(0, 4, 8, 12, 16), signal: made(coil, length, depth) })), f = await find(scans, plate.thick, async (l, d, k) => made(coils[k], l, d)); expect(Math.abs(f.length / length - 1)).toBeLessThan(.01); expect(Math.abs(f.depth / depth - 1)).toBeLessThan(.01); expect(f.left).toBeLessThan(.001); }
});
test('the search stays in its range', async () => { const f = await find([{ coil: coils[0], places: line(0, 4, 8, 12, 16), signal: made(coils[0], 60, 40) }], plate.thick, async (l, d) => made(coils[0], l, d)); expect(f.length).toBeLessThanOrEqual(30 + 1e-9); expect(f.depth).toBeLessThanOrEqual(11 + 1e-9); });

test('the measured slot comes back from the readings at both frequencies', async () => {
  const scans = readings(4), f = await find(scans, plate.thick, async (length, depth, k) => signal(scans[k].coil, solve(slotProblem(scans[k].coil, plate, { length, depth, width: slot.width }, scans[k].places, 1.5)))); console.log(f);
  expect(Math.abs(f.length / slot.length - 1)).toBeLessThan(.1); expect(Math.abs(f.depth / slot.depth - 1)).toBeLessThan(.1);
}, 600_000);
