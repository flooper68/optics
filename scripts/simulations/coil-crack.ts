/** The coil that finds a slot in a plate: writes the problems for the solver and compares its results.
 *
 *   bun scripts/simulations/coil-crack.ts problems <folder>   writes one problem for each run
 *   (cd core && cargo run --release --locked --example sim -- <folder>/slot-1.json <folder>/slot-1.out.json)   for each of them
 *   bun scripts/simulations/coil-crack.ts check <folder>      compares both methods with each other, the formula and the measurement: src/data/coil-crack.json
 *   bun scripts/simulations/coil-crack.ts find <folder>       works back from the readings to the slot, and adds it to the same file. It runs the solver itself, core/target/release/examples/sim or the program named after the folder
 *
 * `hidden` in that file is no result of this script: the author of the solver never saw the answers, and someone else compared them. It holds only the largest miss for each case.
 *
 * All sizes are the printed ones. None is changed to come closer to the measurement; `tolerances` shows how much each could do. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { find, largest, misses, signal, slotProblem, TEAM, toneProblem, wideEnough, type Coil, type Place, type Plate, type Scan, type Signal, type Slot } from '../../src/lib/space/coil';
import type { Report } from '../../src/lib/space/engine';
import measured from '../../src/data/team-15.json';

const { coils, plate, slot } = TEAM, UNIT = { mH: 1e-3, µH: 1e-6 }, KEEP = 'src/data/coil-crack.json', round = (v: number) => +v.toPrecision(5), share = (v: number) => +v.toFixed(5);
/** The measurement, in ohms. */
export const READINGS: Scan[] = measured.experiments.map((e, i) => ({ coil: coils[i], places: e.rows.map(([x]): Place => [x, 0]), signal: e.rows.map(([, l, r]): [number, number] => [r, 2 * Math.PI * e.frequency * l * UNIT[e.unit as keyof typeof UNIT]]) }));
/** Three places on the way, for checks that need a finer grid: before the peak, at it and behind it. */
const SOME: Place[][] = [[[5, 0], [9, 0], [13, 0]], [[7, 0], [13, 0], [17, 0]]], BIG = 65;

/** A scan in stretches that can be calculated at the same time. */
const stretches = (places: Place[]) => Array.from({ length: Math.ceil(places.length / 11) }, (_, k) => places.slice(11 * k, 11 * k + 11));
const runs: Record<string, object> = {};
READINGS.forEach(({ coil, places }, i) => {
  const n = i + 1, wide = { ...plate, half: wideEnough(coil, plate, slot, places) };
  runs[`slot-${n}`] = slotProblem(coil, plate, slot, places); runs[`slot-${n}-fine`] = slotProblem(coil, plate, slot, places, .5); stretches(places).forEach((part, k) => { runs[`tone-${n}-${k}`] = toneProblem(coil, wide, slot, part); });
  runs[`fine-${n}`] = toneProblem(coil, wide, slot, SOME[i], { scale: .7 }); runs[`plate-${n}`] = toneProblem(coil, { ...plate, half: BIG }, slot, SOME[i]); runs[`box-${n}`] = toneProblem(coil, wide, slot, SOME[i], { scale: 1, far: 1.5 });
  // The heat over a whole turn of the current. Four moments a quarter turn apart give its mean exactly.
  const t = toneProblem(coil, wide, slot, [SOME[i][1]]), { scan, ...rest } = t, step = 1 / (4 * coil.frequency), magnets = structuredClone(rest.magnets); magnets[0].body.coil.center = scan[0]; runs[`heat-${n}`] = { ...rest, magnets, step, duration: 4 * step, probes: [...rest.probes, { heat: {} }] };
  for (const [name, c, p, s] of off(coil, i)) runs[`off-${n}-${name}`] = slotProblem(c, p, s, places);
});
/** Each printed tolerance, up and down. */
function off(c: Coil, i: number): [string, Coil, Plate, Slot][] {
  const coil: Partial<Coil> = { inner: .05, outer: .05, height: [.1, .2][i], ...(i && { lift: .05 }) }, both = [-1, 1];
  return both.flatMap(k => { const at = k < 0 ? 'low' : 'high'; return [...Object.entries(coil).map(([key, t]): [string, Coil, Plate, Slot] => [`${key}-${at}`, { ...c, [key]: c[key as keyof Coil] + k * t }, plate, slot]), ...Object.entries({ length: .02, depth: .05, width: .01 }).map(([key, t]): [string, Coil, Plate, Slot] => [`${key}-${at}`, c, plate, { ...slot, [key]: slot[key as keyof Slot] + k * t }]), [`sigma-${at}`, c, { ...plate, sigma: plate.sigma + k * .2 }, slot], [`thick-${at}`, c, { ...plate, thick: plate.thick + k * .02 }, slot]]; });
}

