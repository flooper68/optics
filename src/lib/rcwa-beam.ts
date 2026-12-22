import { sampleField, solveRCWA, type RCWASettings, type FieldBounds, type FieldGrid } from './rcwa';

export interface Illumination { kind: 'plane' | 'beam'; radius: number; samples: number }
export const DEFAULT_ILLUMINATION: Illumination = { kind: 'plane', radius: 2, samples: 81 };

/**
 * Angular spectrum of a 2D monochromatic beam, uniform along the grooves.
 * At z=0: F_inc(x) = exp(-(x/w)^2) exp(i k0 Kc x), before spectral truncation.
 * radius is the 1/e amplitude radius along the interface, expressed in vacuum λ.
 * Uniform midpoint quadrature in K=kx/k0, restricted to forward propagating waves.
 */
export function beamSpectrum(s: RCWASettings, radius: number, samples: number) {
  if (!Number.isFinite(radius) || radius < 1 || radius > 4) throw new Error('Beam radius must be between 1 and 4 wavelengths.');
  if (!Number.isInteger(samples) || samples < 21 || samples > 121) throw new Error('Use 21–121 angular samples.');
  const k0w = 2 * Math.PI * radius, center = s.incidentIndex * Math.sin(s.angle * Math.PI / 180);
  const span = 6 / k0w, limit = s.incidentIndex * Math.sin(88 * Math.PI / 180);
  const low = Math.max(-limit, center - span), high = Math.min(limit, center + span);
  if (high <= low) throw new Error('The beam has no incident propagating angular components.');
  const amplitude = (k: number) => Math.exp(-(((k - center) * k0w / 2) ** 2));
  const components = Array.from({ length: samples }, (_, i) => {
    const k = low + (i + .5) * (high - low) / samples;
    return { angle: Math.asin(k / s.incidentIndex) * 180 / Math.PI, weight: amplitude(k) };
  });
  const sum = components.reduce((total, component) => total + component.weight, 0);
  components.forEach(component => { component.weight /= sum; });
  const truncated = (low > center - span && amplitude(low) > .001) || (high < center + span && amplitude(high) > .001);
  return { components, truncated };
}

/** Coherent sum of complex RCWA fields, never a sum of intensities or an envelope mask. */
export function sampleBeam(s: RCWASettings, illumination: Illumination, width = 320, height = 200, bounds?: FieldBounds): FieldGrid {
  const { components, truncated } = beamSpectrum(s, illumination.radius, illumination.samples);
  const radius = illumination.radius * s.wavelength, depth = 3 * s.wavelength;
  const halfWidth = 3 * radius + depth * Math.abs(Math.tan(s.angle * Math.PI / 180));
  const viewport = bounds ?? { xMin: -halfWidth, xMax: halfWidth, zMin: -depth, zMax: s.thickness + depth };
  const real = new Float64Array(width * height), imaginary = new Float64Array(width * height);
  const warnings = new Set<string>();
  if (truncated) warnings.add('The angular spectrum is clipped to propagating waves below 88°. At this angle and width the incident profile departs from an ideal Gaussian.');
  for (const component of components) {
    const result = solveRCWA({ ...s, angle: component.angle });
    if (result.balanceError > 1e-6) throw new Error('An angular component failed power balance. Try a nearby angle or width.');
    result.warnings.forEach(warning => warnings.add(warning));
    const field = sampleField(result, width, height, viewport);
    for (let i = 0; i < real.length; i++) {
      real[i] += component.weight * field.real[i];
      imaginary[i] += component.weight * field.imaginary[i];
    }
  }
  const shortest = s.wavelength / Math.max(s.incidentIndex, s.substrateIndex, s.ridgeIndex, s.grooveIndex);
  if (Math.max((viewport.xMax - viewport.xMin) / (width - 1), (viewport.zMax - viewport.zMin) / (height - 1)) > shortest / 4) {
    warnings.add('The field image has fewer than four pixels per shortest material wavelength. Fine wave fringes may be undersampled; reduce the width or angle.');
  }
  let peak = 0;
  for (let i = 0; i < real.length; i++) peak = Math.max(peak, Math.hypot(real[i], imaginary[i]));
  return { ...viewport, width, height, real, imaginary, peak, beam: {
    samples: components.length, radius, minAngle: components[0].angle,
    maxAngle: components.at(-1)!.angle, warnings: [...warnings],
  } };
}
