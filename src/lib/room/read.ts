/** What a calculated day says in numbers, the published values beside it, and the balance of a whole day by hand. */
import { CLIMATES, OUTER, PEOPLE, freshAt, layers, outsideAir, pane, type Layer, type Room } from './model';

export interface Surface { side: 'west' | 'east' | 'south' | 'north' | 'floor' | 'ceiling'; window: boolean; area: number; values: number[]; places?: number[]; inside?: number[][] }
export interface Report { cells: number; steps: number; rounds: number; seconds: number; times: number[]; air: number[]; operative: number[]; surfaces: Surface[] }
/** Highest, average and lowest temperature that a person feels, over one day in °C. Values of ISO 13791, as printed in the test report of the program Tas (EDSL). */
export const PUBLISHED: Record<string, [number, number, number]> = { A1a: [40, 37.2, 34.8], A1b: [33.6, 29.5, 25.5], A1c: [33.8, 29.3, 25.6], A2a: [38.8, 37.2, 35.6], A2b: [32.8, 30, 26.8], A2c: [32.6, 29.4, 26.6], A3a: [41.7, 39.7, 37.9], A3b: [35.7, 32, 28.1], A3c: [34, 30.5, 27.5], B1a: [35.8, 30.5, 27.1], B1b: [29.9, 22.1, 16.4], B1c: [28.1, 21.5, 16.2], B2a: [33.7, 30.8, 28.5], B2b: [26.7, 22.2, 17.9], B2c: [26.4, 21.7, 17.7], B3a: [36, 32.7, 30.3], B3b: [29.6, 24.2, 19.2], B3c: [27.7, 22.7, 18.6] };
/** The difference that the standard allows. */
export const LIMIT = .5;
/** Value at an hour. Values belong to the end of each step, and the day repeats. */
export const at = (values: number[], hour: number) => { const n = values.length, p = ((hour % 24 + 24) % 24) / 24 * n - 1, i = Math.floor(p), a = values[(i + n) % n], b = values[(i + 1) % n]; return a + (b - a) * (p - i); };
export const WARM = 26;
export interface Day { high: number; mean: number; low: number; /** Hour of the highest value. */ when: number; /** Hours above 26 °C. */ warm: number }
export function summary(r: Pick<Report, 'operative'>): Day { const o = r.operative, high = Math.max(...o), n = o.length; return { high, mean: o.reduce((s, v) => s + v, 0) / n, low: Math.min(...o), when: (o.indexOf(high) + 1) * 24 / n, warm: o.filter(v => v > WARM).length * 24 / n }; }
export const against = (day: Day, id: string) => PUBLISHED[id].map((v, i) => [day.high, day.mean, day.low][i] - v) as [number, number, number];

/** kWh in a wall at each moment, above 0 °C. The heat sits on the points of the solver: each gets half of the cells beside it. */
export function held(s: Surface, list: Layer[]): number[] {
  const p = s.places!, ends = list.reduce((e, l) => [...e, e.at(-1)! + l[0]], [0]), heat = p.slice(1).map((v, i) => { const m = (v + p[i]) / 2, k = ends.findIndex((e, j) => j && m < e) - 1; return (v - p[i]) * list[k][2] * list[k][3]; }), point = p.map((_, i) => ((heat[i - 1] ?? 0) + (heat[i] ?? 0)) / 2), all = s.inside!.map(t => t.reduce((sum, v, i) => sum + v * point[i], 0)); return all.map(v => v * s.area / 3.6e6);
}
/** kWh that a wall holds more at its fullest than at its emptiest hour. */
export function stored(s: Surface, list: Layer[]): number { const all = held(s, list); return Math.max(...all) - Math.min(...all); }
export const layersOf = (r: Room, side: Surface['side']) => { const l = layers(r); return side === 'west' ? l.west : side === 'floor' ? l.floor : side === 'ceiling' ? l.ceiling : l.inner; };

