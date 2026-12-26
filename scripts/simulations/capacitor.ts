/** The capacitor in its circuit: writes the problems for the solver and packs the results for the page and the film.
 *
 *   bun scripts/simulations/capacitor.ts problems <folder>   writes one problem for each run
 *   (cd core && cargo run --release --example sim -- <folder>/fine.json <folder>/fine.out.json <folder>/fine.bin)   for each of them
 *   bun scripts/simulations/capacitor.ts pack <folder>       writes the two recordings in public/simulations/
 *   bun scripts/simulations/capacitor.ts check <folder>      compares the runs with each other and with formulas: src/data/capacitor.json
 *
 * The runs take about 15 minutes on a computer with many cores that has nothing else to do. `fine` and `straight` store pictures in space. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
import { pack, type Arrows, type Head, type Quantity } from '../../src/lib/field3d/recording';
import { E0, LOOP, M0, mm, PROBE, RAYS, ROUND, STRAIGHT, looks, places, problem as circuit, radii, rest as atRest, scales, scene, signs, steps, type Circuit, type Grid } from '../../src/lib/space/circuit'; import { SIGNS, directions, nearest, strengths } from '../../src/lib/space/pictures';
interface Run extends Grid { circuit: Circuit; straight?: boolean; rings?: boolean; pictures?: boolean }
const loop = (cell: number, across: number, change: Partial<Circuit> = {}, more: Partial<Run> = {}): Run => ({ cell, across, circuit: { ...LOOP, ...change }, ...more }), calmly = { ohm: 260, time: 4 }, slowly = { ohm: 260, time: 3.6, rise: 1500, at: 1800 };
export const RUNS: Record<string, Run> = {
  low: loop(.5, 5), mid: loop(.35, 7), fine: loop(.25, 10, {}, { pictures: true }), calmmid: loop(.35, 7, calmly), calm: loop(.25, 10, calmly), big: loop(.5, 5, { room: 25.5 }), slow: loop(.35, 7, slowly, { rings: true }), straight: { cell: .35, across: 7, circuit: STRAIGHT, straight: true, pictures: true },
};
const RADII = radii(LOOP), PLACES = places(LOOP), RING = PROBE.rings;
const pictures = (straight = false) => straight ? Array.from({ length: 24 }, (_, i) => (i + 1) * 1.5e-10) : [...Array.from({ length: 200 }, (_, i) => (i + 1) * 2e-12), ...Array.from({ length: 224 }, (_, i) => 400e-12 + (i + 1) * 25e-12)];
export const problem = (r: Run) => circuit(r.circuit, !!r.straight, r, { rings: r.rings, ...(r.pictures && { moments: pictures(r.straight) }) });
export const rest = () => atRest(LOOP, false, RUNS.fine);
interface Report { cells: number; steps: number; dt: number; seconds: number; times: number[]; probes: { values: number[] }[]; energy: [number, { given: number; stored: number; heat: number; left: number }][]; raster: number[][]; moments: number[]; planes?: number[][] }
export const report = (folder: string, name: string) => JSON.parse(readFileSync(`${folder}/${name}.out.json`, 'utf8')) as Report;
/** Value of a probe at a time, between two steps. */
export const at = (r: Report, probe: number, t: number) => { const dt = r.times[1] - r.times[0], u = Math.max(0, Math.min(r.times.length - 1.001, (t - r.times[0]) / dt)), i = Math.floor(u), v = r.probes[probe].values; return v[i] + (v[i + 1] - v[i]) * (u - i); };

