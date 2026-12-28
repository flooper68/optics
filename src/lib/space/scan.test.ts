import { readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';
import { BoxRun, initSync } from '../../wasm/optics_core.js';
import run from '../../data/coil-crack.json'; import team from '../../data/team-15.json';
import { Live, type Report } from './engine';
import { blankSpace, issues, SPACES, toProblem, type SpaceDoc } from './model';
import { CURVES, DENSE, faults, HIGH, LOW, measured, places, stretch, within } from './scan';

const root = new URL('../../../', import.meta.url).pathname; initSync({ module: readFileSync(`${root}src/wasm/optics_core_bg.wasm`) });
const scan = (d: SpaceDoc) => { const live = new Live(d, false), box = new BoxRun(JSON.stringify(toProblem(d, 'slot'))); while (box.advance(700) < 1); live.add(JSON.parse(box.report()) as Report, box.fields() as Float32Array); box.free(); return live.rec.curves; }, of = (c: ReturnType<typeof scan>, name: string) => c.list.find(v => v.name === name)!;

test('the page still offers the problem of its stored scan', () => { const { doc } = SPACES['coil-crack']().examples[0], p = JSON.parse(readFileSync(`${root}public/simulations/coil-problem.json`, 'utf8')), q = JSON.parse(JSON.stringify(toProblem(doc, 'tone', [1]))); expect(p.frames.times).toHaveLength(run.scans.low.places); expect({ ...p, frames: { ...p.frames, times: 0 } }).toEqual({ ...q, frames: { ...q.frames, times: 0 } }); });
test('a scan goes evenly from one side to the other', () => { const at = places(LOW, DENSE); expect([at.length, at[0], at[44], at[88]]).toEqual([89, -22, 0, 22]); for (const p of [LOW, HIGH]) { const list = places(p, DENSE); list.forEach((v, i) => expect(v).toBeCloseTo(-list[88 - i], 9)); } });
/** Between two places of a scan. */
const between = (times: number[], values: number[], x: number) => { const i = Math.min(times.length - 2, Math.max(0, times.findLastIndex(t => t <= x + 1e-9))), u = (x - times[i]) / (times[i + 1] - times[i]); return values[i] * (1 - u) + values[i + 1] * u; };
for (const [i, { doc }] of SPACES['coil-crack']().examples.entries()) test(`in the browser, the second method gives the published signal: ${doc.name}`, () => {
    const e = run.experiments[i], c = scan(doc), l = of(c, CURVES.inductance), r = of(c, CURVES.resistance), w = 2 * Math.PI * e.frequency * (l.unit === 'mH' ? 1e-3 : 1e-6); expect(l.unit).toBe(team.experiments[i].unit as typeof l.unit);
    e.places.forEach((x, k) => expect(Math.hypot(between(c.times, r.values, x) - e.slot[k][0], w * between(c.times, l.values, x) - e.slot[k][1]) / e.largest).toBeLessThan(.01));
}, 30000);
test('a shallow slot gives a much smaller signal', () => { const d = blankSpace('coil'), top = (o: object) => Math.max(...of(scan({ ...d, values: { ...d.values, ...o } }), CURVES.size).values); expect(top({ depth: 2 })).toBeLessThan(.6 * top({})); }, 30000);
test('measured values are shown only for the two measured experiments', () => { measured(LOW, CURVES.inductance)!.values.forEach((v, i) => expect(v).toBeCloseTo(team.experiments[0].rows[i][1], 9)); expect(measured(HIGH, CURVES.resistance)!.values).toEqual(team.experiments[1].rows.map(r => r[2])); expect(measured({ ...LOW, reach: 10 }, CURVES.inductance)).not.toBeNull(); expect(measured({ ...LOW, depth: 5.1 }, CURVES.inductance)).toBeNull(); expect(measured(LOW, CURVES.plateL)).toBeNull(); });
test('impossible scans are named in words', () => { const d = blankSpace('coil'), said = (o: object) => issues({ ...d, values: { ...d.values, ...o } }).join(' '); expect(faults(LOW)).toEqual([]); expect(said({})).toBe(''); expect(said({ outer: 6 })).toContain('no room for its wire'); expect(faults({ ...LOW, depth: 12 })[0]).toContain('goes through the plate'); expect(faults({ ...LOW, length: 1, width: .8 })[0]).toContain('hole'); });
test('the coil never stands beyond the end of the scan', () => { const [low] = stretch(LOW), [high] = stretch(HIGH); expect([high.from, high.to]).toEqual([-31, 31]); expect(within(low, high.from)).toBe(-22); expect(within(low, 31)).toBe(22); expect(within(low, -9)).toBe(-9); });
