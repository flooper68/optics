/** The capacitor in its circuit: writes the problems for the solver and packs the results for the page and the film.
 *
 *   bun scripts/simulations/capacitor.ts problems <folder>   writes one problem for each run
 *   (cd core && cargo run --release --example sim -- <folder>/fine.json <folder>/fine.out.json <folder>/fine.bin)   for each of them
 *   bun scripts/simulations/capacitor.ts pack <folder>       writes the two recordings in public/simulations/
 *   bun scripts/simulations/capacitor.ts check <folder>      compares the runs with each other and with formulas: src/data/capacitor.json
 *
 * The runs take about 15 minutes on a computer with many cores that has nothing else to do. `fine` and `straight` store pictures in space. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
import { level, pack, type Arrows, type Bar, type Head, type Point, type Quantity } from '../../src/lib/field3d/recording';
const mm = 1e-3, LIGHT = 299792458, X = 25 * mm, Z = 10.5 * mm;
/** Places of the current probes: axis, x or z in mm, and the length of wire from the source. */
const PLACES: [axis: number, x: number, z: number][] = [[2, 25, 1.75], [2, 25, 4], [2, 25, 7], [2, 25, 9.2], [0, 23.5, 10.5], [0, 19, 10.5], [0, 14, 10.5], [0, 9, 10.5], [0, 4, 10.5], [0, 1.5, 10.5], [2, 0, 9.2], [2, 0, 7], [2, 0, 4], [2, 0, 2]];
const RADII = [1, 2, 3, 4, 5, 6, 7, 8, 9];
/** Directions of the magnetic probes on half a circle, in degrees. The other half is a mirror image. */
const ROUND = [15, 45, 75, 105, 135, 165], RING = 15 + PLACES.length;
interface Run { /** Cell size across the plates in mm. */ cell: number; /** Cells between the plates. */ gap: number; ohm: number; ns: number; rise?: number; at?: number; /** Distance of the open sides in mm. */ box?: number; /** Magnetic probes on circles between the plates. */ rings?: boolean; pictures?: boolean; /** The same plates on straight wires in a round can, so that nothing stands on one side. */ straight?: boolean }
export const RUNS: Record<string, Run> = {
  low: { cell: .5, gap: 5, ohm: 50, ns: 6 }, mid: { cell: .35, gap: 7, ohm: 50, ns: 6 }, fine: { cell: .25, gap: 10, ohm: 50, ns: 6, pictures: true },
  calmmid: { cell: .35, gap: 7, ohm: 260, ns: 4 }, calm: { cell: .25, gap: 10, ohm: 260, ns: 4 }, big: { cell: .5, gap: 5, ohm: 50, ns: 6, box: 36 }, slow: { cell: .35, gap: 7, ohm: 260, ns: 3.6, rise: 1.5e-9, at: 1.8e-9, rings: true }, straight: { cell: .35, gap: 7, ohm: 260, ns: 3.6, rise: 1.5e-9, at: 1.8e-9, straight: true, pictures: true },
};
/** Directions of the single magnetic probes between the plates on straight wires, in degrees. */
const RAYS = [0, 45, 90], CAN = 20 * mm;
const steps = (from: number, ...parts: [to: number, by: number][]) => { const out = [from]; for (const [to, by] of parts) while (out.at(-1)! < to - 1e-9) out.push(+(out.at(-1)! + by).toFixed(4)); return out; };
const pictures = () => ({ times: [...Array.from({ length: 200 }, (_, i) => (i + 1) * 2e-12), ...Array.from({ length: 224 }, (_, i) => 400e-12 + (i + 1) * 25e-12)], quantities: ['electric', 'magnetic'],
  x: steps(-20, [-11, .75], [11, .5], [24, .65], [26, .25], [36, .8]).map(v => v * mm), y: steps(.05, [1.2, .25], [11, .5], [18, .8]).map(v => v * mm), z: [.05, .25, .45, .6, .85, 1.2, 1.6, ...steps(2.1, [9.6, .5], [11.6, .25], [18.5, .8])].map(v => v * mm) });