const [job, folder] = process.argv.slice(2);
if (import.meta.main && job === 'problems') { mkdirSync(folder, { recursive: true }); for (const [name, run] of Object.entries(RUNS)) writeFileSync(`${folder}/${name}.json`, JSON.stringify(problem(run))); writeFileSync(`${folder}/rest.json`, JSON.stringify(rest())); }
const round = (v: number) => +v.toPrecision(4), inMm = (list: number[]) => list.map(v => round(v * 1e3)), EVERY = 2;
if (import.meta.main && job === 'pack') for (const name of ['fine', 'straight']) if (!process.argv[4] || process.argv[4] === name) {
  const straight = name === 'straight', c = RUNS[name].circuit, r = report(folder, name), keep = r.moments.map((_, i) => i).filter(i => straight || i % 2 === 1), quantities: Quantity[] = scales(c, straight), last = r.times.at(-1)! * 1e12;
  const times = (straight ? Array.from({ length: 180 }, (_, i) => i * 20) : [...Array.from({ length: 121 }, (_, i) => i * 4), ...Array.from({ length: 276 }, (_, i) => 500 + i * 20)]).filter(t => t <= last), curve = (probe: number, factor: number) => times.map(t => round(at(r, probe, t * 1e-12) * factor));
  const raw = readFileSync(`${folder}/${name}.bin`), all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), sizes = r.raster.map(l => l.length), size = sizes.reduce((a, n) => a * n, 1), from = (m: number, q: number) => (m * 2 + q) * size * 3;
  // Coarse places of the arrows. They were chosen by eye for these two pictures.
  const wanted = straight ? [steps(-17.5, [17.5, 2.5]), [.05, 2.5, 5, 7.5, 10, 12.5, 15, 17.5], [.05, .85, 2.25, 4.5, 6.75, 9]] : [steps(-17.5, [32.5, 2.5]), [.05, 2.5, 5, 7.5, 10, 12.5, 15], [.05, .85, 2.25, 4.5, 6.75, 9, 11.8, 14.2, 16.6]], coarse = nearest(r.raster, wanted.map(l => l.map(v => v * mm)));
  const arrows: Arrows = { ...Object.fromEntries(coarse.map((l, a) => ['xyz'[a], l.map(i => round(r.raster[a][i] * 1e3))])) as Pick<Arrows, 'x' | 'y' | 'z'>, every: EVERY, long: 2.1, mirror: SIGNS, tight: { cut: 'y', from: [-10, -10, -.5], to: [10, 10, .5], long: .85 } };
  const head: Head = { title: straight ? 'The same plates on straight wires' : 'A capacitor is switched on', x: inMm(r.raster[0]), y: inMm(r.raster[1]), z: inMm(r.raster[2]), mirror: [false, true, true], times: keep.map(m => round(r.moments[m] * 1e12)), quantities,
    curves: { times, list: straight ? [{ name: 'Voltage between the plates', unit: 'V', values: curve(0, 1) }, { name: 'Current in the wires', unit: 'mA', values: curve(1, -1e3) }] : [{ name: 'Voltage between the plates', unit: 'V', values: curve(PROBE.middle, 1) }, { name: 'Current from the source', unit: 'mA', values: curve(PROBE.source, 1e3) }, { name: 'Charge on the upper plate', unit: 'pC', values: curve(PROBE.charge, 1e12) }] },
    scene: { ...scene(c, straight), ...(straight && { full: 1.2 }), along: straight ? [curve(1, -1e3)] : signs(c).map((s, k) => curve(PROBE.places + k, s)) },
    parts: straight ? [{ name: 'Slow charging', from: 0, to: 3580, seconds: 14, step: 20 }] : [{ name: 'The wave', from: 0, to: 480, seconds: 16, step: 2 }, { name: 'Charging', from: 0, to: 5900, seconds: 20, step: 20 }], looks: looks(c, straight), arrows, run: { cells: r.cells, steps: r.steps, step: r.dt, ohm: c.ohm } };
  const bytes = gzipSync(pack(head, quantities.map((q, k) => keep.map(m => strengths(all, from(m, k), size, q, k ? 1e9 : 1))), [0, 1].map(k => keep.filter((_, i) => i % EVERY === 0).map(m => directions(all, from(m, k), sizes, coarse)))), { level: 9 }), file = `public/simulations/${straight ? 'capacitor-straight' : 'capacitor'}.bin.gz`;
  mkdirSync('public/simulations', { recursive: true }); writeFileSync(process.argv[5] ? `${process.argv[5]}/${name}.gz` : file, bytes); console.log(name, (bytes.length / 1e6).toFixed(2), 'MB', head.x.length, head.y.length, head.z.length, head.times.length, 'moments');
}

