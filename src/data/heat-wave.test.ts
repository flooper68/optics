import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'bun:test';
import run from './heat-wave.json'; import lectures from './lectures.json';
import { DEPTHS, RATES, numbers } from '../../scripts/simulations/heat-wave';
import { initSync } from '../wasm/optics_core.js';
import { ROOMS, isoRoom, toProblem } from '../lib/room/model'; import { LIMIT, against } from '../lib/room/read';

beforeAll(() => { initSync({ module: readFileSync(new URL('../wasm/optics_core_bg.wasm', import.meta.url)) }); });
const { rooms } = run, off = ROOMS.map(id => ({ id, off: against(rooms[id as keyof typeof rooms], id) }));
/** A change of the solver or of a room has to change the page with it: bun scripts/simulations/heat-wave.ts */
test('the stored numbers are those of the solver', () => {
  const now = numbers(), same = (a: unknown, b: unknown): void => { if (typeof a === 'number') expect(Math.abs(a - (b as number))).toBeLessThan(.0002); else if (a && typeof a === 'object') { expect(Object.keys(a)).toEqual(Object.keys(b as object)); for (const [k, v] of Object.entries(a)) same(v, (b as Record<string, unknown>)[k]); } else expect(a).toEqual(b); };
  same(now, run); expect(JSON.parse(readFileSync(new URL('../../public/simulations/heat-wave-problem.json', import.meta.url), 'utf8'))).toEqual(JSON.parse(JSON.stringify(toProblem(isoRoom('B2b')))));
});
test('17 of 18 rooms and 52 of 54 values are within half a degree, and the page names the one that is not', () => {
  const all = off.flatMap(o => o.off), miss = off.filter(o => o.off.some(v => Math.abs(v) > LIMIT)); expect(all.filter(v => Math.abs(v) <= LIMIT).length).toBe(52); expect(miss.map(m => m.id)).toEqual(['A1b']);
  expect(miss[0].off.map(v => v.toFixed(2))).toEqual(['1.39', '0.56', '0.39']); expect(all.reduce((s, v) => s + Math.abs(v), 0) / 54).toBeCloseTo(.145, 2);
});
test('the story of the two rooms holds', () => {
  const { B1b: covered, B2b: bare, B2a: shut } = rooms; expect(Math.abs(covered.mean - bare.mean)).toBeLessThan(.1); expect(covered.high - bare.high).toBeGreaterThan(3); expect(covered.low).toBeLessThan(bare.low - 1);
  expect(run.bare.ceiling).toBeGreaterThan(6 * run.covered.ceiling); expect(shut.high).toBeGreaterThan(bare.high + 7);
  // With the window shut, bare concrete still helps, but much less: the film says so.
  const helps = rooms.B1a.high - shut.high; expect(helps).toBeGreaterThan(1.5); expect(helps).toBeLessThan(.7 * (covered.high - bare.high));
  // More air at night always helps, and each further change helps less.
  expect(run.night.map(n => n.rate)).toEqual(RATES); for (const k of ['covered', 'bare'] as const) { const gain = run.night.slice(1).map((n, i) => (run.night[i][k] - n[k]) / (n.rate - run.night[i].rate)); expect(gain.every((g, i) => g > 0 && (!i || g < gain[i - 1]))).toBe(true); }
  // Above 8 cm, more concrete changes the hottest hour by less than 0.2 °C.
  expect(run.concrete.map(c => c.mm)).toEqual(DEPTHS); expect(run.concrete[3].mm).toBe(80); const deep = run.concrete.slice(3).map(c => c.bare); expect(Math.max(...deep) - Math.min(...deep)).toBeLessThan(.21); expect(run.concrete.at(-1)!.bare).toBeGreaterThan(run.concrete[3].bare - .01); expect(run.concrete[0].bare).toBeGreaterThan(28);
  // Of the changes on the page, the blind matters most in both rooms.
  for (const k of ['covered', 'bare'] as const) { const base = (k === 'covered' ? covered : bare).high, by = Object.fromEntries(Object.entries(run.change).map(([n, v]) => [n, Math.abs(v[k] - base)])); expect(Object.entries(by).sort((a, b) => b[1] - a[1])[0][0]).toBe('blind'); }
});
test('half the slices and steps change little, and the balance by hand is as good as the page says', () => {
  for (const [a, b] of [[run.refined.covered, rooms.B1b], [run.refined.bare, rooms.B2b]]) for (const k of ['high', 'mean', 'low'] as const) expect(Math.abs(a[k] - b[k])).toBeLessThan(.02);
  expect(Math.abs(run.balance.B2a - rooms.B2a.mean)).toBeLessThan(.05); for (const id of ['B1b', 'B2b'] as const) expect(Math.round(rooms[id].mean - run.balance[id])).toBe(2);
});
/** Said in the film, which cannot be changed by a new run. */
test('the film says the right numbers', () => {
  const said = lectures['heat-wave'].chapters.flatMap(c => c.beats.map(b => b.say)).join(' '); for (const s of ['reaches 30 degrees', 'below 27', '3.5 kilowatt hours', 'less than three degrees', 'helps much less', 'almost 34 degrees', '113 points', 'ten minutes', '52 of 54', '1.4 degrees too warm']) expect(said).toContain(s);
  expect(rooms.B1b.high.toFixed(1)).toBe('30.0'); expect(rooms.B2b.high).toBeLessThan(27); expect(run.bare.ceiling.toFixed(1)).toBe('3.5'); expect(run.bare.cells).toBe(113); expect(rooms.B2a.high).toBeGreaterThan(33.7); expect(rooms.B2a.high).toBeLessThan(34); expect(off.find(o => o.id === 'A1b')!.off[0].toFixed(1)).toBe('1.4');
});