/** How much sun gets through sheets that lie one behind the other, and how much each takes in. Light goes back and forth between them. */
export function through(sheets: { through: number; back: number }[]): { through: number; taken: number[] } {
  // From the inside to the outside: what a sheet and all behind it send back.
  const n = sheets.length, back = Array<number>(n + 1).fill(0); for (let i = n - 1; i >= 0; i--) { const { through: t, back: r } = sheets[i]; back[i] = r + t * t * back[i + 1] / (1 - r * back[i + 1]); }
  let light = 1; const taken: number[] = []; for (let i = 0; i < n; i++) { const { through: t, back: r } = sheets[i], on = light * t / (1 - r * back[i + 1]); taken.push((1 - t - r) * (light + on * back[i + 1])); light = on; } return { through: light, taken };
}
/** The average of the room from the heat of a whole day alone. It takes the room as equally warm at every hour, so it knows no heavy or light walls. */
export function balance(r: Room): number {
  const c = CLIMATES[r.climate], out = outsideAir(r), area = r.windowWide * r.windowHigh, side = r.wide * r.high - area, floor = r.wide * r.deep, inner = 1 / 8, { sheets, gaps } = pane(r), light = through(sheets), l = layers(r), resist = (list: Layer[]) => list.reduce((s, k) => s + k[0] / k[1], 0), day = (list: number[]) => list.reduce((s, v) => s + v, 0) / 24;
  const wall = side / (inner + resist(l.west) + 1 / OUTER), all = gaps.reduce((s, v) => s + v, 0) + inner, glass = area / all, roof = r.ceiling === 'roof' ? floor / (inner + resist(l.ceiling) + 1 / OUTER) : 0;
  // Heat that a sheet takes in goes both ways, and more of it to the side that is nearer.
  const inward = light.through + light.taken.reduce((s, a, i) => s + a * gaps.slice(0, i + 1).reduce((x, v) => x + v, 0) / all, 0), sun = day(c.west) * (area * inward + wall * .6 / OUTER) + day(c.level) * roof * .9 / OUTER, people = day(PEOPLE) * floor * r.people / 100, heat = 1.2 * 1005 * r.wide * r.deep * r.high / 3600, air = out.map((_, h) => freshAt(r, h) * heat), mid = (h: number) => (out[h] + out[(h + 1) % 24]) / 2;
  const fixed = wall + glass + roof; return (fixed * day(out) + sun + people + day(air.map((a, h) => a * mid(h)))) / (fixed + day(air));
}
/** Where the sun stands on the 15th of July: to the back of the room (east), to the north, and up. Declination after Spencer (1971). */
export function sunAt(latitude: number, hour: number): [number, number, number] { const b = 2 * Math.PI * 195 / 365, d = .006918 - .399912 * Math.cos(b) + .070257 * Math.sin(b) - .006758 * Math.cos(2 * b) + .000907 * Math.sin(2 * b) - .002697 * Math.cos(3 * b) + .00148 * Math.sin(3 * b), l = latitude * Math.PI / 180, w = (hour - 12) * Math.PI / 12; return [-Math.cos(d) * Math.sin(w), Math.cos(l) * Math.sin(d) - Math.sin(l) * Math.cos(d) * Math.cos(w), Math.sin(l) * Math.sin(d) + Math.cos(l) * Math.cos(d) * Math.cos(w)]; }
type P3 = [number, number, number];
/** Where direct sunlight falls that comes through the window: a shape on the floor and on each wall that it reaches. */
export function patches(r: Room, sun: P3): { side: Surface['side']; points: P3[] }[] {
  if (sun[2] <= .01 || sun[0] >= -.01) return []; const dir = sun.map(v => -v) as P3, size = [r.deep, r.wide, r.high], y = (r.wide - r.windowWide) / 2, z = (r.high - r.windowHigh) / 2, deep = layers(r).west.reduce((s, l) => s + l[0], 0) / dir[0], dy = dir[1] * deep, dz = dir[2] * deep;
  // The opening is as deep as the outer wall, so light has to pass its outer edge and its inner edge.
  const y0 = Math.max(y, y + dy), y1 = Math.min(y, y + dy) + r.windowWide, z0 = Math.max(z, z + dz), z1 = Math.min(z, z + dz) + r.windowHigh; if (y1 <= y0 || z1 <= z0) return []; const corners: P3[] = [[0, y0, z0], [0, y1, z0], [0, y1, z1], [0, y0, z1]];
  return ([['floor', 2, 0], ['east', 0, r.deep], ['south', 1, 0], ['north', 1, r.wide]] as const).flatMap(([side, axis, place]) => {
    // Seen along the rays, the window is a shape with straight edges on each plane, also behind the edges of the wall. So the wall cuts it.
    if (Math.abs(dir[axis]) < 1e-6 || (place ? dir[axis] < 0 : dir[axis] > 0)) return []; let shape = corners.map(c => { const t = (place - c[axis]) / dir[axis]; return c.map((v, k) => k === axis ? place : v + dir[k] * t) as P3; });
    for (const k of [0, 1, 2]) if (k !== axis) for (const [edge, sign] of [[0, 1], [size[k], -1]]) { const next: P3[] = []; shape.forEach((a, i) => { const b = shape[(i + 1) % shape.length], da = (a[k] - edge) * sign, db = (b[k] - edge) * sign; if (da >= 0) next.push(a); if (da * db < 0) next.push(a.map((v, j) => v + (b[j] - v) * da / (da - db)) as P3); }); shape = next; if (!shape.length) return []; }
    return shape.length > 2 ? [{ side, points: shape }] : []; });
}