/** Largest difference of a probe between two runs. */
const apart = (a: Report, b: Report, probe: number, to: number) => { let worst = 0; for (let t = 1e-11; t < to; t += 2e-12) worst = Math.max(worst, Math.abs(at(a, probe, t) - at(b, probe, t))); return worst; };
/** Highest and lowest points of a curve after `from`, the first one a high point. */
const turns = (r: Report, probe: number, from: number, count: number) => { const v = r.probes[probe].values, out: [time: number, value: number][] = []; let k = r.times.findIndex(t => t >= from), sign = 1; for (; out.length < count; sign = -sign) { let best = k; for (let i = k; i < v.length && r.times[i] < r.times[k] + 1.9e-9; i++) if (sign * v[i] > sign * v[best]) best = i; out.push([r.times[best], v[best]]); k = best; } return out; };
if (import.meta.main && job === 'check') {
  const run = (name: string) => report(folder, name), fine = run('fine'), mid = run('mid'), low = run('low'), big = run('big'), calm = run('calm'), calmmid = run('calmmid'), slow = run('slow'), line = run('straight'), still = run('rest'), E0 = 8.8541878128e-12, M0 = 1.25663706212e-6;
  // The simple circuit: inductance of a rectangular loop of round wire with the current on its surface, and the capacitance of the bare plates.
  const w = 25e-3, h = 21e-3, a = .5e-3, d = Math.hypot(w, h), L = M0 / Math.PI * (-2 * (w + h) + 2 * d - h * Math.log((h + d) / w) - w * Math.log((w + d) / h) + h * Math.log(2 * h / a) + w * Math.log(2 * w / a)), C = 3.27006e-12, decay = 50 / 2 / L, turn = Math.sqrt(1 / (L * C) - decay ** 2);
  const simple = { henry: L, farad: C, period: 2 * Math.PI / turn, decay: 1 / decay, peak: 1 + Math.exp(-decay * Math.PI / turn) };
  const swing = (r: Report) => { const [p, q, s] = turns(r, 0, 5e-10, 3), period = s[0] - p[0]; return { peak: p[1], at: p[0], low: q[1], period, decay: period / Math.log((p[1] - 1) / (s[1] - 1)) }; };
  // Slow charging on straight wires: the field at single points between the plates against the rate at which the voltage grows, in tesla per metre.
  const t0 = 1.5e-9, t1 = 2.1e-9, mean = (r: Report, probe: number) => { let s = 0; for (let i = 0; i < 600; i++) s += at(r, probe, t0 + (t1 - t0) * (i + .5) / 600); return s / 600; }, rate = (r: Report) => (at(r, 0, t1) - at(r, 0, t0)) / (t1 - t0) / 1e-3, maxwell = (r: Report) => M0 * E0 * rate(r) / 2;
  // Around the axis, divided by the distance. The current runs against the z axis, so the sign is turned.
  const turning = (r: Report, first: number, radius: number, g: number) => { const [x, y] = [radius * mm * Math.cos(g * Math.PI / 180), radius * mm * Math.sin(g * Math.PI / 180)]; return (mean(r, first) * y - mean(r, first + 1) * x) / (x * x + y * y); };
  const spots = RADII.map((r, k) => ({ r, slopes: RAYS.map((g, n) => turning(line, 2 + (n * RADII.length + k) * 2, r, g)) }));
  // In the loop, the wire hangs on one side and adds a field of its own, which differs with the direction and cancels in the mean around a circle.
  const loop = RADII.map((r, k) => { const list = ROUND.map((g, n) => turning(slow, RING + (k * ROUND.length + n) * 2, r, g)); return { r, mean: list.reduce((s, v) => s + v, 0) / list.length, low: Math.min(...list), high: Math.max(...list) }; }), amps = -mean(line, 1);
  const missing = (r: Report) => Math.max(...r.energy.filter(e => e[1].given > .01 * r.energy.at(-1)![1].given).map(([, e]) => Math.abs((e.given - e.stored - e.heat - e.left) / e.given)));
  const moments = [...Array.from({ length: 50 }, (_, i) => i * 1e-11), ...Array.from({ length: 110 }, (_, i) => 5e-10 + i * 5e-11)].filter(t => t < 5.96e-9);
  const all = { /** All runs together. */ minutes: [fine, mid, low, big, calm, calmmid, slow, line, still].reduce((s, r) => s + r.seconds, 0) / 60, /** The same loop with other methods and grids. Charge on the upper plate for each volt between the plates, in pC. */ compare: { rest: { cells: still.cells, seconds: still.seconds, charge: still.probes.at(-1)!.values[0] / still.probes[0].values[0] * 1e12 }, waves: [low, mid, fine].map(r => ({ cells: r.cells, seconds: r.seconds, step: r.dt, steps: r.steps, ...swing(r), charge: at(r, 5, 5.98e-9) / at(r, 0, 5.98e-9) * 1e12 })) }, /** Lines of the finest grid in mm, without the layers at the open sides. */ grid: still.planes!.map(l => l.slice(10, -10).map(v => +(v * 1e3).toFixed(3))), /** Cells of every run. */ cells: Object.fromEntries(Object.entries({ fine, mid, low, big, calm, calmmid, slow, line, still }).map(([k, r]) => [k, r.cells])), fine: { cells: fine.cells, steps: fine.steps, step: fine.dt, minutes: fine.seconds / 60 }, grids: { middle: apart(fine, mid, 0, 5.98e-9), edge: apart(fine, mid, 1, 5.98e-9), coarser: apart(mid, low, 0, 5.98e-9), calm: apart(calm, calmmid, 0, 3.98e-9) }, box: apart(low, big, 0, 5.98e-9), energy: { missing: Math.max(...[fine, mid, low, big, calm, calmmid, slow, line].map(missing)), left: fine.energy.at(-1)![1].left / fine.energy.at(-1)![1].given }, simple, swing: swing(fine), calm: { highest: Math.max(...calm.probes[0].values), end: at(calm, 0, 3.98e-9) }, slow: { amps, rate: rate(line), maxwell: maxwell(line), textbook: M0 * amps / (2 * Math.PI * 1e-4), spots, loop: { maxwell: maxwell(slow), circles: loop } }, curves: { /** Nanoseconds. */ times: moments.map(t => +(t * 1e9).toFixed(3)), ringing: moments.map(t => at(fine, 0, t)), calm: moments.filter(t => t < 3.97e-9).map(t => at(calm, 0, t)), far: moments.filter(t => t < 1e-9).map(t => at(fine, 1, t)) }, first: { edge: fine.times[fine.probes[2].values.findIndex(v => Math.abs(v) > .001)], far: fine.times[fine.probes[1].values.findIndex(v => Math.abs(v) > .001)] } };
  writeFileSync('public/simulations/capacitor-problem.json', JSON.stringify(problem(RUNS.fine)));
  writeFileSync('src/data/capacitor.json', JSON.stringify(all, (_, v) => typeof v === 'number' ? +v.toPrecision(6) : v, 1) + '\n'); console.log(JSON.stringify({ ...all, curves: undefined }, (_, v) => typeof v === 'number' ? +v.toPrecision(4) : v, 1));
}
