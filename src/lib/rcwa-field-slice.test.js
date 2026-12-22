import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { solveRCWA2D, sampleField2D, DEFAULT_RCWA_2D, geometry2D } from './rcwa-2d.ts';
import { fieldCoefficientsAtZ, sampleFieldSlice } from './rcwa-field-slice.ts';

const near = (a, b, tolerance = 2e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);
describe('3D RCWA field reconstruction', () => {
  for (const polarization of ['s', 'p', 'circular']) test(`${polarization}: interior field is the analytic plane wave in uniform space`, () => {
    const r = solveRCWA2D({ ...DEFAULT_RCWA_2D, theta: 24, phi: 32, polarization, pillarIndex: 1, gapIndex: 1, substrateIndex: 1 });
    const count = r.orders.length, geometry = geometry2D(r.settings);
    for (const z of [0, 10, 110, 219, 220, 400]) {
      const field = fieldCoefficientsAtZ(r, z, geometry), phase = 2 * Math.PI / r.settings.wavelength * Math.cos(24 * Math.PI / 180) * z;
      for (let i = 0; i < 3 * count; i++) {
        near(field.re[i], r.incident.re[i] * Math.cos(phase) - r.incident.im[i] * Math.sin(phase));
        near(field.im[i], r.incident.re[i] * Math.sin(phase) + r.incident.im[i] * Math.cos(phase));
      }
    }
  });
  test('tangential electric coefficients are continuous at both patterned interfaces', () => {
    const r = solveRCWA2D({ ...DEFAULT_RCWA_2D, theta: 19, phi: 28, polarization: 'p' });
    const g = geometry2D(r.settings), eps = 1e-5;
    for (const [outer, inner] of [[0, eps], [r.settings.thickness, r.settings.thickness - eps]]) {
      const a = fieldCoefficientsAtZ(r, outer, g), b = fieldCoefficientsAtZ(r, inner, g);
      for (let i = 0; i < 2 * r.orders.length; i++) { near(a.re[i], b.re[i]); near(a.im[i], b.im[i]); }
    }
  });
  test('external x-y texture agrees with the existing 2D field plot', () => {
    const r = solveRCWA2D(DEFAULT_RCWA_2D), s = r.settings, z = s.thickness + .25 * s.wavelength;
    const slice = sampleFieldSlice(r, 'xy', (z + s.wavelength) / (s.thickness + 2 * s.wavelength), 17, 19);
    const flat = sampleField2D(r, 'below', .25 * s.wavelength, 17, 19);
    for (let i = 0; i < 17 * 19; i++) for (let c = 0; c < 3; c++) { near(slice.real[4 * i + c], flat.real[c][i]); near(slice.imaginary[4 * i + c], flat.imaginary[c][i]); }
  });
  test('all slice orientations preserve the physical x,y,z mapping', () => {
    const r = solveRCWA2D({ ...DEFAULT_RCWA_2D, theta: 24, phi: 32, pillarIndex: 1, gapIndex: 1, substrateIndex: 1 }), s = r.settings;
    const zero = r.orders.find(o => o.m === 0 && o.n === 0), count = r.orders.length;
    for (const plane of ['xy', 'xz', 'yz']) {
      const position = .6, f = sampleFieldSlice(r, plane, position, 9, 11);
      for (let row = 0; row < f.height; row++) for (let col = 0; col < f.width; col++) {
        const u = col / (f.width - 1), v = row / (f.height - 1);
        const x = (plane === 'yz' ? position - .5 : u - .5) * 3 * s.periodX;
        const y = (plane === 'xy' ? v - .5 : plane === 'xz' ? position - .5 : u - .5) * 3 * s.periodY;
        const z = -s.wavelength + (plane === 'xy' ? position : 1 - v) * (s.thickness + 2 * s.wavelength);
        const phase = 2 * Math.PI / s.wavelength * (zero.kx * x + zero.ky * y + Math.cos(s.theta * Math.PI / 180) * z);
        for (let c = 0; c < 3; c++) {
          const a = r.incident.re[c * count + Math.floor(count / 2)], p = 4 * (row * f.width + col) + c;
          near(f.real[p], a * Math.cos(phase)); near(f.imaginary[p], a * Math.sin(phase));
        }
      }
    }
  });
});
