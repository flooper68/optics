/** Rooms on a hot day: what a document holds, which values a room has, and the problem that the solver gets. */
import type { GlyphName } from '../../components/workbench/icons';

/** `ceiling`: concrete that the room can touch, concrete behind a soft ceiling, or a flat roof. Lengths of the room are in m, layers in mm. Air is in volumes of the room per hour. */
export interface Room { climate: 'A' | 'B'; warmer: number; ceiling: 'bare' | 'covered' | 'roof'; concrete: number; insulation: number; wide: number; deep: number; high: number; windowWide: number; windowHigh: number; panes: number; blind: number; day: number; night: number; opens: number; shuts: number; people: number }
export interface RoomDoc { version: 1; kind: 'rooms'; name: string; /** One room, or two side by side. */ rooms: Room[] }
export interface RoomExample { id: string; title: string; doc: RoomDoc; /** Hour of the day. */ time?: number }
export interface RoomSetup { examples: RoomExample[] }

/** Values at every full hour, with straight lines between them: the 15th of July in ISO 13791, from the test report of the program Tas. */
export const CLIMATES = {
  A: { name: 'Hot, 40° north', latitude: 40, air: [24.2, 23.6, 23, 22.5, 22.1, 22, 22.2, 22.8, 23.9, 25.8, 27.3, 29.3, 31.2, 32.7, 33.6, 34, 33.6, 32.8, 31.5, 29.9, 28.4, 27, 25.8, 24.9], level: [0, 0, 0, 0, 0, 4, 168, 369, 557, 719, 842, 920, 946, 920, 842, 719, 557, 369, 168, 4, 0, 0, 0, 0], west: [0, 0, 0, 0, 0, 2, 62, 115, 159, 194, 221, 237, 255, 473, 660, 792, 844, 778, 528, 20, 0, 0, 0, 0] },
  B: { name: 'Warm, 52° north', latitude: 52, air: [14.9, 14.1, 13.3, 12.6, 12.2, 12, 12.3, 13.1, 14.6, 16.6, 19, 21.8, 24.3, 26.2, 27.5, 28, 27.5, 26.4, 24.6, 22.6, 20.5, 18.7, 17.1, 15.8], level: [0, 0, 0, 0, 0, 69, 225, 388, 539, 669, 768, 831, 852, 831, 768, 669, 539, 388, 225, 69, 0, 0, 0, 0], west: [0, 0, 0, 0, 0, 22, 55, 81, 101, 117, 128, 135, 149, 365, 558, 703, 778, 756, 604, 271, 0, 0, 0, 0] },
};
export const DAY = 196;
/** Heat of people, lamps and devices in W/m² of floor, for each hour. */
export const PEOPLE = Array.from({ length: 24 }, (_, h) => h < 7 ? 0 : h < 11 ? 1 : h < 15 ? 10 : h < 18 ? 1 : h < 22 ? 15 : h < 23 ? 10 : 0);

/** The rooms of ISO 13791: place, floor with ceiling, and fresh air. */
const PARTS = { place: { A: { climate: 'A', windowWide: 2.5, windowHigh: 1.4, panes: 1 }, B: { climate: 'B', windowWide: 3.5, windowHigh: 2, panes: 2 } }, build: { 1: { ceiling: 'covered' }, 2: { ceiling: 'bare' }, 3: { ceiling: 'roof' } }, fresh: { a: { day: 1, night: 1 }, b: { day: .5, night: 10 }, c: { day: 10, night: 10 } } } as const;
export const ROOMS = (['A', 'B'] as const).flatMap(p => ([1, 2, 3] as const).flatMap(b => (['a', 'b', 'c'] as const).map(f => `${p}${b}${f}`)));
export function isoRoom(id: string): Room { const { place, build, fresh } = PARTS, k = id as `A1a`; return { warmer: 0, concrete: 180, insulation: 60, wide: 3.6, deep: 5.5, high: 2.8, blind: 1, opens: 18, shuts: 6, people: 100, ...place[k[0] as 'A'], ...build[k[1] as '1'], ...fresh[k[2] as 'a'] }; }
/** The hours count only when the air by day and by night differ. A roof has its own thickness. */
const same = (r: Room) => JSON.stringify([r.climate, r.warmer, r.ceiling, r.concrete, r.insulation, r.wide, r.deep, r.high, r.windowWide, r.windowHigh, r.panes, r.blind, r.day, r.night, r.people, ...(r.day === r.night ? [] : [r.opens, r.shuts])]);
/** The name of the room in the standard, if it is one of its eighteen. */
export const isoName = (r: Room) => ROOMS.find(id => same(isoRoom(id)) === same(r));

