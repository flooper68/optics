import { expect, test } from 'bun:test';
import { percent } from './charts';

test('a share of the light keeps what is missing from 0 and 100%', () => {
  const shown = [0.9964, 0.99994, 0.999972, 0.9995, 0.9986, 0.0015, 1, 0.1372, 0.0000612, 0, -1e-12, -0.02].map(percent);
  expect(shown).toEqual(['99.64%', '99.9940%', '99.9972%', '99.950%', '99.86%', '0.15%', '100%', '13.7%', '0.0061%', '0%', '0%', '−2.0%']);
});
