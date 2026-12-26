/** Two round plates in a circuit: in a loop of wire, or on straight wires in a round metal can. From a few values in mm, ohm, volt and ps
 * come the problem for the solver, the drawing, and the formula of the simple circuit. The app and scripts/simulations/capacitor.ts share it. */
import type { Bar, Flow, Look, Part, Point, Quantity, Scene } from '../field3d/recording';

export const mm = 1e-3, LIGHT = 299792458, E0 = 8.8541878128e-12, M0 = 1.25663706212e-6;
export interface Circuit {
  /** Plates: radius and distance. */ radius: number; gap: number; /** Loop, measured at the middle of the wire. */ width: number; height: number; /** Radius of the wire. */ wire: number; /** Radius of the can. */ can: number;
  volt: number; ohm: number; /** Time in which the switch closes, and the moment at which it is half closed, in ps. */ rise: number; at: number;
  /** Time that is followed, in ns. */ time: number; /** Free space around everything. */ room: number;
}
export const LOOP: Circuit = { radius: 10, gap: 1, width: 25, height: 21, wire: .5, can: 20, volt: 1, ohm: 50, rise: 20, at: 30, time: 6, room: 11.5 };
export const STRAIGHT: Circuit = { ...LOOP, ohm: 260, rise: 1500, at: 1800, time: 3.6 };
/** Size of a cell along the plates in mm, and the number of cells from plate to plate. */
export interface Grid { cell: number; across: number }
export interface Wanted { /** Moments in seconds at which the fields are kept. */ moments?: number[]; /** Magnetic probes on circles between the plates. */ rings?: boolean; every?: number }

const neat = (v: number) => +v.toFixed(4), round = (v: number) => +v.toPrecision(4);
export const steps = (from: number, ...parts: [to: number, by: number][]) => { const out = [from]; for (const [to, by] of parts) while (out.at(-1)! < to - 1e-9) out.push(neat(out.at(-1)! + by)); return out; };
const TENTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
/** Distances from the middle at which the magnetic field between the plates is read. */
export const radii = (c: Circuit) => TENTHS.map(k => neat(k * c.radius / 10));
/** Directions of the magnetic probes on half a circle, in degrees. The other half is a mirror image. */
export const ROUND = [15, 45, 75, 105, 135, 165], RAYS = [0, 45, 90];
/** Where the current in the upper half of the loop is read: axis, x and z in mm, from the source to the plate. */
export const places = ({ width: X, height, gap }: Circuit): [axis: number, x: number, z: number][] => { const Z = height / 2; return [
  ...[.75, 3, 6, 8.2].map((t): [number, number, number] => [2, X, neat(1 + t * (Z - 1) / 9.5)]), ...[23.5, 19, 14, 9, 4, 1.5].map((x): [number, number, number] => [0, neat(x * X / 25), Z]), ...[8.7, 6.5, 3.5, 1.5].map((t): [number, number, number] => [2, 0, neat(gap / 2 + t * (Z - gap / 2) / 10)])]; };
/** Numbers of the probes of the loop. */
export const PROBE = { middle: 0, near: 1, far: 2, source: 3, plate: 4, charge: 5, magnetic: 6, places: 15, rings: 29 };
const spot = (r: number, degrees: number, z: number) => [r * mm * Math.cos(degrees * Math.PI / 180), r * mm * Math.sin(degrees * Math.PI / 180), z];