export type Key = keyof Room;
export interface Field { key: Key; label: string; unit: string; min: number; max: number; step: number; hint?: string; only?: [string | number, string][]; whole?: boolean; when?: (r: Room) => boolean }
export interface Piece { id: string; name: string; glyph: GlyphName; detail: (r: Room) => string; fields: Field[]; note: string }
const f = (key: Key, label: string, unit: string, min: number, max: number, step: number, more: Partial<Field> = {}): Field => ({ key, label, unit, min, max, step, ...more }), pick = (key: Key, label: string, only: [string | number, string][], more: Partial<Field> = {}): Field => ({ key, label, unit: '', min: 0, max: 1, step: 1, only, ...more });
const clock = (h: number) => `${h}:00`;
export const CEILINGS = { bare: 'Bare concrete', covered: 'Concrete behind a soft ceiling', roof: 'Flat roof' };
export const PIECES: Piece[] = [
  { id: 'ceiling', name: 'Ceiling and floor', glyph: 'layers', detail: r => ({ bare: 'Bare concrete', covered: 'Covered', roof: 'Flat roof' })[r.ceiling], fields: [pick('ceiling', 'Ceiling', Object.entries(CEILINGS)), f('concrete', 'Concrete', 'mm', 20, 400, 10, { hint: 'In the ceiling and under the floor' })], note: 'The soft ceiling is an acoustic board with 100 mm of insulation above it. The concrete is still there, but the room cannot reach it. All floors have 60 mm of cement on a layer of insulation. Behind a ceiling and a floor lies another room that is just as warm. Only a flat roof meets the outside air and the sun.' },
  { id: 'window', name: 'Window', glyph: 'light', detail: r => `${r.windowWide} × ${r.windowHigh} m`, fields: [f('windowWide', 'Width', 'm', .4, 7.8, .1), f('windowHigh', 'Height', 'm', .4, 3.8, .1), pick('panes', 'Glass', [[1, 'One pane'], [2, 'Two panes']]), pick('blind', 'Blind outside', [[1, 'Closed all day'], [0, 'None']])], note: 'The window faces west, so the sun comes in the afternoon. The blind lets a fifth of the sun through.' },
  { id: 'fresh', name: 'Fresh air', glyph: 'curve', detail: r => r.day === r.night ? `${r.day} per hour` : `${r.day} by day, ${r.night} at night`, fields: [f('day', 'By day', '/h', 0, 20, .5, { hint: 'How often in an hour outside air replaces all the air in the room' }), f('night', 'At night', '/h', 0, 20, .5, { hint: 'How often in an hour outside air replaces all the air in the room' }), f('opens', 'Night starts at', ':00', 13, 23, 1, { whole: true }), f('shuts', 'Night ends at', ':00', 1, 12, 1, { whole: true })], note: 'A closed window still lets in about half of the room’s air per hour. Ten times per hour needs windows that stand wide open, best on two sides of a flat.' },
  { id: 'outside', name: 'Weather', glyph: 'light', detail: r => `Up to ${Math.max(...CLIMATES[r.climate].air) + r.warmer} °C`, fields: [pick('climate', 'Place', Object.entries(CLIMATES).map(([k, v]) => [k, v.name])), f('warmer', 'Warmer by', '°C', -5, 15, 1, { hint: 'Added to the outside air at every hour' })], note: 'One day in July that repeats until the room does the same every day. That is a long heat wave.' },
  { id: 'outer', name: 'Outer wall', glyph: 'layers', detail: r => `${r.insulation} mm insulation`, fields: [f('insulation', 'Insulation', 'mm', 5, 400, 10)], note: 'Brick on both sides with insulation between. The three other walls are light and stand between rooms that are just as warm.' },
  { id: 'room', name: 'Room and people', glyph: 'cell', detail: r => `${r.deep} × ${r.wide} × ${r.high} m`, fields: [f('deep', 'Depth', 'm', 2, 12, .1, { hint: 'From the window to the back wall' }), f('wide', 'Width', 'm', 1.5, 8, .1), f('high', 'Height', 'm', 2, 4, .1), f('people', 'People and devices', '%', 0, 500, 10, { hint: '100% is the heat of the standard: up to 15 W for each m² in the evening' })], note: 'People, lamps and devices give the most heat from 18 to 22 o’clock, and none at night.' },
];
export const FIELDS = PIECES.flatMap(p => p.fields);
export const nightHours = (r: Room) => `${clock(r.opens)} to ${clock(r.shuts)}`;
/** Fresh air in the hour that starts at `h`. */
export const freshAt = (r: Room, h: number) => { const k = Math.floor(((h % 24) + 24) % 24); return k >= r.shuts && k < r.opens ? r.day : r.night; };

