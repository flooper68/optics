/** A turning magnet beside metal that stands still: one block or a wheel of eight, a ball or a plate. From a few values in mm, tesla and turns per second
 * come the problem for the solver, the drawing, and the exact push on a ball. The app and scripts/simulations/magnet.ts share it. */
import type { Look, Part, Point, Quantity, Scene, Solid } from '../field3d/recording';
import { M0, mm } from './circuit';
import { pushOnBall, type Push } from './exact';

export type Drive = {
  /** Magnet: strength of its material in tesla, edge of a block, number of blocks, from the axis to the middle of a block, turns per second. */ strength: number; size: number; blocks: number; ring: number; speed: number;
  /** From the plate to the circle on which the magnet turns. */ gap: number; /** From the middle of the ball to the middle of the magnet, and the angle between this line and the axis. */ far: number; angle: number;
  /** MS/m */ sigma: number; radius: number; length: number; width: number; thick: number; /** Turns that are followed. */ turns: number;
};
/** The proposal of the ticket, and the experiment of 2025: a magnet of 102.5 A·m² beside a ball of aluminium. There it was a cylinder; at this distance its shape does not matter. */
export const WHEEL: Drive = { strength: 1.3, size: 20, blocks: 8, ring: 40, speed: 10, gap: 10, far: 110, angle: 90, sigma: 58, radius: 25, length: 200, width: 120, thick: 10, turns: 2 };
export const BALL: Drive = { ...WHEEL, strength: 1.323, size: 46, blocks: 1, ring: 90, speed: 15, sigma: 21.03, radius: 37.95 };
/** Cells across the ball, along the plate and through it, steps in time for each turn, and how much further apart the places of the pictures are than in the finest ones. */
export interface Fineness { ball: number; along: number; through: number; steps: number; loose?: number }

const neat = (v: number) => +v.toFixed(4), third = (v: number) => +v.toPrecision(3), rad = Math.PI / 180;
/** Radius of the circle that the magnet needs to turn. */
export const sweep = (d: Drive) => d.blocks === 1 ? d.size * Math.SQRT1_2 : Math.hypot(d.ring + d.size / 2, d.size / 2);
/** Middle and axis of the magnet, and the middle of the metal, in mm. The magnet turns so that its near side moves towards +x at the plate, and towards +y at the ball. */
export function placed(d: Drive, plate: boolean): { magnet: Point; axis: Point; metal: Point; /** From the magnet to the metal. */ away: Point; /** The way of the near side. */ along: Point } {
  if (plate) return { magnet: [0, 0, neat(d.gap + sweep(d))], axis: [0, -1, 0], metal: [0, 0, -d.thick / 2], away: [0, 0, -1], along: [1, 0, 0] };
  const [s, c] = [Math.sin(d.angle * rad), Math.cos(d.angle * rad)].map(neat); return { magnet: [neat(-d.far * s), 0, neat(-d.far * c)], axis: [0, 0, 1], metal: [0, 0, 0], away: [s, 0, c], along: [0, 1, 0] };
}
/** Pairs of poles that pass the metal in one turn. Around a wheel, the north poles point outwards, sideways, inwards and sideways again, so the field is strong outside. */
export const pairs = (d: Drive) => d.blocks === 1 ? 1 : 2;
/** Depth in mm at which the current has fallen to about a third, in a thick piece. */
export const depth = (d: Drive) => 1e3 / Math.sqrt(Math.PI * d.speed * pairs(d) * M0 * d.sigma * 1e6);
/** Dipole of one block in A·m². */
export const moment = (d: Drive) => d.strength * (d.size * mm) ** 3 / M0;

/** The blocks at the start: middle in mm, strength in tesla, and the turn that brings each one to its place. The first one lies on the side from which the angle is counted. Going around, each block points a quarter turn against the way of going: that makes the field strong outside the ring and weak inside. The other order would do the opposite. */
export function blocks(d: Drive, plate: boolean) {
  const { magnet: [x, y, z], axis } = placed(d, plate); if (d.blocks === 1) return [{ center: [x, y, z] as Point, strength: [d.strength, 0, 0] as Point, phase: 0, through: [x, y, z] as Point, axis }];
  return Array.from({ length: d.blocks }, (_, k) => { const a = 4 * Math.PI * k / d.blocks, [c, s] = [Math.cos(a), Math.sin(a)].map(v => neat(v * d.strength)); return { center: [neat(x + d.ring), y, z] as Point, strength: (plate ? [c, 0, -s] : [c, -s, 0]) as Point, phase: k / d.blocks, through: [x, y, z] as Point, axis }; });
}

