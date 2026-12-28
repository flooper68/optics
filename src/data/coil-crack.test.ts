import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { expect, test } from 'bun:test';
import run from './coil-crack.json'; import team from './team-15.json';
import { levelAt, unpack, wayAt } from '../lib/field3d/recording';
import { TEAM } from '../lib/space/coil';
import { depth, HIGH, LOW } from '../lib/space/scan';

const { experiments, found, hidden } = run, [low, high] = experiments, share = (a: number[], b: number[], most: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) / most;
/** The limits were fixed before the solver was written. A new run of scripts/simulations/coil-crack.ts has to stay inside them. */
test('every measured place is calculated by both methods', () => { experiments.forEach((e, i) => { expect(e.places).toEqual(team.experiments[i].rows.map(r => r[0])); expect(e.grid).toHaveLength(e.places.length); expect(e.slot).toHaveLength(e.places.length); }); });
test('1: a plate without a slot is within 1 % of the formula', () => { for (const e of experiments) expect(e.plate.worst).toBeLessThan(.01); });
test('2: at 900 Hz, every measured change is within 5 %', () => { expect(low.measured.grid.worst).toBeLessThan(.05); expect(low.measured.slot.worst).toBeLessThan(.05); });
test('3: at 7 kHz, most measured changes are within 5 %, and the page names the ones that are not', () => {
  const over = (list: number[][]) => high.places.filter((_, i) => { const [, l, r] = team.experiments[1].rows[i]; return share(list[i], [r, 2 * Math.PI * 7000 * l * 1e-6], high.largest) > .05; });
  for (const [list, said] of [[high.grid, high.measured.grid], [high.slot, high.measured.slot]] as const) { expect(over(list)).toHaveLength(said.over); expect(said.over).toBeLessThanOrEqual(3); expect(said.worst).toBeLessThan(.06); }
  // One printed tolerance alone can bring all of them inside.
  for (const name of ['height-high', 'lift-high', 'width-low'] as const) expect(high.tolerances[name as keyof typeof high.tolerances]!.over).toBe(0);
});
test('4: both methods agree within 3 %', () => { for (const e of experiments) { const most = Math.max(...e.grid.map((g, i) => share(g, e.slot[i], e.largest))); expect(most).toBeLessThan(.03); expect(Math.abs(most - e.methods.worst)).toBeLessThan(.001); } });
test('5: the resistance that the coil sees is the heat in the metal', () => { for (const e of experiments) expect(e.heat.miss).toBeLessThan(.01); });
test('6: finer cells, a larger plate and a larger box change less than 1 %', () => { for (const { settled } of experiments) { expect(settled.slot).toBeLessThan(.01); for (const list of [settled.finer, settled.plate, settled.box]) expect(Math.max(...list)).toBeLessThan(.01); } });
test('7: eight hidden cases are within 3 %, by both methods', () => { for (const list of [hidden.slot, hidden.tone]) { expect(list).toHaveLength(8); expect(Math.max(...list)).toBeLessThan(.03); } });
test('8: the measured slot and three hidden ones come back within 10 %, but only with the low frequency', () => {
  expect(hidden.found).toHaveLength(3); for (const f of hidden.found) expect(Math.max(f.length, f.depth)).toBeLessThan(.1);
  expect(Math.abs(found.both.length / TEAM.slot.length - 1)).toBeLessThan(.1); expect(Math.abs(found.both.depth / TEAM.slot.depth - 1)).toBeLessThan(.1); expect(Math.abs(found.high.depth / TEAM.slot.depth - 1)).toBeGreaterThan(.1);
});
/** Said in the film, which cannot be changed by a new run. */
test('the film says the right numbers', () => {
  expect([found.both.length.toFixed(1), found.both.depth.toFixed(1)]).toEqual(['12.3', '5.0']); expect(Math.round(100 * found.high.miss.depth)).toBe(30); expect(Math.round(run.scans.low.cells / 1e3)).toBe(216); expect(run.scans.low.places).toBe(89);
  expect([low.places.length, low.measured.grid.over, low.measured.slot.over]).toEqual([44, 0, 0]); expect([high.places.length, high.measured.grid.over, high.measured.slot.over]).toEqual([30, 2, 2]); expect(Math.max(high.measured.grid.worst, high.measured.slot.worst)).toBeLessThan(.055);
  expect(depth(HIGH)).toBeCloseTo(1.1, 1); expect(LOW.width).toBeLessThan(1 / 3); for (const list of [low.grid, low.slot]) { const size = list.map(z => z[1]); expect(low.places[size.indexOf(Math.max(...size))]).toBeCloseTo(9, 0); }
});
test('the search starts with 25 slots, and the found one fits the readings better than any of them', () => { const read = team.experiments[0].rows.map(r => r[1]), off = (l: number[]) => Math.hypot(...l.map((v, i) => v - read[i])); expect(run.tries).toHaveLength(25); expect(off(run.fit)).toBeLessThan(Math.min(...run.tries.map(t => off(t.values)))); });
const open = (name: string) => unpack(new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/simulations/coil-${name}.bin.gz`, import.meta.url)))));
test('the stored scans have the signal that the page prints', () => {
  for (const [e, rec] of [[low, open('low')], [high, open('high')]] as const) {
    expect(rec.times).toHaveLength(89); const list = (name: string) => rec.curves.list.find(c => c.name === `${name} from the slot`)!, L = list('Inductance'), R = list('Resistance'), w = 2 * Math.PI * e.frequency * (L.unit === 'mH' ? 1e-3 : 1e-6), t = rec.curves.times;
    // A measured place can lie between two places of the scan.
    e.places.forEach((x, k) => { const i = Math.min(87, t.findLastIndex(v => v <= x + 1e-9)), u = (x - t[i]) / (t[i + 1] - t[i]), at = (l: number[]) => l[i] * (1 - u) + l[i + 1] * u; expect(share([at(R.values), w * at(L.values)], e.grid[k], e.largest)).toBeLessThan(.01); });
    // The slot lies in the middle, so both sides are alike.
    L.values.forEach((v, i) => expect(Math.abs(v - L.values[88 - i]) / Math.max(...L.values)).toBeLessThan(.01));
  }
});
test('the stored pictures show what the page says', () => {
  const [a, b] = [open('low'), open('high')], z = -.3;
  // The coil at 9 mm: its circles would cross the slot at x = 0. No current is in the slot, it is weak beside it, and strong at the end of the slot.
  const end = levelAt(a, 0, 9, [-6.6, 0, z]); expect(levelAt(a, 0, 9, [0, 0, z])).toBeLessThan(.05 * end); expect(levelAt(a, 0, 9, [0, 1, z])).toBeLessThan(.7 * end);
  // The nearest arrows lie 2.14 mm beside the slot. There a circle around the coil, 10 mm away, would run almost straight across. The current bends along the slot.
  const near = wayAt(a, 0, -9, [1, 2.14, -.46]), circle = 2.14 / 10; expect(Math.abs(near[0] / near[1])).toBeGreaterThan(2 * circle); expect(Math.abs(wayAt(a, 0, 9, [18, 0, -.46])[1])).toBeGreaterThan(.9);
  // Without the slot near, the current is in a thinner layer at 7 kHz.
  const share3 = (rec: typeof a, at: number, r: number) => levelAt(rec, 0, at, [at - r, 0, -3]) / levelAt(rec, 0, at, [at - r, 0, z]); expect(share3(b, -31, 0 + 14)).toBeLessThan(.6 * share3(a, -22, 9));
});