export const faults = (r: Room): string[] => [...(r.windowWide > r.wide - .04 ? [`The window is ${r.windowWide} m wide, but the wall only ${r.wide} m.`] : []), ...(r.windowHigh > r.high - .04 ? [`The window is ${r.windowHigh} m high, but the wall only ${r.high} m.`] : [])];
export const issues = (d: RoomDoc) => d.rooms.flatMap((r, i) => faults(r).map(t => d.rooms.length > 1 ? `Room ${i + 1}: ${t}` : t));

/** Thickness in m, conductivity in W/(m·K), density in kg/m³, specific heat in J/(kg·K), and what it is. From the inside to the outside. */
export type Layer = [number, number, number, number, string];
export function layers(r: Room): Record<'west' | 'inner' | 'floor' | 'ceiling', Layer[]> {
  const concrete: Layer = [r.concrete / 1000, 2.1, 2400, 850, 'Concrete'], board: Layer = [.02, .06, 400, 840, 'Acoustic board'], wool: Layer = [.04, .04, 50, 850, 'Insulation'], thick: Layer = [.1, .04, 50, 850, 'Insulation'], cement: Layer = [.06, 1.4, 2000, 850, 'Cement'], cover: Layer = [.004, .23, 1500, 1500, 'Covering'], plaster: Layer = [.012, .21, 900, 850, 'Plasterboard'], light = r.ceiling === 'covered';
  return { west: [[.015, .7, 1400, 850, 'Plaster'], [.175, .79, 1600, 850, 'Brick'], [r.insulation / 1000, .04, 30, 850, 'Insulation'], [.115, .99, 1800, 850, 'Brick']], inner: [plaster, [.1, .04, 30, 850, 'Insulation'], plaster], floor: [cover, cement, wool, concrete, ...(light ? [thick, board] : [])],
    /* The roof of the standard is 20 mm thicker than its ceilings. */ ceiling: r.ceiling === 'roof' ? [[(r.concrete + 20) / 1000, 2.1, 2400, 850, 'Concrete'], [.08, .04, 50, 850, 'Insulation'], [.004, .23, 1500, 1300, 'Covering']] : [...(light ? [board, thick] : []), concrete, wool, cement, cover] };
}
/** Heat from an outer face to the air and the sky, W/(m²·K). */
export const OUTER = 13.5;
export const SHEETS = { blind: { through: .2, back: .5 }, glass: { through: .84, back: .08 } };
/** Sheets of the window from the outside to the inside, and the resistances in front of each. */
export const pane = (r: Room) => ({ sheets: [...(r.blind ? [SHEETS.blind] : []), ...Array.from({ length: r.panes }, () => SHEETS.glass)], gaps: [1 / OUTER, ...(r.blind ? [.08] : []), ...(r.panes > 1 ? [.173] : [])] });
export const outsideAir = (r: Room) => CLIMATES[r.climate].air.map(t => +(t + r.warmer).toFixed(4));
/** What the solver gets. x goes from the window in the west to the back wall, y to the north, z up. */
export function toProblem(r: Room, inside = false) {
  const c = CLIMATES[r.climate], l = layers(r), bare = (v: Layer[]) => v.map(k => k.slice(0, 4)), hourly = (values: number[]) => ({ straight: { every: 3600, values } }), held = (values: number[]) => ({ held: { every: 3600, values } }), flows = { flows: { up: 5, down: .7 } }, fixed = { fixed: 2.5 }, outside = (absorbs: number) => ({ outside: { coefficient: OUTER, absorbs } }), hours = Array.from({ length: 24 }, (_, h) => h), floor = r.wide * r.deep, { sheets, gaps } = pane(r);
  return { size: [r.deep, r.wide, r.high], radiation: { given: { coefficient: 5.5, emissivity: .9 } }, sunshine: { even: { air: .1 } },
    walls: [{ side: 'west', layers: bare(l.west), convect: fixed, back: outside(.6) }, ...['south', 'north', 'east'].map(side => ({ side, layers: bare(l.inner), convect: fixed, back: 'adiabatic' })), { side: 'floor', layers: bare(l.floor), convect: flows, back: 'adiabatic' }, { side: 'ceiling', layers: bare(l.ceiling), convect: flows, back: r.ceiling === 'roof' ? outside(.9) : 'adiabatic' }],
    windows: [{ side: 'west', at: [(r.wide - r.windowWide) / 2, (r.high - r.windowHigh) / 2], size: [r.windowWide, r.windowHigh], sheets: sheets.map(flat => ({ flat })), gaps, convect: fixed }],
    weather: { air: hourly(outsideAir(r)), sun: { given: { west: hourly(c.west), ceiling: hourly(c.level) } } }, gains: [{ heat: held(hours.map(h => PEOPLE[h] * floor * r.people / 100)), air: .5 }], fresh: held(hours.map(h => freshAt(r, h))),
    start: r.climate === 'A' ? 33 : 25, step: 600, duration: 86400, repeat: true, inside };
}
export const keyOf = (r: Room) => same(r);

