import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RCWA } from './rcwa.ts';
import { DEFAULT_ILLUMINATION, beamSpectrum, sampleBeam } from './rcwa-beam.ts';

const beam = { ...DEFAULT_ILLUMINATION, kind: 'beam' };
const uniform = { ...DEFAULT_RCWA, thickness: 0, ridgeIndex: 1, grooveIndex: 1, substrateIndex: 1, harmonics: 1 };
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);

describe('RCWA finite beam', () => {
  test('angular weights normalize the focused amplitude and retain only propagating angles', () => {
    for (const angle of [-75, 0, 75]) {
      const spectrum = beamSpectrum({ ...uniform, angle }, 1, 41);
      near(spectrum.components.reduce((sum, c) => sum + c.weight, 0), 1, 1e-14);
      assert.ok(spectrum.components.every(c => c.weight > 0 && Math.abs(c.angle) < 88));
      assert.equal(spectrum.truncated, angle !== 0);
    }
  });
  for (const polarization of ['TE', 'TM']) {
    test(`${polarization}: focused field matches analytic Gaussian amplitude and phase tilt`, () => {
      const s = { ...uniform, polarization, angle: 20 }, w = beam.radius * s.wavelength;
      const f = sampleBeam(s, beam, 101, 2, { xMin: -3 * w, xMax: 3 * w, zMin: 0, zMax: 100 });
      for (let x = 0; x < f.width; x++) {
        const position = f.xMin + (f.xMax - f.xMin) * x / (f.width - 1);
        const amplitude = Math.exp(-((position / w) ** 2)), phase = 2 * Math.PI / s.wavelength * Math.sin(s.angle * Math.PI / 180) * position;
        near(f.real[x], amplitude * Math.cos(phase), 5e-5);
        near(f.imaginary[x], amplitude * Math.sin(phase), 5e-5);
      }
    });
    test(`${polarization}: transmitted broad-beam centroid follows Snell refraction`, () => {
      const s = { ...uniform, polarization, substrateIndex: 1.5, angle: 30 }, w = 4 * s.wavelength, depth = 3 * s.wavelength;
      const f = sampleBeam(s, { ...beam, radius: 4, samples: 81 }, 241, 2, { xMin: -4 * w, xMax: 4 * w, zMin: depth, zMax: depth + 1 });
      let power = 0, weighted = 0;
      for (let x = 0; x < f.width; x++) {
        const intensity = f.real[x] ** 2 + f.imaginary[x] ** 2;
        power += intensity; weighted += intensity * (f.xMin + (f.xMax - f.xMin) * x / (f.width - 1));
      }
      const expected = depth * Math.tan(Math.asin(Math.sin(Math.PI / 6) / 1.5));
      near(weighted / power, expected, .04 * s.wavelength);
    });
  }
  test('grating beam converges as angular quadrature increases', () => {
    const s = { ...DEFAULT_RCWA, angle: 25, harmonics: 4 };
    const a = sampleBeam(s, { ...beam, samples: 81 }, 49, 31);
    const b = sampleBeam(s, { ...beam, samples: 121 }, 49, 31);
    let error = 0, energy = 0;
    for (let i = 0; i < a.real.length; i++) {
      error += (a.real[i] - b.real[i]) ** 2 + (a.imaginary[i] - b.imaginary[i]) ** 2;
      energy += b.real[i] ** 2 + b.imaginary[i] ** 2;
    }
    assert.ok(Math.sqrt(error / energy) < .025, `Relative field difference ${Math.sqrt(error / energy)}`);
  });
  test('invalid beam settings are rejected', () => {
    for (const radius of [0, NaN, 5]) assert.throws(() => beamSpectrum(uniform, radius, 41));
    for (const samples of [0, 41.5, 200]) assert.throws(() => beamSpectrum(uniform, 2, samples));
  });
});
