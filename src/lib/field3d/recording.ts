/** A stored calculation: the strength of fields in space at chosen moments, curves in time, and what to draw around them.
 * Written by a script in scripts/simulations/. The view and the player know nothing about the object itself. */
export type Point = [x: number, y: number, z: number];
export interface Quantity { name: string; unit: string; /** Value of the lowest and the highest step. */ low: number; high: number; /** The steps are equal. Without it, they grow in equal factors. */ even?: boolean }
export interface Curve { name: string; unit: string; values: number[] }
/** A round bar between two points in mm. A plate is a short, wide one. */
export interface Bar { from: Point; to: Point; radius: number; /** Balls at both ends, for corners. */ round?: boolean; /** A cut across this axis runs along the bar and leaves it whole. */ whole?: 'y' | 'z'; /** Drawn as a faint wall around everything. */ shell?: boolean }
/** Charge that runs along a line. `rows` names the lists in `along` that belong to the `places`, in mm from the start. */
export interface Flow { path: Point[]; places: number[]; rows: number[] }
/** Metal that one can look into. */
export type Solid = { color: number } & ({ block: { from: Point; to: Point } } | { ball: { at: Point; radius: number } });
/** A cube that is a magnet and turns about an axis. `strength` points from its south to its north pole at the start, before the turn by `phase`. Turns per unit of time, and turns. */
export interface Turning { center: Point; size: number; strength: Point; axis: Point; through: Point; speed: number; phase: number }
/** Arrows for the force and the torque on something: x, y and z at each time of the curves, and the size of the longest arrow and the ring in mm. */
export interface Push { at: Point; force: number[][]; torque: number[][]; long: number; round: number }
export interface Scene { solids?: Solid[]; magnets?: Turning[]; push?: Push; /** A quantity whose direction in the solids is drawn as light that runs along it, and how long each streak lives. `near`: it starts only this far from the coil, and this deep in the metal. */ light?: { quantity: number; life: number; near?: Point };
  /** A round coil that stands above the metal and moves along x: its middle is at the time of the picture. Radii and heights in mm. */ coil?: { inner: number; outer: number; from: number; to: number; color: number }; /** An empty place in the metal, whose edges always show. */ gap?: { from: Point; to: Point };
  bars: Bar[]; sources: { at: Point; size: Point }[]; flows: Flow[]; /** Current at each place and time. */ along: number[][]; /** Current at which the light in the wire is brightest. */ full: number; /** How far they move, in mm for each unit of current and nanosecond. */ travel: number }
/** A stretch of time to play, with its length on the screen in seconds. */
export interface Part { name: string; from: number; to: number; seconds: number; step: number }
export interface Look { name: string; cut: 'y' | 'z'; /** Place of the cut in mm, and how far it can move. Without a range, nothing is cut. */ at: number; range?: [number, number]; target: Point; /** Degrees and mm. */ turn: number; height: number; far: number }
type Three = [number, number, number];
/** Directions of the fields on a coarse raster (places in mm), for every so many stored moments. `mirror`: for each quantity, the signs of the three components in the mirrored half of each axis. `tight`: a place where arrows on a cut across this axis must be shorter. */
export interface Arrows { x: number[]; y: number[]; z: number[]; every: number; /** Length of the longest arrow in mm. */ long: number; mirror: [Three, Three, Three][]; tight?: { cut: 'y' | 'z'; from: Point; to: Point; long: number } }
export interface Head {
  title: string; /** Middles of the stored cells in mm. */ x: number[]; y: number[]; z: number[]; /** Axes of which only the positive half is stored; the rest is its mirror image. */ mirror: [boolean, boolean, boolean];
  /** Seconds in one unit of time. Without it, times are in ps. In a scan, a time is a place in mm. */ tick?: number; times: number[]; quantities: Quantity[]; curves: { times: number[]; list: Curve[] }; scene: Scene; parts: Part[]; looks: Look[]; arrows?: Arrows; run: Record<string, number | string>;
}
export interface Recording extends Head { /** One picture in space for each quantity and moment, x fastest. */ frames: Uint8Array[][]; /** Directions for each quantity and kept moment: three components from -127 to 127, x fastest. */ ways?: Int8Array[][] }