/** Places in mm at which the fields are kept. Behind y = 0 and below z = 0 they are mirror images. */
export function raster(c: Circuit, straight: boolean) {
  const { radius: R, gap, width: X, height, can } = c, Z = height / 2, g = gap / 2;
  const across = [.1, .5, .9].map(k => neat(k * g)).concat([.1, .35, .7, 1.1].map(v => neat(g + v)));
  if (straight) return { x: steps(-(can - .4), [-(R + 1), .7], [R + 1, .5], [can - .4, .7]), y: steps(.05, [1.2, .25], [R + 1, .5], [can - .4, .7]), z: [...across, ...steps(neat(g + 1.6), [Z - .1, .5])] };
  const b = Math.max(R, Z) + c.room;
  return { x: steps(-(R + 10), [-(R + 1), .75], [R + 1, .5], [X - 1, .65], [X + 1, .25], [X + 11, .8]).filter(v => v > -b && v < X + b - 8), y: steps(.05, [1.2, .25], [R + 1, .5], [R + 8, .8]).filter(v => v < b), z: [...across, ...steps(neat(g + 1.6), [Z - .9, .5], [Z + 1.1, .25], [Z + 8, .8])].filter(v => v < b) };
}
/** Coarse places for the arrows, in mm. */
export function arrows(c: Circuit, straight: boolean): Record<'x' | 'y' | 'z', number[]> {
  const { radius: R, gap, width: X, height } = c, Z = height / 2, g = gap / 2, rows = Math.max(2, Math.round((Z - 1.5 - g - 1.75) / 2.25) + 1), inner = Array.from({ length: rows }, (_, i) => neat(g + 1.75 + i * (Z - 1.5 - g - 1.75) / (rows - 1)));
  return straight ? { x: steps(-(c.can - 2.5), [c.can - 2.5, 2.5]), y: [.05, ...steps(2.5, [c.can - 2.5, 2.5])], z: [.1 * g, neat(g + .35), ...inner] } : { x: steps(-(R + 7.5), [X + 7.5, 2.5]), y: [.05, ...steps(2.5, [R + 5, 2.5])], z: [.1 * g, neat(g + .35), ...inner, ...[1.3, 3.7, 6.1].map(v => neat(Z + v))] };
}

/** The problem of the solver, in SI units. */
export function problem(c: Circuit, straight: boolean, grid: Grid, wanted: Wanted = {}) {
  const { radius: R, gap, wire: a, ohm, can } = c, Z = c.height / 2 * mm, g = gap / 2 * mm, h = grid.cell * mm, thin = h * .64, near = a + .3, edge = (R + .4) * mm, rise = +(c.rise * 1e-12).toPrecision(12), at = +(c.at * 1e-12).toPrecision(12), duration = c.time * 1e-9, every = wanted.every ?? 2;
  const wire = (from: number[], to: number[]) => ({ wire: { from, to, radius: a * mm } }), field = (axis: number, at: number[]) => ({ field: { quantity: 'magnetic', axis, at } }), plates = [-g, g].map(z => ({ disc: { center: [0, 0, z], radius: R * mm } }));
  const list = raster(c, straight), frames = wanted.moments && { frames: { times: wanted.moments, quantities: ['electric', 'magnetic'], x: list.x.map(v => v * mm), y: list.y.map(v => v * mm), z: list.z.map(v => v * mm) } };
  if (straight) {
    const top = Z - 2 * mm, source = (from: number, to: number) => ({ circuit: { axis: 2, from: [0, 0, from], to, half: .8 * a * mm, ohm: ohm / 2, volt: { step: { value: -c.volt / 2, rise, at } } } });
    // Two sources, one at each end, each with half the voltage and half the resistor, so that the lower half mirrors the upper one.
    return { method: 'waves', space: { from: [-(can * mm) - mm, -(can * mm) - mm, -Z], to: [can * mm + mm, can * mm + mm, Z], cell: 1.2 * mm, growth: 1.2, sides: Array(6).fill('metal'), fine: [0, 1].flatMap(k => [[k, -edge, 0, h], [k, 0, edge, h], [k, -near * mm, near * mm, thin]]).concat([[2, -g, g, gap * mm / grid.across], [2, -g - .5 * mm, g + .5 * mm, .5 * mm], [2, top, Z, .5 * mm], [2, -Z, -top, .5 * mm]]) },
      metal: [...plates, wire([0, 0, g], [0, 0, top]), wire([0, 0, -top], [0, 0, -g]), { outside: { center: [0, 0, 0], radius: can * mm, height: 4 * Z } }], sources: [source(top, Z), source(-Z, -top)],
      probes: [{ voltage: { axis: 2, from: [0, 0, g], to: -g } }, { source: { number: 0 } }, ...RAYS.flatMap(d => radii(c).flatMap(r => [0, 1].map(axis => field(axis, spot(r, d, 0)))))], duration, every, energy: 400, ...frames };
  }
  const X = c.width * mm, b = (Math.max(R, c.height / 2) + c.room) * mm, voltage = (x: number) => ({ voltage: { axis: 2, from: [x, 0, g], to: -g } }), half = [(a + .4) * mm, (a + .4) * mm];
  return { method: 'waves', space: { from: [-b, -b, -b], to: [X + b - 8 * mm, b, b], cell: 1.6 * mm * Math.sqrt(grid.cell / .4), growth: 1.2, fine: [[0, -edge, edge, h], [0, X - near * mm, X + near * mm, thin], [1, -edge, 0, h], [1, 0, edge, h], [1, -near * mm, near * mm, thin], [2, -g, g, gap * mm / grid.across], [2, Z - near * mm, Z + near * mm, thin], [2, -Z - near * mm, -Z + near * mm, thin], [2, -mm, mm, .5 * mm]] },
    metal: [...plates, wire([0, 0, g], [0, 0, Z]), wire([0, 0, -Z], [0, 0, -g]), wire([0, 0, Z], [X, 0, Z]), wire([0, 0, -Z], [X, 0, -Z]), wire([X, 0, mm], [X, 0, Z]), wire([X, 0, -Z], [X, 0, -mm]), ...[[0, Z], [0, -Z], [X, Z], [X, -Z]].map(([x, z]) => ({ ball: { center: [x, 0, z], radius: a * mm } }))],
    sources: [{ circuit: { axis: 2, from: [X, 0, -mm], to: mm, half: .8 * a * mm, ohm, volt: { step: { value: c.volt, rise, at } } } }],
    probes: [voltage(0), voltage(-(R - 1) * mm), voltage((R - 1) * mm), { source: { number: 0 } }, { current: { axis: 2, at: [0, 0, neat((c.height / 2 - gap / 2) / 2) * mm], half } }, { charge: { from: [-(R + 4) * mm, -(R + 4) * mm, neat(gap / 10) * mm], to: [(R + 4) * mm, (R + 4) * mm, neat(gap / 2 + 2.5) * mm] } }, ...radii(c).map(r => field(0, [1e-6, r * mm, 1e-6])), ...places(c).map(([axis, x, z]) => ({ current: { axis, at: [x * mm, 0, z * mm], half } })), ...(wanted.rings ? radii(c).flatMap(r => ROUND.flatMap(d => [0, 1].map(axis => field(axis, spot(r, d, 1e-6))))) : [])],
    duration, every, energy: 400, ...frames };
}
/** The same after a long time: the method `still` knows no time, so it takes the final voltage and only the probes that it can read. */
export function rest(c: Circuit, straight: boolean, grid: Grid, wanted: Wanted = {}) { const { space, metal, sources, probes, frames } = problem(c, straight, grid, wanted) as ReturnType<typeof problem> & { frames?: object }; return { method: 'still', space: { ...space, ...(!straight && { sides: Array(6).fill('open') }) }, metal, sources, probes: probes.filter(p => 'voltage' in p || 'charge' in p), ...(frames && { frames }) }; }

