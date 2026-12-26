/** The turning magnet beside a plate and a ball: writes the problems for the solver and packs the results for the page and the film.
 *
 *   bun scripts/simulations/spinning-magnet.ts problems <folder>   writes one problem for each run
 *   (cd core && cargo run --release --example sim -- <folder>/plate.json <folder>/plate.out.json <folder>/plate.bin)   for each of them
 *   bun scripts/simulations/spinning-magnet.ts pack <folder>       writes the two recordings in public/simulations/
 *   bun scripts/simulations/spinning-magnet.ts check <folder>      compares the runs with each other, the formula and the measurement: src/data/spinning-magnet.json
 *
 * `plate` and `ball` store pictures in space. They are the problems that the page opens with, so the app and this script use the same description. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
import { pack } from '../../src/lib/field3d/recording';
import { M0, mm } from '../../src/lib/space/circuit';
import { exact, moment, moments, settled, sweep, type Drive, type Said } from '../../src/lib/space/drive';
import { Live, type Report } from '../../src/lib/space/engine';
import { pushOnBall } from '../../src/lib/space/exact';
import { FINENESS } from '../../src/lib/space/kinds';
import { SPACES, toProblem, type Detail, type SpaceDoc } from '../../src/lib/space/model';
import measured from '../../src/data/ball-2025.json';

const [PLATE, BALL] = SPACES['spinning-magnet']().examples.map(e => e.doc), at = (d: SpaceDoc, change: Partial<Drive>, detail: Detail = d.detail): SpaceDoc => ({ ...d, detail, values: { ...d.values, ...change } });
export const SPEEDS = [1, 2, 3, 5, 7, 10, 12, 15, 20, 25, 30, 40, 50, 65, 80, 100, 120], TWICE = [2, 20, 50];
interface Run { doc: SpaceDoc; method: string; pictures?: boolean }
const RUNS: Record<string, Run> = {
  plate: { doc: PLATE, method: 'spread', pictures: true }, ball: { doc: BALL, method: 'spread', pictures: true }, 'plate-volume': { doc: PLATE, method: 'volume' }, 'ball-volume': { doc: BALL, method: 'volume' },
  ...Object.fromEntries((['draft', 'medium', 'fine'] as Detail[]).flatMap(g => [[`plate-${g}`, { doc: at(PLATE, {}, g), method: 'spread' }], [`ball-${g}`, { doc: at(BALL, {}, g), method: 'spread' }]])),
  // A plate that is hardly dragged at first and more and more pushed away. Three of the speeds also with the other method, over more turns when they are fast.
  ...Object.fromEntries(SPEEDS.map(speed => [`speed-${speed}`, { doc: at(PLATE, { speed }, 'fine'), method: 'volume' }])), ...Object.fromEntries(TWICE.map(speed => [`steps-${speed}`, { doc: at(PLATE, { speed, turns: speed > 30 ? 5 : 2 }, 'fine'), method: 'spread' }])),
};
/** The places of the experiment of 2025. Its magnet is taken as a point with the moment that the authors give. */
const { speeds, distances } = measured, R = 37.95 * mm, SIGMA = 21.03e6, MOMENT = 102.5, spots = speeds.flatMap((s, i) => distances.flatMap((far, j) => [0, 90].map(angle => ({ i, j, angle, turns: s / (M0 * SIGMA * R * R), at: (angle ? [-far * R, 0, 0] : [0, 0, -far * R]) as [number, number, number] }))));
const spot = (s: typeof spots[number]) => { const p = toProblem(at(BALL, { speed: s.turns, angle: s.angle, far: Math.hypot(...s.at) / mm }, 'medium'), 'spread') as Record<string, unknown>, axis = [0, 0, 1]; return { ...p, magnets: [{ body: { dot: { at: s.at, moment: [MOMENT, 0, 0] } }, turn: { axis, through: s.at, speed: s.turns } }] }; };

