import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RCWA_2D, solveRCWA2D } from './rcwa-2d.ts';
import { sampleFieldSlice } from './rcwa-field-slice.ts';
import { sampleFieldVolume } from './rcwa-field-volume.ts';

const near = (a, b, tolerance = 4e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);
describe('RCWA field volume', () => {
  for (const polarization of ['s', 'p', 'circular']) test(`${polarization}: a plane wave has unit intensity throughout uniform space`, () => {
    const r = solveRCWA2D({ ...DEFAULT_RCWA_2D, theta: 23, phi: 37, polarization, pillarIndex: 1, gapIndex: 1, substrateIndex: 1 });
    const v = sampleFieldVolume(r, 9);
    v.intensity.forEach(value => near(value, 1)); near(v.intensityPeak, 1);
  });
  test('voxel values and orientation agree with independently reconstructed x-y slices', () => {
    const r = solveRCWA2D({ ...DEFAULT_RCWA_2D, theta: 19, phi: 32, polarization: 'p' });
    const size = 11, volume = sampleFieldVolume(r, size);
    for (const vertical of [0, 3, 5, 8, 10]) {
      const slice = sampleFieldSlice(r, 'xy', 1 - vertical / (size - 1), size, size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const p = 4 * (y * size + x);
        const expected = [0, 1, 2].reduce((sum, c) => sum + slice.real[p + c] ** 2 + slice.imaginary[p + c] ** 2, 0);
        near(volume.intensity[x + size * (vertical + size * y)], expected);
      }
    }
    near(Math.max(...volume.intensity), volume.intensityPeak);
    assert.ok(volume.intensity.some(value => value > 1.1));
    assert.ok(volume.intensity.every(value => Number.isFinite(value) && value >= 0));
  });
  test('progress covers the whole volume and invalid sizes fail explicitly', () => {
    const r = solveRCWA2D(DEFAULT_RCWA_2D), progress = [];
    sampleFieldVolume(r, 5, (done, total) => progress.push([done, total]));
    assert.deepEqual(progress, [[1, 5], [2, 5], [3, 5], [4, 5], [5, 5]]);
    for (const size of [0, 2, 97, 10.5, NaN]) assert.throws(() => sampleFieldVolume(r, size));
  });
});
