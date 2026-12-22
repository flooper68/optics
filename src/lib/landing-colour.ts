/**
 * Approximate screen colours of light. CIE 1931 colour matching functions from the multi-lobe fit of
 * Wyman, Sloan and Shirley, "Simple Analytic Approximations to the CIE XYZ Color Matching Functions",
 * Journal of Computer Graphics Techniques 2(2), 2013. Pure spectral colours lie outside sRGB and are clipped.
 */
const lobe = (w: number, peak: number, low: number, high: number) => Math.exp(-.5 * ((w - peak) / (w < peak ? low : high)) ** 2);
export const matching = (w: number): [number, number, number] => [
  1.056 * lobe(w, 599.8, 37.9, 31) + .362 * lobe(w, 442, 16, 26.7) - .065 * lobe(w, 501.1, 20.4, 26.2),
  .821 * lobe(w, 568.8, 46.9, 40.5) + .286 * lobe(w, 530.9, 16.3, 31.1),
  1.217 * lobe(w, 437, 11.8, 36) + .681 * lobe(w, 459, 26, 13.8),
];
/** CIE XYZ to linear sRGB (IEC 61966-2-1). */
export const toLinear = ([x, y, z]: number[]): [number, number, number] => [
  3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z,
];
export const encode = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055; };
/** Linear sRGB of one wavelength, scaled so its strongest channel is 1. Lifted slightly so deep blue and red stay visible. */
export function spectral(wavelength: number): [number, number, number] {
  const rgb = toLinear(matching(wavelength)).map(v => Math.max(0, v)), top = Math.max(...rgb, 1e-6);
  return rgb.map(v => .04 + .96 * v / top) as [number, number, number];
}
