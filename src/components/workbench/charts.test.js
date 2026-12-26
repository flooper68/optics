import { expect, test } from 'bun:test';
import { percent } from './charts';

test('a share of the light keeps what is missing from 0 and 100%', () => {
  const shown = [0.9964, 0.99994, 0.999972, 0.9995, 1, 0.1372, 0.0000612, 0, -1e-12, -0.02].map(percent);
  expect(shown).toEqual(['99.6%', '99.994%', '99.997%', '99.95%', '100%', '13.7%', '0.006%', '0%', '0%', '−2.0%']);
});