/** Numbers of the probes. */
export const READ = { force: 0, torque: 3, /** About the axis of the magnet. */ brake: 6, heat: 7 };
export interface Wanted { /** Moments in seconds at which the fields are kept. */ moments?: number[] }
const inMetres = (p: number[]) => p.map(v => +(v * mm).toPrecision(9));
/** The problem of the solver, in SI units. */
export function problem(d: Drive, plate: boolean, g: Fineness, method: string, wanted: Wanted = {}) {
  const { magnet, axis, metal } = placed(d, plate), R = d.radius, turn = 1 / d.speed, main = method === 'spread', half: Point = plate ? [d.length / 2, d.width / 2, d.thick / 2] : [R, R, R], h: Point = plate ? [d.length / g.along, d.length / g.along, d.thick / g.through] : [2 * R / g.ball, 2 * R / g.ball, 2 * R / g.ball];
  const from = metal.map((v, a) => v - half[a]), to = metal.map((v, a) => v + half[a]), room = plate ? Math.max(d.length, d.width) : 5 * R, fine = [0, 1, 2].map(a => [a, +(from[a] * mm).toPrecision(9), +(to[a] * mm).toPrecision(9), +(h[a] * mm).toPrecision(6)]);
  const list = wanted.moments && raster(d, plate, g.loose), count = main ? g.steps : Math.min(48, g.steps);
  return { method, equation: 'currents', space: main ? { from: inMetres(from.map(v => v - room)), to: inMetres(to.map(v => v + room)), cell: +(room / 4 * mm).toPrecision(6), growth: 1.4, fine } : { from: inMetres(from), to: inMetres(to), cell: +(Math.max(...h) * mm).toPrecision(6), fine },
    fill: [{ shape: plate ? { block: { from: inMetres(from), to: inMetres(to) } } : { ball: { center: [0, 0, 0], radius: R * mm } }, hold: d.sigma * 1e6 }],
    magnets: blocks(d, plate).map(b => ({ body: { block: { center: inMetres(b.center), size: inMetres([d.size, d.size, d.size]), strength: b.strength } }, turn: { axis, through: inMetres(b.through), speed: d.speed, phase: b.phase } })),
    step: turn / count, duration: turn * (main ? d.turns : 1), probes: [...[0, 1, 2].map(a => ({ force: { axis: a } })), ...[0, 1, 2].map(a => ({ torque: { axis: a, around: inMetres(metal) } })), { torque: { axis: plate ? 1 : 2, around: inMetres(magnet) } }, { heat: {} }],
    ...(list && { frames: { times: wanted.moments, quantities: ['current', 'magnetic'], x: inMetres(list.x), y: inMetres(list.y), z: inMetres(list.z) } }) };
}
/** Places in mm at which the fields are kept: close together in the metal and around the magnet, and right on both sides of a flat surface. Behind y = 0, a plate shows the mirror image. */
export function raster(d: Drive, plate: boolean, k = 1): Record<'x' | 'y' | 'z', number[]> {
  const s = sweep(d), [x0, , z0] = placed(d, plate).magnet, row = (from: number, to: number, by: number) => { const n = Math.max(1, Math.round((to - from) / by)); return Array.from({ length: n + 1 }, (_, i) => neat(from + (to - from) * i / n)); };
  if (!plate) { const b = Math.max(s, d.radius), by = Math.min(5, Math.max(2.5, b / 10)) * k, low = Math.min(-d.radius, z0 - d.size / 2) - 14, high = Math.max(d.radius, z0 + d.size / 2) + 14; return { x: row(Math.min(-b, x0 - s) - 14, d.radius + 16, by), y: row(-b - 14, b + 14, by), z: row(low, high, by) }; }
  const L = d.length / 2, W = d.width / 2, T = d.thick, by = Math.max(3.4, L / 26) * k, side = (e: number, end: number) => [e - .3, e + .3, ...row(e + 8 * k, end, 8 * k)], edge = Math.max(L, s) + 26, x = [...row(0, L - .3 - by / 2, by), ...side(L, Math.max(edge, L + 12))], wide = Math.max(W, d.size) + 16;
  return { x: [...x.slice(1).reverse().map(v => -v), ...x], y: [...row(0, W - .3 - by / 2, by), ...side(W, wide)], z: [...row(-T - 22, -T - 3, 6 * k), -T - .3, ...row(-T + .3, -.3, Math.max(1.6, T / 6) * k), .3, ...row(3, z0 + s + 22, 4 * k)] };
}
/** Which way the fields point behind y = 0: for current and magnetic field, the signs of the three components. */
export const MIRROR: [Point, Point, Point][] = [[[1, 1, 1], [-1, 1, -1], [1, 1, 1]], [[1, 1, 1], [1, -1, 1], [1, 1, 1]]];