const [job, folder] = process.argv.slice(2), report = (name: string) => JSON.parse(readFileSync(`${folder}/${name}.out.json`, 'utf8')) as Report & { seconds: number }, problemOf = ({ doc, method, pictures }: Run) => toProblem(doc, method, pictures ? moments(doc.values as Drive, 64).list.map(t => t * 1e-3) : undefined);
if (import.meta.main && job === 'problems') { mkdirSync(folder, { recursive: true }); for (const [name, run] of Object.entries(RUNS)) writeFileSync(`${folder}/${name}.json`, JSON.stringify(problemOf(run))); spots.forEach((s, k) => writeFileSync(`${folder}/spot-${k}.json`, JSON.stringify(spot(s)))); }
const flat = (d: SpaceDoc) => d.form === 'plate', last = (name: string, r: Report): { mean: Said; change?: number } => { const { doc, method } = RUNS[name], d = doc.values as Drive; return settled(d, flat(doc), r.probes, method === 'spread' ? FINENESS[doc.detail].steps : r.times.length)!; };
if (import.meta.main && job === 'pack') for (const name of ['plate', 'ball']) {
  const { doc } = RUNS[name], r = report(name), raw = readFileSync(`${folder}/${name}.bin`), live = new Live(doc, false); live.add(r, new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4));
  // Every second step of the curves, and four digits, are enough for the eye. The moments keep all.
  const { rec } = live, thin = (l: number[]) => l.filter((_, i) => i % 2 === 0).map(v => +v.toPrecision(4)), { frames, ways, ...head } = rec, push = head.scene.push!;
  const all = { ...head, curves: { times: thin(head.curves.times), list: head.curves.list.map(c => ({ ...c, values: thin(c.values) })) }, scene: { ...head.scene, push: { ...push, force: push.force.map(thin), torque: push.torque.map(thin) } }, run: { cells: r.cells, steps: r.steps, step: r.dt, work: last(name, r).mean.work } };
  const bytes = gzipSync(pack(all, frames, ways), { level: 9 }); writeFileSync(`public/simulations/magnet-${name}.bin.gz`, bytes); console.log(name, (bytes.length / 1e6).toFixed(2), 'MB', rec.x.length, rec.y.length, rec.z.length, rec.times.length, 'moments', rec.quantities.map(q => `${q.name} ${q.low}–${q.high} ${q.unit}`).join(', '));
}
if (import.meta.main && job === 'check') {
  const of = (name: string) => { const r = report(name), { mean, change } = last(name, r); return { cells: r.cells, steps: r.steps, seconds: r.seconds, ...mean, ...(change !== undefined && { change }) }; }, grids = (form: string) => Object.fromEntries((['draft', 'medium', 'fine'] as const).map(g => [g, of(`${form}-${g}`)]));
  const units = [M0 * MOMENT ** 2 / R ** 4, M0 * MOMENT ** 2 / R ** 3], points: { name: string; speed: number; distance: number; measured: number[]; grid: number; exact: number; unit: number }[] = [];
  spots.forEach((s, k) => {
    const r = report(`spot-${k}`), e = pushOnBall({ radius: R, sigma: SIGMA, turns: s.turns, moment: MOMENT, at: s.at }), n = FINENESS.medium.steps, mean = (p: number) => r.probes[p].values.slice(-n).reduce((a, v) => a + v, 0) / n, add = (name: keyof typeof measured.measured, probe: number, want: number, unit: number) => points.push({ name, speed: s.turns, distance: distances[s.j] * R / mm, measured: measured.measured[name][s.i][s.j].map(v => v * unit), grid: Math.abs(mean(probe)), exact: Math.abs(want), unit });
    if (s.angle) { add('push away', 0, e.force[0], units[0]); add('push aside', 1, e.force[1], units[0]); add('torque beside', 5, e.torque[2], units[1]); } else { add('force along the axis', 2, e.force[2], units[0]); add('torque on the axis', 5, e.torque[2], units[1]); }
  });
  const miss = points.map(p => Math.abs(p.measured[0] / p.grid - 1)), worst = miss.indexOf(Math.max(...miss)), d = PLATE.values as Drive;
  /** Lines of the finest grid in mm. */ const lines = (report('plate') as Report & { planes: number[][] }).planes.map(l => l.map(v => +(v / mm).toFixed(2)));
  const all = { grid: lines, plate: { ...grids('plate'), finest: of('plate'), volume: of('plate-volume'), sweep: sweep(d) }, ball: { ...grids('ball'), finest: of('ball'), volume: of('ball-volume'), exact: exact(BALL.values as Drive), moment: moment(BALL.values as Drive) },
    speeds: SPEEDS.map(speed => { const { away, along, torque, heat, work } = of(`speed-${speed}`); return { speed, away, along, torque, heat, work }; }), twice: TWICE.map(speed => ({ speed, ...of(`steps-${speed}`) })),
    measured: { average: miss.reduce((s, v) => s + v, 0) / miss.length, worst: { ...points[worst], miss: miss[worst] }, second: miss.toSorted((a, b) => b - a)[1], formula: Math.max(...points.map(p => Math.abs(p.grid / p.exact - 1))), /** The copper ball of 2021 on the axis, in newtons. */ earlier: { source: 'pham-2021-magnetic-manipulation', push: .0773 }, points: points.map(({ unit: _, ...p }) => p) }, minutes: [...Object.keys(RUNS), ...spots.map((_, k) => `spot-${k}`)].reduce((s, n) => s + report(n).seconds, 0) / 60 };
  writeFileSync('public/simulations/magnet-problem.json', JSON.stringify(problemOf(RUNS.plate))); writeFileSync('src/data/spinning-magnet.json', JSON.stringify(all, (_, v) => typeof v === 'number' ? +v.toPrecision(5) : v, 1) + '\n'); console.log(JSON.stringify({ ...all, grid: undefined, measured: { ...all.measured, points: undefined } }, (_, v) => typeof v === 'number' ? +v.toPrecision(4) : v, 1));
}
