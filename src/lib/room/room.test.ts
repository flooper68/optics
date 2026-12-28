import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'bun:test';
import { initSync, room } from '../../wasm/optics_core.js';
import { readFile } from '../workbench/storage';
import { DAY, FIELDS, ROOMS, ROOM_PAGES, blankRooms, faults, isoName, isoRoom, issues, layers, parseRooms, toProblem, type Room } from './model';
import { LIMIT, PUBLISHED, against, at, balance, layersOf, patches, stored, summary, sunAt, through, type Report } from './read';

const root = new URL('../../../', import.meta.url).pathname; initSync({ module: readFileSync(`${root}src/wasm/optics_core_bg.wasm`) });
const solve = (r: Room, inside = false): Report => { const v = JSON.parse(room(JSON.stringify(toProblem(r, inside)))); if (v.error) throw new Error(v.error); return v.ok; };

describe('the eighteen rooms', () => {
  const days = Object.fromEntries(ROOMS.map(id => [id, summary(solve(isoRoom(id)))]));
  test('the app gives the solver the same rooms as the tests of the solver', () => {
    const off = ROOMS.map(id => [id, against(days[id], id)] as const), all = off.flatMap(([, v]) => v.map(Math.abs)); expect(off.filter(([, v]) => v.some(d => Math.abs(d) > LIMIT)).map(o => o[0])).toEqual(['A1b']);
    expect(all.filter(v => v <= LIMIT).length).toBe(52); expect(all.reduce((s, v) => s + v, 0) / 54).toBeCloseTo(.145, 3); expect([days.A1b.high, days.A1b.mean, days.A1b.low, days.B1b.high, days.B2b.high].map(v => +v.toFixed(2))).toEqual([34.99, 30.06, 25.89, 29.97, 26.78]);
  });
  test('each room knows its name in the standard', () => { for (const id of ROOMS) { expect(isoName(isoRoom(id))).toBe(id); expect(isoName({ ...isoRoom(id), warmer: 1 })).toBeUndefined(); expect(PUBLISHED[id]).toHaveLength(3); } expect(isoName({ ...isoRoom('B2a'), opens: 20 })).toBe('B2a'); expect(isoName({ ...isoRoom('B2b'), opens: 20 })).toBeUndefined(); });
  test('the balance of a day by hand gives the average of rooms with steady air', () => { for (const id of ROOMS.filter(v => v.endsWith('a') || v.endsWith('c'))) /* A room full of moving air is cooler than its walls, and the formula knows only one temperature. */ expect(Math.abs(balance(isoRoom(id)) - days[id].mean)).toBeLessThan(id.endsWith('a') ? .3 : .8);
    /* With an open window at night the room is much cooler than by day, and then the formula fails by about 1.5 to 2.5 °C. */ for (const id of ROOMS.filter(v => v.endsWith('b'))) { const off = days[id].mean - balance(isoRoom(id)); expect(off).toBeGreaterThan(1); expect(off).toBeLessThan(2.5); }
  });
  test('a covered ceiling hides its concrete, and the averages stay equal', () => {
    const [cover, bare] = ['B1b', 'B2b'].map(id => { const r = isoRoom(id), v = solve(r, true), of = (side: string) => { const s = v.surfaces.find(s => s.side === side && !s.window)!; return stored(s, layersOf(r, s.side)); }; return { day: days[id], ceiling: of('ceiling'), floor: of('floor') }; });
    expect(cover.ceiling).toBeCloseTo(.54, 2); expect(bare.ceiling).toBeCloseTo(3.54, 2); expect(cover.floor).toBeCloseTo(4.55, 2); expect(bare.floor).toBeCloseTo(3.27, 2); expect(Math.abs(cover.day.mean - bare.day.mean)).toBeLessThan(.1); expect(cover.day.warm).toBeCloseTo(5.5, 6); expect(bare.day.warm).toBeCloseTo(10 / 3, 6);
  });
});
describe('files', () => {
  test('rooms survive saving and opening', () => { const d = blankRooms(); expect(parseRooms(JSON.stringify(d))).toEqual(d); expect(readFile(JSON.stringify(d))).toEqual({ rooms: d }); for (const make of Object.values(ROOM_PAGES)) for (const e of make().examples) { expect(issues(e.doc)).toEqual([]); expect(parseRooms(JSON.stringify(e.doc))).toEqual(e.doc); } });
  test('damaged files are refused in words', () => { const d = blankRooms(), with_ = (o: object) => () => parseRooms(JSON.stringify({ ...d, rooms: [{ ...d.rooms[0], ...o }] })); expect(with_({ high: 9 })).toThrow('between 2 and 4 m'); expect(with_({ ceiling: 'gold' })).toThrow('unknown'); expect(with_({ day: '1' })).toThrow('missing sizes'); expect(with_({ night: undefined })).toThrow('missing sizes'); expect(() => parseRooms(JSON.stringify({ ...d, rooms: [{}] }))).toThrow('missing sizes'); expect(with_({ opens: 18.5 })).toThrow('whole hour'); expect(() => parseRooms(JSON.stringify({ ...d, rooms: [] }))).toThrow('one or two'); expect(() => parseRooms('{')).toThrow('JSON'); });
});
test('the solver takes the whole range of every value', () => { const base = isoRoom('B2b'); for (const { key, min, max, only } of FIELDS) for (const v of only ? only.map(o => o[0]) : [min, max]) { let r = { ...base, [key]: v } as Room; if (key === 'wide' || key === 'windowWide') r = { ...r, wide: Math.max(r.wide, key === 'wide' ? 0 : r.windowWide + .2), windowWide: Math.min(r.windowWide, key === 'wide' ? r.wide - .2 : 99) }; if (key === 'high' || key === 'windowHigh') r = { ...r, high: Math.max(r.high, key === 'high' ? 0 : r.windowHigh + .2), windowHigh: Math.min(r.windowHigh, key === 'high' ? r.high - .2 : 99) }; expect(faults(r)).toEqual([]); const s = summary(solve(r)); expect(s.high >= s.mean && s.mean >= s.low).toBe(true); } });
test('a window that does not fit is named', () => { expect(faults({ ...isoRoom('B2b'), windowWide: 4 })[0]).toContain('only 3.6 m'); expect(faults({ ...isoRoom('B2b'), windowHigh: 3 })[0]).toContain('only 2.8 m'); });
describe('sun', () => {
  test('it stands where the solver has it', () => { const s = readFileSync(`${root}core/src/sim/sun.rs`, 'utf8'); expect(s).toContain('0.006918'); expect(DAY).toBe(196); const noon = sunAt(52, 12), up = Math.asin(noon[2]) * 180 / Math.PI; expect(up).toBeGreaterThan(59); expect(up).toBeLessThan(60); expect(noon[1]).toBeLessThan(0); expect(Math.abs(noon[0])).toBeLessThan(1e-12); expect(sunAt(52, 18)[0]).toBeLessThan(-.9); expect(Math.hypot(...sunAt(40, 15))).toBeCloseTo(1, 9); });
  test('light through two sheets adds up', () => { const { through: t, taken } = through([{ through: .2, back: .5 }, { through: .84, back: .08 }]), back = .5 + .04 * .08 / (1 - .5 * .08); expect(t).toBeCloseTo(.2 * .84 / (1 - .5 * .08), 12); expect(t + taken[0] + taken[1] + back).toBeCloseTo(1, 12); });
  test('the patch of light stays in the room and its light comes through the window', () => { const r = isoRoom('B2b'); expect(patches(r, sunAt(52, 11))).toEqual([]); const wall = layers(r).west.reduce((s, l) => s + l[0], 0); for (let h = 13.5; h < 19.5; h += .5) { const sun = sunAt(52, h), list = patches(r, sun); expect(list.length).toBeGreaterThan(0); for (const { points } of list) for (const p of points) { p.forEach((v, k) => { expect(v).toBeGreaterThan(-1e-9); expect(v).toBeLessThan([r.deep, r.wide, r.high][k] + 1e-9); }); /* The light passes the inner and the outer edge of the opening in the wall. */ for (const face of [0, -wall]) { const t = (face - p[0]) / sun[0], y = p[1] + sun[1] * t, z = p[2] + sun[2] * t; expect(y).toBeGreaterThan(.05 - 1e-9); expect(y).toBeLessThan(3.55 + 1e-9); expect(z).toBeGreaterThan(.4 - 1e-9); expect(z).toBeLessThan(2.4 + 1e-9); } } } });
});
test('a day repeats, so midnight has one value', () => { const v = Array.from({ length: 144 }, (_, i) => i); expect(at(v, 0)).toBe(143); expect(at(v, 24)).toBe(143); expect(at(v, 1)).toBe(5); expect(at(v, 1 / 12)).toBeCloseTo(71.5); });