/** What is wrong with the values, in words. */
export function faults(d: Drive, plate: boolean): string[] {
  const out: string[] = []; /* Two neighbours, an eighth of a turn apart, touch with their inner edges first. */ if (d.blocks > 1 && d.ring < d.size / 2 * (2 + Math.SQRT2) + .5) out.push('The blocks of the wheel overlap. Make the wheel wider or the blocks smaller.');
  if (!plate && d.far < d.radius + Math.hypot(sweep(d), d.size / 2) + 2) out.push('The magnet touches the ball. Move it further away, or make one of them smaller.');
  if (plate && d.thick > Math.min(d.length, d.width) / 2) out.push('This is a block and not a plate. Make it thinner, or longer and wider.');
  return out;
}
/** Metals to choose from. The alloy is the one of the ball that was measured in 2025. */
export const METALS: [number, string][] = [[58, 'Copper'], [37.7, 'Aluminium'], [21.03, 'Aluminium alloy of 2025'], [14, 'Brass'], [1.4, 'Stainless steel']];
const color = (d: Drive) => { const n = METALS.reduce((b, m) => Math.abs(Math.log(m[0] / d.sigma)) < Math.abs(Math.log(b[0] / d.sigma)) ? m : b)[1]; return n === 'Copper' ? 0xc9743c : n === 'Brass' ? 0xc2a24a : 0xa9b9c4; };

