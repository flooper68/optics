import { geometry2D, type RCWA2DResult } from './rcwa-2d';
import { fieldCoefficientsAtZ } from './rcwa-field-slice';

export interface FieldVolume { size: number; intensity: Float32Array; intensityPeak: number }

/**
 * Sample |E|² on the same physical box as the slices: 3×3 cells, one vacuum
 * wavelength above and below the layer. Texture axes are Three.js (x,-z,y).
 * Complex Fourier amplitudes are summed before taking their squared magnitude.
 */
export function sampleFieldVolume(result: RCWA2DResult, size = 48, progress?: (done: number, total: number) => void): FieldVolume {
  if (!Number.isInteger(size) || size < 3 || size > 96) throw new Error('Use a volume grid with 3–96 samples per axis.');
  const s = result.settings, count = result.orders.length, geometry = geometry2D(s), k0 = 2 * Math.PI / s.wavelength;
  const intensity = new Float32Array(size ** 3), planeSize = size * size;
  // The lateral Fourier basis is independent of depth; reuse its trigonometry.
  const cosine = new Float64Array(planeSize * count), sine = new Float64Array(planeSize * count);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let i = 0; i < count; i++) {
    const phase = k0 * (result.orders[i].kx * 3 * s.periodX * (x / (size - 1) - .5) + result.orders[i].ky * 3 * s.periodY * (y / (size - 1) - .5));
    const p = (y * size + x) * count + i; cosine[p] = Math.cos(phase); sine[p] = Math.sin(phase);
  }
  let intensityPeak = 0;
  for (let vertical = 0; vertical < size; vertical++) {
    const z = s.thickness + s.wavelength - vertical / (size - 1) * (s.thickness + 2 * s.wavelength);
    const field = fieldCoefficientsAtZ(result, z, geometry);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const start = (y * size + x) * count;
      let value = 0;
      for (let c = 0; c < 3; c++) {
        let re = 0, im = 0;
        for (let i = 0; i < count; i++) {
          const cr = cosine[start + i], ci = sine[start + i], p = c * count + i;
          re += field.re[p] * cr - field.im[p] * ci; im += field.re[p] * ci + field.im[p] * cr;
        }
        value += re * re + im * im;
      }
      if (!Number.isFinite(value)) throw new Error('The volume contains a non-finite field value. Try fewer harmonics or a nearby setting.');
      intensity[x + size * (vertical + size * y)] = value;
      intensityPeak = Math.max(intensityPeak, value);
    }
    progress?.(vertical + 1, size);
  }
  return { size, intensity, intensityPeak };
}