/** What is wrong with the values, in words. */
export function faults(c: Circuit, straight: boolean): string[] {
  const out: string[] = [], Z = c.height / 2;
  if (Z < c.gap / 2 + 5) out.push('The wires are too short. Make the circuit higher or bring the plates closer together.');
  if (!straight && c.width < c.radius + 4) out.push('The source touches the plates. Make the loop wider or the plates smaller.');
  if (straight && c.can < c.radius + 5) out.push('The can is too narrow for these plates.');
  if (c.wire > c.radius / 4) out.push('The wire is too thick for these plates.');
  if (c.at < c.rise) out.push('The switch would already be closing at the start. Let it close later or faster.');
  if (c.time * 1000 < c.at * 1.2) out.push('The time ends before the switch has closed.');
  return out;
}

/** The drawing: metal, sources, and the lines on which the charge runs. `along` is filled with the current in mA. */
export function scene(c: Circuit, straight: boolean): Omit<Scene, 'along'> {
  const { gap, radius, wire: a, width: X } = c, Z = c.height / 2, g = gap / 2, full = round(300 * c.volt / c.ohm), travel = straight ? 14 : Math.min(20, round(42 / full));
  // The plates are sheets without thickness. In pictures they are a little thicker, so that they can be seen from the side.
  const plates: Bar[] = [1, -1].map(s => ({ from: [0, 0, s * g], to: [0, 0, s * neat(g + .16)], radius })), bar = (from: Point, to: Point, corner = false): Bar => ({ from, to, radius: a, whole: 'y', ...(corner && { round: true }) }), size: Point = [3 * a, 3 * a, 2];
  if (straight) return { bars: [...plates, ...[1, -1].map(s => bar([0, 0, s * neat(g + .1)], [0, 0, s * (Z - 2)])), { from: [0, 0, -Z], to: [0, 0, Z], radius: c.can, shell: true }], sources: [1, -1].map(s => ({ at: [0, 0, s * (Z - 1)] as Point, size })), full, travel, flows: [[Z - 2, g], [-g, -(Z - 2)]].map(([p, q]) => ({ path: [[0, 0, p], [0, 0, q]] as Point[], places: [0, neat(p - q)], rows: [0, 0] })) };
  const path = (s: number): Point[] => [[X, 0, s], [X, 0, s * Z], [0, 0, s * Z], [0, 0, s * g]], whole = Z - 1 + X + Z - g, where = places(c), at = where.map(([axis, x, z]) => round(axis === 0 ? Z - 1 + X - x : x === X ? z - 1 : Z - 1 + X + Z - z)), rows = at.map((_, k) => k);
  // In the lower half it runs from the plate to the source.
  const flows: Flow[] = [{ path: path(1), places: at, rows }, { path: path(-1).reverse(), places: at.map(s => round(whole - s)).reverse(), rows: [...rows].reverse() }];
  return { bars: [...plates, ...[1, -1].flatMap(s => [bar([0, 0, s * neat(g + .1)], [0, 0, s * Z]), bar([0, 0, s * Z], [X, 0, s * Z], true), bar([X, 0, s], [X, 0, s * Z])])], sources: [{ at: [X, 0, 0], size }], flows, full, travel };
}
/** Factor from amperes to the drawn current in mA for each place: the charge runs up from the source, along the top and down to the plate. */
export const signs = (c: Circuit) => places(c).map(([axis, x]) => axis === 2 && x === c.width ? 1e3 : -1e3);
export function looks(c: Circuit, straight: boolean): Look[] {
  const { radius: R, width: X } = c, Z = c.height / 2, k = straight ? Math.max(c.can / 20, Z / 10.5) : Math.max(X + R, 1.6 * c.height) / 35, far = (v: number) => neat(v * Math.max(.55, k)), side = { turn: -62, height: 24, far: far(78) }, low: Point = [neat(.36 * X), 0, 0];
  if (straight) return [{ name: 'Top', cut: 'z', at: 0, range: [-8, 8].map(v => neat(v * Z / 10.5)) as [number, number], target: [0, 0, 0], turn: -70, height: 50, far: far(62) }, { name: 'Side', cut: 'y', at: 0, range: [-(R + 2), R + 2], target: [0, 0, 0], turn: -66, height: 20, far: far(62) }];
  return [{ name: 'Side', cut: 'y', at: 0, range: [-(R + 2), R + 2], target: low, ...side }, { name: 'Top', cut: 'z', at: 0, range: [-(Z - .5), Z + 1.5], target: [neat(.24 * X), 0, 0], turn: -70, height: 52, far: far(74) }, { name: 'Whole', cut: 'y', at: -(R + 8), target: low, ...side }];
}
/** Colour scales. In the loop they grow in equal factors, because the wave is much weaker than the field at the end. */
export function scales(c: Circuit, straight: boolean): Quantity[] {
  const high = straight ? round(1000 * c.volt / c.gap) : round(3000 * c.volt / c.gap), low = straight ? 0 : high / 1e4, name = { e: 'Electric field', m: 'Magnetic field' };
  return straight ? [{ name: name.e, unit: 'V/m', low, high, even: true }, { name: name.m, unit: 'nT', low, high: round(30 * c.volt / c.gap * c.radius / 10 * Math.min(6, 1500 / Math.max(c.rise, c.ohm * 1.4))), even: true }] : [{ name: name.e, unit: 'V/m', low, high }, { name: name.m, unit: 'nT', low: low / LIGHT * 1e9, high: high / LIGHT * 1e9 }];
}
/** Moments in ps at which the app keeps the fields, and the parts of the time to play. The first part runs slower, because light crosses the picture in it. */
export function moments(c: Circuit, straight: boolean, first = 60, second = 90): { list: number[]; parts: Part[] } {
  const end = c.time * 1000, wave = Math.min(end / 2, Math.round(c.at * 1.5 + 9.4 * (c.width + c.height / 2 + c.radius))), row = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => from + (to - from) * (i + 1) / n), slow: Part = { name: 'Charging', from: 0, to: neat(end * .99), seconds: 20, step: Math.max(1, Math.round(end / 300)) };
  if (straight || c.at > 400) return { list: row(0, end * .995, first + second - 60), parts: [slow] };
  return { list: [...row(0, wave, first), ...row(wave, end * .995, second)], parts: [{ name: 'The wave', from: 0, to: wave, seconds: 16, step: Math.max(1, Math.round(wave / 240)) }, slow] };
}