export const CURVES = { away: 'Push away', along: 'Push along', torque: 'Torque on the metal', heat: 'Heat in the metal' };
/** A plate is pushed with newtons, the ball with some thousandths of them. */
export const units = (plate: boolean) => ({ force: plate ? 'N' : 'mN', torque: 'mN·m', heat: plate ? 'W' : 'mW', scale: { force: plate ? 1 : 1e3, torque: 1e3, heat: plate ? 1 : 1e3 } });
const inner = (a: readonly number[], b: readonly number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
export interface Said { away: number; along: number; /** Along the axis on which the magnet turns, about the middle of the metal. */ torque: number; heat: number; /** Work that keeps the magnet turning, for each second. */ work: number }
/** What the metal feels at one step, in SI units. `values`: one number for each probe. */
export function said(d: Drive, plate: boolean, values: number[]): Said { const p = placed(d, plate), f = values.slice(READ.force, READ.force + 3), t = values.slice(READ.torque, READ.torque + 3), sign = plate ? -1 : 1; return { away: inner(f, p.away), along: inner(f, p.along), torque: inner(t, p.axis), heat: values[READ.heat], work: sign * values[READ.brake] * 2 * Math.PI * d.speed }; }
/** Mean of every probe over the last turn, and how much the push still changes: its second half against its first half, as a share. Without a change of the start left, the push repeats every half turn. */
export function settled(d: Drive, plate: boolean, probes: { values: number[] }[], perTurn: number): { mean: Said; change: number } | null {
  const n = probes[0]?.values.length ?? 0; if (n < perTurn) return null; const over = (end: number, count: number) => said(d, plate, probes.map(p => { let s = 0; for (let i = end - count; i < end; i++) s += p.values[i]; return s / count; })), mean = over(n, perTurn), half = Math.floor(perTurn / 2), a = over(n - half, half), b = over(n, half);
  return { mean, change: Math.hypot(a.away - b.away, a.along - b.along) / (Math.hypot(mean.away, mean.along) || 1) };
}
/** The exact push on a ball beside one block, taken as a small magnet. For a cube this is very close: the next part of its field is weaker by the fourth power of size over distance. */
export function exact(d: Drive): Said { const p = placed(d, false), at = p.magnet.map(v => v * mm) as Point, { force, torque, heat }: Push = pushOnBall({ radius: d.radius * mm, sigma: d.sigma * 1e6, turns: d.speed, moment: moment(d), at }); return { away: inner(force, p.away), along: inner(force, p.along), torque: torque[2], heat, work: heat }; }

/** The drawing: metal, magnets with their poles, and arrows for force and torque. */
export function scene(d: Drive, plate: boolean): Scene {
  const p = placed(d, plate), solid: Solid = plate ? { block: { from: [-d.length / 2, -d.width / 2, -d.thick], to: [d.length / 2, d.width / 2, 0] }, color: color(d) } : { ball: { at: p.metal, radius: d.radius }, color: color(d) }, long = plate ? Math.max(24, d.length * .3) : d.radius * 1.5;
  return { bars: [], sources: [], flows: [], along: [], full: 1, travel: 1, solids: [solid], magnets: blocks(d, plate).map(b => ({ ...b, size: d.size, speed: d.speed * 1e-3 })), light: { quantity: 0, life: neat(160 / d.speed) }, push: { at: p.metal, force: [], torque: [], long, round: plate ? Math.max(12, d.width * .2) : d.radius * 1.25 } };
}
export function looks(d: Drive, plate: boolean): Look[] {
  const s = sweep(d), { magnet } = placed(d, plate);
  if (plate) { const size = Math.max(d.length, 2 * s, d.width * 1.2), target: Point = [0, 0, neat(d.gap * .4 + s * .55 - 8)], far = third(size * 2.35); return [{ name: 'Whole', cut: 'y', at: -(d.width / 2 + 14), target, turn: -58, height: 24, far }, { name: 'Side', cut: 'y', at: 0, range: [-d.width / 2 + 2, d.width / 2 - 2], target, turn: -80, height: 10, far }, { name: 'Top', cut: 'z', at: neat(-Math.min(1, d.thick / 5)), range: [neat(-d.thick * .75), 0], target: [0, 0, 0], turn: -76, height: 56, far: third(size * 2) }]; }
  const wide = d.radius + Math.max(-magnet[0] + s, 0), high = Math.max(2 * s, 2 * d.radius, -magnet[2] + d.radius + d.size / 2), size = Math.max(wide, high * 1.25), target: Point = [neat((d.radius + Math.min(-d.radius, magnet[0] - s)) / 2), 0, neat(magnet[2] / 2)], far = third(size * 2.1), b = Math.max(s, d.radius);
  return [{ name: 'Whole', cut: 'y', at: -(b + 13), target, turn: -64, height: 24, far }, { name: 'Side', cut: 'y', at: 0, range: [neat(-d.radius * .8), neat(d.radius * .8)], target, turn: -78, height: 14, far }, { name: 'Top', cut: 'z', at: 0, range: [neat(-d.radius * .8), neat(d.radius * .8)], target: [target[0], 0, 0], turn: -80, height: 58, far }];
}
/** Colour scales. The one of the current starts low and grows with what the solver finds. */
export function scales(d: Drive, plate: boolean): Quantity[] { return [{ name: 'Current', unit: 'A/mm²', low: 0, high: 1e-3, even: true }, plate ? { name: 'Magnetic field', unit: 'mT', low: 0, high: third(d.strength * 230), even: true } : { name: 'Magnetic field', unit: 'mT', low: third(d.strength * .8), high: third(d.strength * 800) }]; }
/** Moments in ms at which the app keeps the fields, and the parts of the time to play. */
export function moments(d: Drive, each: number): { list: number[]; parts: Part[] } {
  const turn = 1e3 / d.speed, all = Math.round(d.turns * each), /* Rounded down: the solver keeps no field after its last step. */ end = Math.floor(d.turns * turn * 1e4 + 1e-6) / 1e4, last: Part = { name: 'The last turn', from: neat(end - turn), to: end, seconds: 10, step: neat(turn / 100) };
  return { list: Array.from({ length: all }, (_, i) => Math.min(end, neat((i + 1) * turn / each))), parts: d.turns > 1 ? [{ name: 'From the start', from: 0, to: end, seconds: 10 * d.turns, step: neat(turn / 50) }, last] : [last] };
}
/** Ends of the picture in mm before anything is calculated. */
export const ends = (d: Drive, plate: boolean) => { const r = raster(d, plate); return { x: [r.x[0], r.x.at(-1)!], y: [plate ? 0 : r.y[0], r.y.at(-1)!], z: [r.z[0], r.z.at(-1)!] }; };
