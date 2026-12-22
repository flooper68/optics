import { geometry2D, type RCWA2DResult } from './rcwa-2d';
import { zeros, eye, plus, times, solve, slab, type Dense } from './rcwa-2d-math';

export type SlicePlane = 'xy' | 'xz' | 'yz';
export interface FieldSlice {
  width: number; height: number; real: Float32Array; imaginary: Float32Array;
  peak: number; intensityPeak: number; plane: SlicePlane; position: number;
}

/** Full electric Fourier coefficients at physical z (nm), including the layer. */
export function fieldCoefficientsAtZ(result: RCWA2DResult, z: number, geometry?: ReturnType<typeof geometry2D>): Dense {
  const s = result.settings, count = result.orders.length, k0 = 2 * Math.PI / s.wavelength;
  if (z <= 0 || z >= s.thickness) {
    const above = z <= 0, index = above ? s.incidentIndex : s.substrateIndex;
    const distance = above ? -z : z - s.thickness, outgoing = above ? result.reflected : result.transmitted;
    const field = zeros(3 * count, 1);
    for (let i = 0; i < count; i++) {
      const o = result.orders[i], q2 = index ** 2 - o.kx ** 2 - o.ky ** 2;
      const q = Math.sqrt(Math.abs(q2)), phase = q2 > 0 ? q * k0 * distance : 0, decay = q2 < 0 ? Math.exp(-q * k0 * distance) : 1;
      const cr = decay * Math.cos(phase), ci = decay * Math.sin(phase);
      for (let c = 0; c < 3; c++) {
        const p = c * count + i, re = outgoing.re[p], im = outgoing.im[p];
        field.re[p] = re * cr - im * ci; field.im[p] = re * ci + im * cr;
        if (above && o.m === 0 && o.n === 0) {
          field.re[p] += result.incident.re[p] * Math.cos(phase) + result.incident.im[p] * Math.sin(phase);
          field.im[p] += result.incident.im[p] * Math.cos(phase) - result.incident.re[p] * Math.sin(phase);
        }
      }
    }
    return field;
  }
  const model = geometry ?? geometry2D(s), size = 2 * count;
  const upper = slab(model.g, k0 * z), lower = slab(model.g, k0 * (s.thickness - z));
  const fromBelow = times(lower.tBack, result.bottomBackward);
  const forward = solve(plus(eye(size), times(upper.rBack, lower.r), -1), plus(times(upper.t, result.topForward), times(upper.rBack, fromBelow)));
  const backward = plus(times(lower.r, forward), fromBelow);
  const tangential = plus(forward, backward), difference = plus(forward, backward, -1);
  // H = J(forward - backward), J=[0,-I;I,0]. Ez=epsilon^-1(Ky Hx-Kx Hy).
  const normalDisplacement = zeros(count, 1);
  for (let i = 0; i < count; i++) {
    normalDisplacement.re[i] = -result.orders[i].ky * difference.re[count + i] - result.orders[i].kx * difference.re[i];
    normalDisplacement.im[i] = -result.orders[i].ky * difference.im[count + i] - result.orders[i].kx * difference.im[i];
  }
  const ez = times(model.inversePermittivity, normalDisplacement), field = zeros(3 * count, 1);
  field.re.set(tangential.re); field.im.set(tangential.im);
  field.re.set(ez.re, 2 * count); field.im.set(ez.im, 2 * count);
  return field;
}

/** Coefficients are solved once per depth, then reconstructed across the slice. */
export function sampleFieldSlice(result: RCWA2DResult, plane: SlicePlane, position: number, width = 128, height = 96): FieldSlice {
  if (!['xy', 'xz', 'yz'].includes(plane) || !Number.isFinite(position) || position < 0 || position > 1) throw new Error('Invalid field slice.');
  const s = result.settings, count = result.orders.length, k0 = 2 * Math.PI / s.wavelength;
  const real = new Float32Array(width * height * 4), imaginary = new Float32Array(width * height * 4);
  const geometry = geometry2D(s);
  const zAt = (v: number) => -s.wavelength + v * (s.thickness + 2 * s.wavelength);
  const horizontal = plane === 'xy' ? fieldCoefficientsAtZ(result, zAt(position), geometry) : null;
  let peak = 0, intensityPeak = 0;
  for (let row = 0; row < height; row++) {
    // Texture v increases upward: positive y in xy, upward (-z) in vertical slices.
    const v = row / (height - 1), z = plane === 'xy' ? zAt(position) : zAt(1 - v);
    const coefficients = horizontal ?? fieldCoefficientsAtZ(result, z, geometry);
    for (let col = 0; col < width; col++) {
      const u = col / (width - 1), x = (plane === 'yz' ? position - .5 : u - .5) * 3 * s.periodX;
      const y = (plane === 'xy' ? v - .5 : plane === 'xz' ? position - .5 : u - .5) * 3 * s.periodY;
      const p = 4 * (row * width + col);
      for (let i = 0; i < count; i++) {
        const phase = k0 * (result.orders[i].kx * x + result.orders[i].ky * y), cr = Math.cos(phase), ci = Math.sin(phase);
        for (let c = 0; c < 3; c++) {
          const q = c * count + i;
          real[p + c] += coefficients.re[q] * cr - coefficients.im[q] * ci;
          imaginary[p + c] += coefficients.re[q] * ci + coefficients.im[q] * cr;
        }
      }
      let intensity = 0;
      for (let c = 0; c < 3; c++) { const magnitude = real[p + c] ** 2 + imaginary[p + c] ** 2; intensity += magnitude; peak = Math.max(peak, Math.sqrt(magnitude)); }
      intensityPeak = Math.max(intensityPeak, intensity);
      real[p + 3] = imaginary[p + 3] = 1;
    }
  }
  return { width, height, real, imaginary, peak, intensityPeak, plane, position };
}