/** The same loop after a long time, on the same grid: the method `still` knows no time, so it takes the final voltage and only the probes that it can read. */
export const rest = () => { const { space, metal, sources, probes } = problem(RUNS.fine); return { method: 'still', space: { ...space, sides: Array(6).fill('open') }, metal, sources, probes: probes.filter(p => 'voltage' in p || 'charge' in p) }; };
export function problem(run: Run) {
  const { cell, gap, ohm, ns, rise = 20e-12, at = 30e-12, box = 22, pictures: stored, rings } = run; if (run.straight) return straight(run);
  const h = cell * mm, b = box * mm, thin = h * .64, wire = (from: number[], to: number[]) => ({ wire: { from, to, radius: .5 * mm } }), voltage = (x: number) => ({ voltage: { axis: 2, from: [x, 0, .5 * mm], to: -.5 * mm } });
  return { method: 'waves', space: { from: [-b, -b, -b], to: [X + b - 8 * mm, b, b], cell: 1.6 * mm * Math.sqrt(cell / .4), growth: 1.2, fine: [[0, -10.4 * mm, 10.4 * mm, h], [0, X - .8 * mm, X + .8 * mm, thin], [1, -10.4 * mm, 0, h], [1, 0, 10.4 * mm, h], [1, -.8 * mm, .8 * mm, thin], [2, -.5 * mm, .5 * mm, mm / gap], [2, Z - .8 * mm, Z + .8 * mm, thin], [2, -Z - .8 * mm, -Z + .8 * mm, thin], [2, -mm, mm, .5 * mm]] },
    metal: [{ disc: { center: [0, 0, -.5 * mm], radius: 10 * mm } }, { disc: { center: [0, 0, .5 * mm], radius: 10 * mm } }, wire([0, 0, .5 * mm], [0, 0, Z]), wire([0, 0, -Z], [0, 0, -.5 * mm]), wire([0, 0, Z], [X, 0, Z]), wire([0, 0, -Z], [X, 0, -Z]), wire([X, 0, mm], [X, 0, Z]), wire([X, 0, -Z], [X, 0, -mm]), ...[[0, Z], [0, -Z], [X, Z], [X, -Z]].map(([x, z]) => ({ ball: { center: [x, 0, z], radius: .5 * mm } }))],
    sources: [{ circuit: { axis: 2, from: [X, 0, -mm], to: mm, half: .4 * mm, ohm, volt: { step: { value: 1, rise, at } } } }],
    probes: [voltage(0), voltage(-9 * mm), voltage(9 * mm), { source: { number: 0 } }, { current: { axis: 2, at: [0, 0, 5 * mm], half: [.9 * mm, .9 * mm] } }, { charge: { from: [-14 * mm, -14 * mm, .1 * mm], to: [14 * mm, 14 * mm, 3 * mm] } }, ...RADII.map(r => ({ field: { quantity: 'magnetic', axis: 0, at: [1e-6, r * mm, 1e-6] } })), ...PLACES.map(([axis, x, z]) => ({ current: { axis, at: [x * mm, 0, z * mm], half: [.9 * mm, .9 * mm] } })), ...(rings ? RADII.flatMap(r => ROUND.flatMap(g => [0, 1].map(axis => ({ field: { quantity: 'magnetic', axis, at: [r * mm * Math.cos(g * Math.PI / 180), r * mm * Math.sin(g * Math.PI / 180), 1e-6] } })))) : [])],
    duration: ns * 1e-9, every: 2, energy: 400, ...(stored && { frames: pictures() }) };
}
/** Two sources, one at each end, each with half the voltage and half the resistor, so that the lower half mirrors the upper one. */
function straight({ cell, gap, ohm, ns, rise, at }: Run) {
  const h = cell * mm, thin = h * .64, top = Z - 2 * mm, wire = (from: number, to: number) => ({ wire: { from: [0, 0, from], to: [0, 0, to], radius: .5 * mm } }), source = (from: number, to: number) => ({ circuit: { axis: 2, from: [0, 0, from], to, half: .4 * mm, ohm: ohm / 2, volt: { step: { value: -.5, rise, at } } } });
  return { method: 'waves', space: { from: [-CAN - mm, -CAN - mm, -Z], to: [CAN + mm, CAN + mm, Z], cell: 1.2 * mm, growth: 1.2, sides: Array(6).fill('metal'), fine: [0, 1].flatMap(a => [[a, -10.4 * mm, 0, h], [a, 0, 10.4 * mm, h], [a, -.8 * mm, .8 * mm, thin]]).concat([[2, -.5 * mm, .5 * mm, mm / gap], [2, -mm, mm, .5 * mm], [2, top, Z, .5 * mm], [2, -Z, -top, .5 * mm]]) },
    metal: [{ disc: { center: [0, 0, -.5 * mm], radius: 10 * mm } }, { disc: { center: [0, 0, .5 * mm], radius: 10 * mm } }, wire(.5 * mm, top), wire(-top, -.5 * mm), { outside: { center: [0, 0, 0], radius: CAN, height: 4 * Z } }], sources: [source(top, Z), source(-Z, -top)],
    probes: [{ voltage: { axis: 2, from: [0, 0, .5 * mm], to: -.5 * mm } }, { source: { number: 0 } }, ...RAYS.flatMap(g => RADII.flatMap(r => [0, 1].map(axis => ({ field: { quantity: 'magnetic', axis, at: [r * mm * Math.cos(g * Math.PI / 180), r * mm * Math.sin(g * Math.PI / 180), 0] } }))))],
    duration: ns * 1e-9, every: 2, energy: 400, frames: { times: Array.from({ length: 24 }, (_, i) => (i + 1) * 1.5e-10), quantities: ['electric', 'magnetic'], x: steps(-19.6, [-11, .7], [11, .5], [19.6, .7]).map(v => v * mm), y: steps(.05, [1.2, .25], [11, .5], [19.6, .7]).map(v => v * mm), z: [.05, .25, .45, .6, .85, 1.2, 1.6, ...steps(2.1, [10.4, .5])].map(v => v * mm) } };
}
interface Report { cells: number; steps: number; dt: number; seconds: number; times: number[]; probes: { values: number[] }[]; energy: [number, { given: number; stored: number; heat: number; left: number }][]; raster: number[][]; moments: number[]; planes?: number[][] }
export const report = (folder: string, name: string) => JSON.parse(readFileSync(`${folder}/${name}.out.json`, 'utf8')) as Report;
/** Value of a probe at a time, between two steps. */
export const at = (r: Report, probe: number, t: number) => { const dt = r.times[1] - r.times[0], u = Math.max(0, Math.min(r.times.length - 1.001, (t - r.times[0]) / dt)), i = Math.floor(u), v = r.probes[probe].values; return v[i] + (v[i + 1] - v[i]) * (u - i); };

