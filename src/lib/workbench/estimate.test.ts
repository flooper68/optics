import { describe, expect, test } from 'bun:test';
import { estimate } from './estimate';
import data from '../../data/method-traps.json';
describe('error from three results', () => {
  test('finds order and limit of an exact power law', () => { const f = (h: number) => 0.4 + 0.3 * h ** 2, e = estimate([f(1), f(0.5), f(0.25)], 2); if (e.kind !== 'settles') throw new Error(e.kind); expect(e.order).toBeCloseTo(2, 9); expect(e.limit).toBeCloseTo(0.4, 9); expect(e.error).toBeCloseTo(1.25 * 0.3 / 16, 9); });
  test('the example of the page holds the exact value', () => { const [a, b, c] = data.ladder.points.map(p => p.value), e = estimate([a, b, c], 2); if (e.kind !== 'settles') throw new Error(e.kind); expect(Math.abs(c - data.ladder.exact)).toBeLessThan(e.error); expect(Math.abs(e.limit - data.ladder.exact)).toBeLessThan(Math.abs(c - data.ladder.exact) / 5); });
  test('refuses when the result does not settle', () => { expect(estimate([1, 2, 3], 2).kind).toBe('moves'); expect(estimate([1, 2, 4], 2).kind).toBe('moves'); expect(estimate([1, 2, 1.5], 2)).toEqual({ kind: 'swings', error: 1 }); expect(estimate([1, 1, 1], 2).kind).toBe('still'); expect(() => estimate([1, 2, 3], 1)).toThrow(); });
  test('two equal results at the end are not a swing', () => { expect(estimate([0.51, 0.5, 0.5], 2)).toEqual({ kind: 'equal', error: Math.abs(0.5 - 0.51) }); });
});
