/**
 * Scattering from a sharp tip above a flat sample, in the finite dipole model.
 *
 * The tip is a long spheroid with the length 2L and the radius r at its end. Its image in the sample drives it again, and that part
 * depends on the height. The tip taps, and the detector keeps one overtone of the tapping, because the light from the shaft of the tip hardly changes.
 */
import { abs2, add, arg, c, cis, div, mul, scale, sub, type C } from './complex';
export type Tip = { /** Radius of the end in nm. */ radius: number; /** Half the length of the spheroid in nm. */ half: number; /** Swing of the tapping in nm: the tip moves by twice as much. */ swing: number };
/** Share of the charge at the end of the tip that takes part. It is fitted to measurements in the literature. */
const G: C = scale(cis(0.06), 0.7);
/** Reflection of a field that varies over distances far below the wavelength. */
export const image = (sample: C, above: C = c(1)): C => div(sub(sample, above), add(sample, above));
/** How strongly the image of a charge acts back on the tip. */
const act = (z: number, t: Tip, q: number): C => scale(sub(G, c((t.radius + 2 * z + q) / (2 * t.half))), Math.log(4 * t.half / (t.radius + 4 * z + 2 * q)) / Math.log(4 * t.half / t.radius));
/** Polarizability of the tip at a height, divided by that far from any sample. */
export function answer(z: number, beta: C, t: Tip): C {
  const f0 = act(z, t, 1.31 * t.half * t.radius / (t.half + 2 * t.radius)), f1 = act(z, t, t.radius / 2); return add(c(1), div(mul(f0, beta), scale(sub(c(1), mul(f1, beta)), 2)));
}
/** One overtone of the signal while the tip taps between `z` and `z` + twice the swing. */
export function overtone(n: number, z: number, beta: C, t: Tip, steps = 256): C {
  let s = c(0); for (let i = 0; i < steps; i++) { const a = 2 * Math.PI * i / steps; s = add(s, mul(answer(z + t.swing * (1 + Math.cos(a)), beta, t), cis(n * a))); } return scale(s, 1 / steps);
}
/** Signal of a sample divided by that of a reference, as size and phase in degrees. The light that reaches the tip over the sample's surface is left out. */
export function contrast(n: number, z: number, sample: C, reference: C, t: Tip) { const q = div(overtone(n, z, image(sample), t), overtone(n, z, image(reference), t)); return { size: Math.sqrt(abs2(q)), phase: arg(q) * 180 / Math.PI }; }
