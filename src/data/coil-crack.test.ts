import { expect, test } from 'bun:test';
import run from './coil-crack.json'; import team from './team-15.json';
import { TEAM } from '../lib/space/coil';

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