export const doc = (name: string, ...rooms: Room[]): RoomDoc => ({ version: 1, kind: 'rooms', name, rooms });
export const blankRooms = () => doc('Two rooms on a hot day', isoRoom('B1b'), isoRoom('B2b'));
export const isRooms = (d: unknown): d is RoomDoc => (d as RoomDoc | null)?.kind === 'rooms';
/** Pages whose editor opens with rooms. */
export const ROOM_PAGES: Record<string, () => RoomSetup> = { 'heat-wave': () => ({ examples: [
  { id: 'ceiling', title: 'Covered or bare ceiling', doc: blankRooms(), time: 18 },
  { id: 'night', title: 'Window shut or open at night', doc: doc('Window shut or open at night', isoRoom('B2a'), isoRoom('B2b')), time: 18 },
  { id: 'hot', title: 'The same on a hotter day', doc: doc('Two rooms on a hotter day', isoRoom('A1b'), isoRoom('A2b')), time: 18 },
  { id: 'blind', title: 'With and without a blind', doc: doc('With and without a blind', { ...isoRoom('B2b'), blind: 0 }, isoRoom('B2b')), time: 18 },
] }) };
/** Reads a stored document and refuses what the editor could not show. */
export function parseRooms(text: string): RoomDoc {
  let d: RoomDoc; try { d = JSON.parse(text); } catch { throw new Error('This is not a JSON file.'); }
  if (d?.version !== 1 || d.kind !== 'rooms' || !Array.isArray(d.rooms) || !d.rooms.length || d.rooms.length > 2) throw new Error('This file does not hold one or two rooms.');
  const rooms = d.rooms.map(given => { if (!given || typeof given !== 'object') throw new Error('The file is missing sizes or values.'); const r = isoRoom('B2b') as unknown as Record<string, string | number>;
    for (const { key, label, unit, min, max, only, whole } of FIELDS) { const v = (given as unknown as Record<string, unknown>)[key]; if (v === undefined) throw new Error('The file is missing sizes or values.'); if (only) { if (!only.some(o => o[0] === v)) throw new Error(`“${label}” in the file is unknown.`); } else if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('The file is missing sizes or values.'); else if (v < min || v > max) throw new Error(`“${label}” in the file must be between ${min} and ${max} ${unit}.`); else if (whole && !Number.isInteger(v)) throw new Error(`“${label}” in the file must be a whole hour.`); r[key] = v as number; } return r as unknown as Room; });
  return { version: 1, kind: 'rooms', name: typeof d.name === 'string' && d.name ? d.name.slice(0, 80) : 'Rooms', rooms };
}