/** Each picture is stored as the difference to a guess that continues the last two, so it packs well. The first four bytes hold the length of the head. */
export function pack(head: Head, frames: Uint8Array[][], ways: Int8Array[][] = []): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(head)), size = head.x.length * head.y.length * head.z.length, out = new Uint8Array(4 + text.length + size * frames.length * head.times.length + ways.flat().reduce((n, w) => n + w.length, 0));
  new DataView(out.buffer).setUint32(0, text.length, true); out.set(text, 4); let at = 4 + text.length;
  for (const list of frames) list.forEach((now, t) => { for (let i = 0; i < size; i++) out[at++] = now[i] - guess(list, t, i); });
  for (const list of ways) list.forEach((now, t) => { for (let i = 0; i < now.length; i++) out[at++] = now[i] - (t ? list[t - 1][i] : 0); });
  return out;
}
const guess = (list: Uint8Array[], t: number, i: number) => t < 1 ? 0 : t < 2 ? list[0][i] : Math.max(0, Math.min(255, 2 * list[t - 1][i] - list[t - 2][i]));
export function unpack(data: Uint8Array): Recording {
  const length = new DataView(data.buffer, data.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length))) as Head, size = head.x.length * head.y.length * head.z.length; let at = 4 + length;
  const frames = head.quantities.map(() => { const list: Uint8Array[] = []; for (let t = 0; t < head.times.length; t++) { const now = new Uint8Array(size); for (let i = 0; i < size; i++) now[i] = data[at++] + guess(list, t, i); list.push(now); } return list; });
  const a = head.arrows; if (!a) return { ...head, frames }; const count = 3 * a.x.length * a.y.length * a.z.length, kept = Math.ceil(head.times.length / a.every);
  const ways = head.quantities.map(() => { const list: Int8Array[] = []; for (let t = 0; t < kept; t++) { const now = new Int8Array(count); for (let i = 0; i < count; i++) now[i] = data[at++] + (t ? list[t - 1][i] : 0); list.push(now); } return list; });
  return { ...head, frames, ways };
}
export async function load(url: string): Promise<Recording> {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`${url}: ${answer.status}`); let bytes = new Uint8Array(await answer.arrayBuffer());
  // Some servers unpack a .gz file on the way, others send it as it is.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return unpack(bytes);
}
/** The two stored moments around a time and the share of the second. */
export function around(times: number[], t: number): [number, number, number] { let a = 0, b = times.length - 1; if (t <= times[0]) return [0, 0, 0]; if (t >= times[b]) return [b, b, 0]; while (b - a > 1) { const m = (a + b) >> 1; if (times[m] <= t) a = m; else b = m; } return [a, b, (t - times[a]) / (times[b] - times[a])]; }
export const read = (times: number[], values: number[], t: number) => { const [a, b, k] = around(times, t); return values[a] * (1 - k) + values[b] * k; };
/** Strength at a step of the colour scale, 0 to 1. */
export const strength = (q: Quantity, v: number) => q.even ? q.low + (q.high - q.low) * v : q.low * (q.high / q.low) ** v;
/** The step, 0 to 255, that stands for a value. */
export const level = (q: Quantity, v: number) => v <= q.low ? 0 : Math.min(255, Math.round(255 * (q.even ? (v - q.low) / (q.high - q.low) : Math.log(v / q.low) / Math.log(q.high / q.low))));
export const curve = (rec: Head, name: string) => { const c = rec.curves.list.find(l => l.name === name); if (!c) throw new Error(`The recording has no curve “${name}”.`); return c.values; };
/** Mixes the eight stored places around a point. The axes of `mirror` hold only their positive half. */
const mix = (lists: number[][], mirror: boolean[], p: Point, take: (i: number, share: number) => void) => { const [X, Y, Z] = lists.map((l, a) => around(l, mirror[a] ? Math.abs(p[a]) : p[a])), nx = lists[0].length, ny = lists[1].length; for (const [k, u] of [[Z[0], 1 - Z[2]], [Z[1], Z[2]]]) for (const [j, v] of [[Y[0], 1 - Y[2]], [Y[1], Y[2]]]) for (const [i, w] of [[X[0], 1 - X[2]], [X[1], X[2]]]) if (u * v * w > 0) take(i + nx * (j + ny * k), u * v * w); };
/** Step of the colour scale, 0 to 1, at a point and a time. */
export function levelAt(rec: Recording, q: number, t: number, p: Point) { const [a, b, k] = around(rec.times, t); let sum = 0; mix([rec.x, rec.y, rec.z], rec.mirror, p, (i, s) => { sum += s * (rec.frames[q][a][i] * (1 - k) + rec.frames[q][b][i] * k); }); return sum / 255; }
/** Direction of a field at a point and a time. Its length is 1, or less while the field turns around. */
export function wayAt(rec: Recording, q: number, t: number, p: Point): Point {
  const A = rec.arrows, ways = rec.ways; if (!A || !ways) return [0, 0, 0]; const [a, b, k] = around(rec.times.filter((_, i) => i % A.every === 0), t), out: Point = [0, 0, 0];
  mix([A.x, A.y, A.z], rec.mirror, p, (i, s) => { for (let c = 0; c < 3; c++) out[c] += s * (ways[q][a][3 * i + c] * (1 - k) + ways[q][b][3 * i + c] * k) / 127; });
  return out.map((v, c) => p.reduce((sign, u, axis) => rec.mirror[axis] && u < 0 ? sign * A.mirror[q][axis][c] : sign, 1) * v) as Point;
}
