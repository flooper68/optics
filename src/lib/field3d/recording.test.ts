import { expect, test } from 'bun:test';
import { around, curve, level, levelAt, pack, read, strength, unpack, wayAt, type Head } from './recording';
const head: Head = { title: 't', x: [0, 1], y: [0, 1], z: [0, 1, 2], mirror: [false, true, true], times: [1, 2, 4, 5], quantities: [{ name: 'a', unit: 'V/m', low: 1, high: 100 }, { name: 'b', unit: 'nT', low: 0, high: 10, even: true }], curves: { times: [0, 1], list: [{ name: 'Voltage', unit: 'V', values: [0, 1] }] }, scene: { bars: [], sources: [], flows: [], along: [], full: 1, travel: 1 }, parts: [], looks: [], run: {} };
test('a packed recording comes back unchanged, also with jumps from dark to bright', () => {
  const frames = [0, 1].map(q => head.times.map((_, t) => Uint8Array.from({ length: 12 }, (_, i) => (i * 91 + t * t * 67 + q * 13) % 256))), back = unpack(pack(head, frames));
  expect(back.frames).toEqual(frames); expect(back.times).toEqual(head.times); expect(back.x).toEqual(head.x);
});
test('times between two stored moments are blended, and the ends hold', () => {
  expect(around(head.times, 3)).toEqual([1, 2, .5]); expect(around(head.times, 0)).toEqual([0, 0, 0]); expect(around(head.times, 9)).toEqual([3, 3, 0]); expect(read([0, 10], [0, 5], 4)).toBeCloseTo(2, 12);
});
test('the colour scale grows in equal factors or in equal steps, and a value finds its step', () => { const [a, b] = head.quantities; expect(strength(b, .25)).toBe(2.5); for (const q of [a, b]) for (const s of [1, 77, 255]) expect(level(q, strength(q, s / 255))).toBe(s); expect(level(a, .5)).toBe(0); expect(level(b, 99)).toBe(255); expect(strength(head.quantities[0], 0)).toBe(1); expect(strength(head.quantities[0], .5)).toBeCloseTo(10, 12); expect(strength(head.quantities[0], 1)).toBeCloseTo(100, 10); });
test('a curve is found by its name', () => { expect(curve(head, 'Voltage')).toEqual([0, 1]); expect(() => curve(head, 'Heat')).toThrow('Heat'); });
test('directions come back, turn in the mirrored half, and shrink while the field turns around', () => {
  const arrows: Head['arrows'] = { x: [0, 1], y: [0, 1], z: [0, 2], every: 2, long: 1, mirror: [[[1, 1, 1], [1, -1, 1], [-1, -1, 1]], [[1, 1, 1], [-1, 1, -1], [1, 1, -1]]] }, frames = [0, 1].map(() => head.times.map(() => new Uint8Array(12).fill(51)));
  const same = (v: number[]) => Int8Array.from({ length: 24 }, (_, i) => v[i % 3]), ways = [[same([0, 127, 0]), same([0, -127, 0])], [same([0, 0, 127]), same([127, 0, 0])]], back = unpack(pack({ ...head, arrows }, frames, ways)), near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
  expect(back.ways).toEqual(ways); expect(levelAt(back, 0, 3, [.3, -.4, 1])).toBeCloseTo(.2, 12); near(wayAt(back, 0, 1, [.5, .5, .5]), [0, 1, 0]); near(wayAt(back, 0, 1, [.5, -.5, .5]), [0, -1, 0]); near(wayAt(back, 0, 1, [.5, -.5, -.5]), [0, 1, 0]); near(wayAt(back, 1, 1, [.5, .5, -.5]), [0, 0, -1]); near(wayAt(back, 0, 2.5, [.5, .5, .5]), [0, 0, 0]);
});
