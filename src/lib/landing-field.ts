import { beamSpectrum } from './rcwa-beam';
import { solveRCWA, type FieldBounds, type RCWASettings } from './rcwa';
import { propagate, root, complex } from './rcwa-math';

/** The home page's grating: glass ridges on glass, lit from air. Lengths in nm. */
export const HERO: RCWASettings = {
  wavelength: 490, period: 1150, thickness: 490, fill: .5, angle: 0, ridgeIndex: 1.5, grooveIndex: 1, incidentIndex: 1, substrateIndex: 1.5, harmonics: 6, polarization: 'TE',
};
export const HERO_BOUNDS: FieldBounds = { xMin: -8000, xMax: 8000, zMin: -6500, zMax: 9500 };
export const HERO_GRID = { width: 280, height: 360 };
export const HERO_BEAM = { radius: 2.4, samples: 31 };

export interface HeroField { wavelength: number; width: number; height: number; /** real and imaginary part, interleaved, divided by the incident peak */ field: Float32Array; orders: { order: number; share: number; angle: number }[]; reflection: number }

/**
 * The same coherent sum as sampleBeam (rcwa-beam.ts), arranged so that it is fast enough to follow a slider:
 * every order of every angular component is a function of z times a function of x, so each needs one pass over the grid.
 */
export function heroField(s: RCWASettings, bounds = HERO_BOUNDS, { width, height } = HERO_GRID, beam = HERO_BEAM): HeroField {
  const field = new Float32Array(width * height * 2), k0 = 2 * Math.PI / s.wavelength, length = s.thickness;
  const dx = (bounds.xMax - bounds.xMin) / (width - 1), dz = (bounds.zMax - bounds.zMin) / (height - 1);
  const zRe = new Float64Array(height), zIm = new Float64Array(height), xRe = new Float64Array(width), xIm = new Float64Array(width);
  for (const { angle, weight } of beamSpectrum(s, beam.radius, beam.samples).components) {
    const r = solveRCWA({ ...s, angle }), n = r.kx.length, { w, q, a, b, linear } = r.modes;
    for (let i = 0; i < n; i++) {
      const above = root(s.incidentIndex ** 2 - r.kx[i] ** 2), below = root(s.substrateIndex ** 2 - r.kx[i] ** 2);
      for (let row = 0; row < height; row++) {
        const z = bounds.zMin + dz * row;
        let re = 0, im = 0;
        const add = (u: { re: number; im: number }, v: { re: number; im: number }, k = 1) => { re += k * (u.re * v.re - u.im * v.im); im += k * (u.re * v.im + u.im * v.re); };
        if (z < 0) {
          add(r.reflected[i], propagate(above, -k0 * z));
          if (i === s.harmonics) add(complex(1), propagate(above, k0 * z));
        } else if (z > length) add(r.transmitted[i], propagate(below, k0 * (z - length)));
        else for (let j = 0; j < n; j++) {
          if (linear[j]) { add(a[j], complex(1), w[i][j]); add(b[j], complex(k0 * z), w[i][j]); }
          else { add(a[j], propagate(q[j], k0 * z), w[i][j]); add(b[j], propagate(q[j], k0 * (length - z)), w[i][j]); }
        }
        zRe[row] = weight * re; zIm[row] = weight * im;
      }
      for (let x = 0; x < width; x++) { const p = k0 * r.kx[i] * (bounds.xMin + dx * x); xRe[x] = Math.cos(p); xIm[x] = Math.sin(p); }
      for (let row = 0; row < height; row++) {
        const re = zRe[row], im = zIm[row];
        if (re * re + im * im < 1e-12) continue;
        for (let x = 0, o = row * width * 2; x < width; x++, o += 2) { field[o] += re * xRe[x] - im * xIm[x]; field[o + 1] += re * xIm[x] + im * xRe[x]; }
      }
    }
  }
  const plane = solveRCWA(s);
  return {
    wavelength: s.wavelength, width, height, field, reflection: plane.reflection,
    orders: plane.orders.filter(o => o.transmissionAngle !== null).map(o => ({ order: o.order, share: o.transmission, angle: o.transmissionAngle! })),
  };
}
