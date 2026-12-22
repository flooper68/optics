import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fixtures from './rcwa-reference.json' with { type: 'json' };
import { DEFAULT_RCWA, solveRCWA, sampleField } from './rcwa.ts';

const close = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
const solve = (overrides = {}) => solveRCWA({ ...DEFAULT_RCWA, ...overrides });

describe('1D RCWA', () => {
  for (const [i, fixture] of fixtures.entries()) test(`matches original NanoEM per-order powers, fixture ${i + 1} (${fixture.settings.polarization})`, () => {
    const result = solveRCWA(fixture.settings);
    result.orders.forEach((order, j) => {
      close(order.reflection, fixture.orders[j].reflection, 1e-9);
      close(order.transmission, fixture.orders[j].transmission, 1e-9);
    });
  });

  for (const polarization of ['TE', 'TM']) {
    test(`${polarization}: zero height agrees with Fresnel at normal and oblique incidence`, () => {
      for (const angle of [0, 17, 56]) {
        const s = { ...DEFAULT_RCWA, polarization, angle, thickness: 0 };
        const kx = s.incidentIndex * Math.sin(angle * Math.PI / 180);
        const y0 = Math.sqrt(s.incidentIndex ** 2 - kx ** 2) / (polarization === 'TM' ? s.incidentIndex ** 2 : 1);
        const y1 = Math.sqrt(s.substrateIndex ** 2 - kx ** 2) / (polarization === 'TM' ? s.substrateIndex ** 2 : 1);
        const expected = ((y0 - y1) / (y0 + y1)) ** 2, result = solveRCWA(s);
        close(result.reflection, expected); close(result.transmission, 1 - expected);
        result.orders.filter(o => o.order !== 0).forEach(o => close(o.reflection + o.transmission, 0));
      }
    });
    test(`${polarization}: analytic uniform film including fill endpoints`, () => {
      for (const angle of [0, 32]) for (const thickness of [50, 200, 800]) for (const fill of [0, .5, 1]) {
        const filmIndex = 1.8, substrateIndex = 1.5, kx = Math.sin(angle * Math.PI / 180);
        const q = [1, filmIndex, substrateIndex].map(index => Math.sqrt(index ** 2 - kx ** 2));
        const y = q.map((value, i) => value / (polarization === 'TM' ? [1, filmIndex, substrateIndex][i] ** 2 : 1));
        const r01 = (y[0] - y[1]) / (y[0] + y[1]), r12 = (y[1] - y[2]) / (y[1] + y[2]);
        const phase = 4 * Math.PI * q[1] * thickness / DEFAULT_RCWA.wavelength;
        const expected = (r01 ** 2 + r12 ** 2 + 2 * r01 * r12 * Math.cos(phase)) / (1 + (r01 * r12) ** 2 + 2 * r01 * r12 * Math.cos(phase));
        const result = solve({ polarization, angle, thickness, fill, ridgeIndex: fill === 0 ? 2.5 : filmIndex, grooveIndex: fill === 1 ? 1 : filmIndex });
        close(result.reflection, expected); close(result.transmission, 1 - expected);
      }
    });
    test(`${polarization}: normal incidence gives symmetric ± diffraction orders`, () => {
      const result = solve({ polarization, period: 1400 });
      for (let i = 0; i < result.orders.length; i++) {
        const reverse = result.orders.at(-i - 1);
        close(result.orders[i].reflection, reverse.reflection);
        close(result.orders[i].transmission, reverse.transmission);
      }
    });
    test(`${polarization}: exact grazing modes, homogeneous media, and zero height stay finite`, () => {
      for (const thickness of [0, 300, 1000]) {
        const result = solve({ polarization, wavelength: 700, period: 700, incidentIndex: 1, substrateIndex: 1, ridgeIndex: 1, grooveIndex: 1, thickness });
        close(result.reflection, 0); close(result.transmission, 1);
        assert.ok(result.warnings.some(w => w.includes('cutoff')));
      }
    });
    test(`${polarization}: total internal reflection at a bare interface`, () => {
      const result = solve({ polarization, incidentIndex: 1.5, substrateIndex: 1, thickness: 0, angle: 60 });
      close(result.reflection, 1); close(result.transmission, 0);
    });
    test(`${polarization}: broad parameter sample conserves power without normalization`, () => {
      for (let i = 0; i < 24; i++) {
        const result = solve({ polarization, angle: -60 + i * 5, wavelength: 351 + i * 31, period: 230 + i * 51,
          thickness: i * 41, fill: .05 + (i % 9) * .1, ridgeIndex: 1.4 + (i % 7) * .4, harmonics: 3 + i % 8 });
        close(result.reflection + result.transmission, 1, 1e-7);
        assert.ok(result.orders.every(o => o.reflection >= 0 && o.transmission >= 0));
      }
    });
    test(`${polarization}: field reconstruction in uniform space equals a travelling plane wave`, () => {
      const result = solve({ polarization, incidentIndex: 1, substrateIndex: 1, ridgeIndex: 1, grooveIndex: 1, angle: 20 });
      const field = sampleField(result, 20, 18), s = result.settings;
      for (let row = 0; row < field.height; row++) for (let col = 0; col < field.width; col++) {
        const z = field.zMin + (field.zMax - field.zMin) * row / (field.height - 1);
        const x = (-1.5 + 3 * col / (field.width - 1)) * s.period;
        const phase = 2 * Math.PI / s.wavelength * (Math.sin(s.angle * Math.PI / 180) * x + Math.cos(s.angle * Math.PI / 180) * z);
        close(field.real[row * field.width + col], Math.cos(phase));
        close(field.imaginary[row * field.width + col], Math.sin(phase));
      }
    });
  }
  test('TM Brewster angle eliminates reflection', () => {
    close(solve({ polarization: 'TM', thickness: 0, angle: Math.atan(1.5) * 180 / Math.PI }).reflection, 0);
  });
  test('invalid inputs fail explicitly', () => {
    for (const invalid of [{ wavelength: 0 }, { fill: 1.1 }, { ridgeIndex: NaN }, { thickness: -1 }, { harmonics: 1.5 }, { angle: 90 }]) assert.throws(() => solve(invalid));
  });
  test('insufficient truncation warns about omitted propagating orders', () => {
    assert.ok(solve({ harmonics: 1, period: 1600, wavelength: 350 }).warnings.some(w => w.includes('outside')));
  });
});