/** Capacitance of two thin round plates in empty space in farad, from the equation of Love (1949). Lengths in mm. */
export function capacitance(radius: number, gap: number): number {
  // Between two knots the unknown is a straight line, and the kernel is integrated exactly, so close plates need no finer knots than their distance.
  const k = gap / radius, n = Math.min(500, Math.max(60, Math.ceil(12 / k))), x = Array.from({ length: n }, (_, i) => -1 + (2 * i + 1) / n), h = 1 / n, share = (d: number) => (Math.atan((d + h) / k) - Math.atan((d - h) / k)) / Math.PI;
  let f = x.map(() => 1); const row = Array.from({ length: n }, (_, d) => share(2 * d / n));
  // The iteration shrinks the error by about 1 − k/3 in every turn.
  for (let turn = 0; turn < 4000; turn++) { let most = 0; const next = f.slice(); for (let i = 0; i < n; i++) { let s = 1; for (let j = 0; j < n; j++) if (j !== i) s += row[Math.abs(i - j)] * next[j]; const v = s / (1 - row[0]); most = Math.max(most, Math.abs(v - next[i]) / v); next[i] = v; } f = next; if (most < 1e-10) break; }
  return 2 * E0 * radius * mm * f.reduce((s, v) => s + v, 0) * 2 / n;
}
export interface Simple { /** Inductance, capacitance, and the voltage between the plates at a time in seconds. */ henry: number; farad: number; volt: (t: number) => number; /** Without them the voltage does not swing. In seconds and volt. */ period?: number; decay?: number; peak?: number }
/** The simple circuit when its switch closes at once: a resistor, the inductance of a rectangular loop of round wire with the current on its surface, and the bare plates. */
export function simple(c: Circuit): Simple {
  const w = c.width * mm, h = c.height * mm, a = c.wire * mm, d = Math.hypot(w, h), L = M0 / Math.PI * (-2 * (w + h) + 2 * d - h * Math.log((h + d) / w) - w * Math.log((w + d) / h) + h * Math.log(2 * h / a) + w * Math.log(2 * w / a)), C = capacitance(c.radius, c.gap), decay = c.ohm / 2 / L, square = 1 / (L * C) - decay ** 2, begin = c.at * 1e-12;
  if (square > 0) { const turn = Math.sqrt(square); return { henry: L, farad: C, period: 2 * Math.PI / turn, decay: 1 / decay, peak: c.volt * (1 + Math.exp(-decay * Math.PI / turn)), volt: t => { const s = Math.max(0, t - begin); return c.volt * (1 - Math.exp(-s * decay) * (Math.cos(turn * s) + decay / turn * Math.sin(turn * s))); } }; }
  const q = Math.sqrt(-square), [p1, p2] = [decay - q, decay + q]; return { henry: L, farad: C, volt: t => { const s = Math.max(0, t - begin); return q ? c.volt * (1 - (p2 * Math.exp(-p1 * s) - p1 * Math.exp(-p2 * s)) / (p2 - p1)) : c.volt * (1 - (1 + decay * s) * Math.exp(-decay * s)); } };
}
/** The same circuit with the switch of the solver, which needs the time `rise`. The answer is a sum over many small steps of the switch, and the highest voltage is read from it. */
export function switched(c: Circuit): Simple {
  const s = simple(c), wide = c.rise * 1e-12 / (1.8123876048736465 * Math.SQRT2), n = 48, parts = Array.from({ length: n }, (_, i) => -4 + 8 * (i + .5) / n), weights = parts.map(z => Math.exp(-z * z / 2)), all = weights.reduce((a, b) => a + b, 0), volt = (t: number) => { let v = 0; for (let i = 0; i < n; i++) v += weights[i] * s.volt(t - parts[i] * wide); return v / all; };
  if (!s.period) return { ...s, volt }; let peak = 0; const from = c.at * 1e-12, to = from + s.period + 4 * wide, steps = 1500; for (let i = 0; i <= steps; i++) peak = Math.max(peak, volt(from + (to - from) * i / steps)); return { ...s, volt, peak };
}