const [job, folder] = process.argv.slice(2);
if (import.meta.main && job === 'problems') { mkdirSync(folder, { recursive: true }); for (const [name, run] of Object.entries(RUNS)) writeFileSync(`${folder}/${name}.json`, JSON.stringify(problem(run))); writeFileSync(`${folder}/rest.json`, JSON.stringify(rest())); }
const round = (v: number) => +v.toPrecision(4), inMm = (list: number[]) => list.map(v => round(v * 1e3));
/** Strength of the stored fields as steps of their colour scales, for the chosen moments. */
const frames = (folder: string, name: string, r: Report, scale: Quantity[], unit: number[], keep: number[]) => {
  const raw = readFileSync(`${folder}/${name}.bin`), all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), size = r.raster.reduce((a, l) => a * l.length, 1);
  return scale.map((q, k) => keep.map(m => { const out = new Uint8Array(size), base = (m * 2 + k) * size * 3; for (let i = 0; i < size; i++) out[i] = level(q, Math.hypot(all[base + 3 * i], all[base + 3 * i + 1], all[base + 3 * i + 2]) * unit[k]); return out; }));
};
/** Directions of the stored fields on a coarse raster. The structure is alike on both sides of y = 0, and the charge below z = 0 is the opposite of the charge above. */
const EVERY = 2, SIGNS: Arrows['mirror'] = [[[1, 1, 1], [1, -1, 1], [-1, -1, 1]], [[1, 1, 1], [-1, 1, -1], [1, 1, -1]]];
const ways = (folder: string, name: string, r: Report, keep: number[], x: number[], y: number[], z: number[]): { arrows: Arrows; ways: Int8Array[][] } => {
  const raw = readFileSync(`${folder}/${name}.bin`), all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), [nx, ny, nz] = r.raster.map(l => l.length), size = nx * ny * nz, near = (list: number[], v: number) => list.reduce((b, c, i) => Math.abs(c - v * mm) < Math.abs(list[b] - v * mm) ? i : b, 0), [X, Y, Z] = [x, y, z].map((l, a) => l.map(v => near(r.raster[a], v)));
  return { arrows: { ...Object.fromEntries([X, Y, Z].map((l, a) => ['xyz'[a], l.map(i => round(r.raster[a][i] * 1e3))])) as Pick<Arrows, 'x' | 'y' | 'z'>, every: EVERY, long: 2.1, mirror: SIGNS, tight: { cut: 'y', from: [-10, -10, -.5], to: [10, 10, .5], long: .85 } },
    ways: [0, 1].map(q => keep.filter((_, i) => i % EVERY === 0).map(m => Int8Array.from(Z.flatMap(k => Y.flatMap(j => X.flatMap(i => { const at = ((m * 2 + q) * size + i + nx * (j + ny * k)) * 3, v = [all[at], all[at + 1], all[at + 2]], l = Math.hypot(...v); return l ? v.map(c => Math.round(c / l * 127)) : [0, 0, 0]; })))))) };
};
const store = (name: string, head: Head, pictures: Uint8Array[][], turns: Int8Array[][]) => { mkdirSync('public/simulations', { recursive: true }); const bytes = gzipSync(pack(head, pictures, turns), { level: 9 }); writeFileSync(`public/simulations/${name}.bin.gz`, bytes); console.log(name, (bytes.length / 1e6).toFixed(2), 'MB', head.x.length, head.y.length, head.z.length, head.times.length, 'moments'); };
/** The plates are sheets without thickness. In pictures they are a little thicker, so that they can be seen from the side. */
const plates = (): Bar[] => [1, -1].map(s => ({ from: [0, 0, s * .5], to: [0, 0, s * .66], radius: 10 })), HALF = 9.5 + 25 + 10;
if (import.meta.main && job === 'pack') {
  const wanted = (name: string) => !process.argv[4] || process.argv[4] === name;
  if (wanted('fine')) { const r = report(folder, 'fine'), keep = r.moments.map((_, i) => i).filter(i => i % 2 === 1), scale: Quantity[] = [{ name: 'Electric field', unit: 'V/m', low: .3, high: 3000 }, { name: 'Magnetic field', unit: 'nT', low: .3 / LIGHT * 1e9, high: 3000 / LIGHT * 1e9 }];
    const early = Array.from({ length: 121 }, (_, i) => i * 4), late = Array.from({ length: 276 }, (_, i) => 500 + i * 20), times = [...early, ...late].filter(t => t <= r.times.at(-1)! * 1e12), curve = (probe: number, factor: number) => times.map(t => round(at(r, probe, t * 1e-12) * factor));
    // The charge runs up from the source, to the left along the top and down to the plate, so its direction changes sign twice.
    const along = PLACES.map(([axis, px], k) => curve(15 + k, axis === 2 && px === 25 ? 1e3 : -1e3)), places = PLACES.map(([axis, px, pz]) => round(axis === 0 ? 9.5 + 25 - px : px === 25 ? pz - 1 : 34.5 + 10.5 - pz)), rows = places.map((_, k) => k);
    const path = (s: number): Point[] => [[25, 0, s], [25, 0, s * 10.5], [0, 0, s * 10.5], [0, 0, s * .5]], bar = (from: Point, to: Point, round = false): Bar => ({ from, to, radius: .5, whole: 'y', ...(round && { round }) });
    const pointed = ways(folder, 'fine', r, keep, steps(-17.5, [32.5, 2.5]), [.05, 2.5, 5, 7.5, 10, 12.5, 15], [.05, .85, 2.25, 4.5, 6.75, 9, 11.8, 14.2, 16.6]);
    const side = { turn: -62, height: 24, far: 78 };
    store('capacitor', { title: 'A capacitor is switched on', x: inMm(r.raster[0]), y: inMm(r.raster[1]), z: inMm(r.raster[2]), mirror: [false, true, true], times: keep.map(m => round(r.moments[m] * 1e12)), quantities: scale,
      curves: { times, list: [{ name: 'Voltage between the plates', unit: 'V', values: curve(0, 1) }, { name: 'Current from the source', unit: 'mA', values: curve(3, 1e3) }, { name: 'Charge on the upper plate', unit: 'pC', values: curve(5, 1e12) }] },
      scene: { bars: [...plates(), ...[1, -1].flatMap(s => [bar([0, 0, s * .6], [0, 0, s * 10.5]), bar([0, 0, s * 10.5], [25, 0, s * 10.5], true), bar([25, 0, s], [25, 0, s * 10.5])])], sources: [{ at: [25, 0, 0], size: [1.5, 1.5, 2] }], along, full: 6, travel: 7,
        // In the lower half it runs from the plate to the source.
        flows: [{ path: path(1), places, rows }, { path: path(-1).reverse(), places: places.map(s => round(HALF - s)).reverse(), rows: [...rows].reverse() }] },
      // The first part of a nanosecond runs slower, because light crosses the picture in it.
      parts: [{ name: 'The wave', from: 0, to: 480, seconds: 16, step: 2 }, { name: 'Charging', from: 0, to: 5900, seconds: 20, step: 20 }],
      looks: [{ name: 'Side', cut: 'y', at: 0, range: [-12, 12], target: [9, 0, 0], ...side }, { name: 'Top', cut: 'z', at: 0, range: [-10, 12], target: [6, 0, 0], turn: -70, height: 52, far: 74 }, { name: 'Whole', cut: 'y', at: -18, target: [9, 0, 0], ...side }], arrows: pointed.arrows, run: { cells: r.cells, steps: r.steps, step: r.dt, ohm: 50 } }, frames(folder, 'fine', r, scale, [1, 1e9], keep), pointed.ways); }
  if (wanted('straight')) { const r = report(folder, 'straight'), keep = r.moments.map((_, i) => i), scale: Quantity[] = [{ name: 'Electric field', unit: 'V/m', low: 0, high: 1000, even: true }, { name: 'Magnetic field', unit: 'nT', low: 0, high: 30, even: true }], times = Array.from({ length: 180 }, (_, i) => i * 20).filter(t => t <= r.times.at(-1)! * 1e12), curve = (probe: number, factor: number) => times.map(t => round(at(r, probe, t * 1e-12) * factor)), wire = (s: number): Bar => ({ from: [0, 0, s * .6], to: [0, 0, s * 8.5], radius: .5, whole: 'y' });
    const pointed = ways(folder, 'straight', r, keep, steps(-17.5, [17.5, 2.5]), [.05, 2.5, 5, 7.5, 10, 12.5, 15, 17.5], [.05, .85, 2.25, 4.5, 6.75, 9]);
    store('capacitor-straight', { title: 'The same plates on straight wires', x: inMm(r.raster[0]), y: inMm(r.raster[1]), z: inMm(r.raster[2]), mirror: [false, true, true], times: keep.map(m => round(r.moments[m] * 1e12)), quantities: scale,
      curves: { times, list: [{ name: 'Voltage between the plates', unit: 'V', values: curve(0, 1) }, { name: 'Current in the wires', unit: 'mA', values: curve(1, -1e3) }] },
      scene: { bars: [...plates(), wire(1), wire(-1), { from: [0, 0, -10.5], to: [0, 0, 10.5], radius: 20, shell: true }], sources: [1, -1].map(s => ({ at: [0, 0, s * 9.5] as Point, size: [1.5, 1.5, 2] as Point })), along: [curve(1, -1e3)], full: 1.2, travel: 14, flows: [[8.5, .5], [-.5, -8.5]].map(([a, b]) => ({ path: [[0, 0, a], [0, 0, b]] as Point[], places: [0, 8], rows: [0, 0] })) },
      parts: [{ name: 'Slow charging', from: 0, to: 3580, seconds: 14, step: 20 }], looks: [{ name: 'Top', cut: 'z', at: 0, range: [-8, 8], target: [0, 0, 0], turn: -70, height: 50, far: 62 }, { name: 'Side', cut: 'y', at: 0, range: [-12, 12], target: [0, 0, 0], turn: -66, height: 20, far: 62 }], arrows: pointed.arrows, run: { cells: r.cells, steps: r.steps, step: r.dt, ohm: 260 } }, frames(folder, 'straight', r, scale, [1, 1e9], keep), pointed.ways); }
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