const [job, folder, solver = 'core/target/release/examples/sim'] = process.argv.slice(2), report = (name: string) => JSON.parse(readFileSync(`${folder}/${name}.out.json`, 'utf8')) as Report & { seconds: number }, keep = (add: object) => { let old = {}; try { old = JSON.parse(readFileSync(KEEP, 'utf8')); } catch { /* The first run. */ } const all = { ...old, ...add }; writeFileSync(KEEP, JSON.stringify(all, null, 1).replace(/\[\s+([-\d.e+,\s]+?)\s+\]/g, (_, v: string) => `[${v.replace(/\s+/g, ' ')}]`) + '\n'); };
if (import.meta.main && job === 'problems') { mkdirSync(folder, { recursive: true }); for (const [name, run] of Object.entries(runs)) writeFileSync(`${folder}/${name}.json`, JSON.stringify(run)); }
if (import.meta.main && job === 'check') {
  const worst = (miss: number[], places: Place[]) => { const k = miss.indexOf(Math.max(...miss)); return { worst: share(miss[k]), at: places[k][0], over: miss.filter(m => m > .05).length, mean: share(Math.sqrt(miss.reduce((a, m) => a + m * m, 0) / miss.length)) }; };
  const experiments = READINGS.map(({ coil, places, signal: want }, i) => {
    const n = i + 1, of = (name: string) => signal(coil, report(name)), said = of(`slot-${n}`), all = stretches(places).map((_, k) => report(`tone-${n}-${k}`)), grid = all.flatMap(r => signal(coil, r)), most = largest(want), w = 2 * Math.PI * coil.frequency;
    const clean = (r: Report, k = 0) => { const v = r.probes.map(p => p.values[k]); return [v[2] - v[0], w * (v[3] - v[1])]; }, exact = clean(report(`slot-${n}`)), bare = all.flatMap(r => r.probes[0].values.map((_, k) => { const c = clean(r, k); return Math.hypot(c[0] - exact[0], c[1] - exact[1]) / Math.hypot(...exact); }));
    const near = (name: string) => { const list = of(`${name}-${n}`); return SOME[i].map((p, k) => { const got = list[k], old = grid[places.findIndex(q => q[0] === p[0])]; return share(Math.hypot(got[0] - old[0], got[1] - old[1]) / most); }); };
    const h = report(`heat-${n}`), heat = h.probes[4].values.reduce((a, v) => a + v, 0) / h.probes[4].values.length, seen = h.probes[2].values[0] / 2;
    const tolerances = Object.fromEntries(off(coil, i).map(([name]) => { const got = of(`off-${n}-${name}`), m = worst(misses(got, want), places); return [name, { moves: share(Math.max(...got.map(([r, x], k) => Math.hypot(r - said[k][0], x - said[k][1]))) / most), worst: m.worst, over: m.over }]; }));
    return { frequency: coil.frequency, places: places.map(p => p[0]), grid: grid.map(v => v.map(round)), slot: said.map(v => v.map(round)), largest: round(most), plate: { exact: exact.map(round), worst: share(Math.max(...bare)) }, measured: { grid: worst(misses(grid, want), places), slot: worst(misses(said, want), places) }, methods: worst(misses(grid, said).map(m => m * largest(said) / most), places),
      heat: { metal: round(heat), coil: round(seen), miss: share(Math.abs(heat / seen - 1)) }, settled: { slot: worst(misses(of(`slot-${n}-fine`), said), places).worst, places: SOME[i].map(p => p[0]), finer: near('fine'), plate: near('plate'), box: near('box') }, tolerances, cells: all[0].cells, seconds: round(all.reduce((a, r) => a + r.seconds, 0) / places.length) };
  });
  keep({ experiments }); for (const e of experiments) console.log(JSON.stringify({ ...e, places: undefined, grid: undefined, slot: undefined }, null, 1));
}
if (import.meta.main && job === 'find') {
  let next = 0, busy = 0; const queue: (() => void)[] = []; mkdirSync(folder, { recursive: true });
  const run = async (p: object) => { while (busy >= 3) await new Promise<void>(go => queue.push(go)); busy++; const file = `${folder}/find-${next++}`; await Bun.write(`${file}.json`, JSON.stringify(p)); const done = await Bun.spawn([solver, `${file}.json`, `${file}.out.json`], { stdout: 'ignore', stderr: 'inherit' }).exited; busy--; queue.shift()?.(); if (done) throw new Error('The solver stopped.'); return JSON.parse(readFileSync(`${file}.out.json`, 'utf8')) as Report; };
  const back = async (scans: Scan[]) => { const f = await find(scans, plate.thick, async (length, depth, k): Promise<Signal> => signal(scans[k].coil, await run(slotProblem(scans[k].coil, plate, { length, depth, width: slot.width }, scans[k].places, 1.5)))); return { length: round(f.length), depth: round(f.depth), left: share(f.left), miss: { length: share(f.length / slot.length - 1), depth: share(f.depth / slot.depth - 1) } }; };
  const found = { both: await back(READINGS), low: await back([READINGS[0]]), high: await back([READINGS[1]]) }; keep({ found }); console.log(JSON.stringify(found, null, 1));
}
