/**
 * Reflection of flat films and the two angles of ellipsometry.
 *
 * Fields go as exp(−iωt), and p, s and the direction of travel form a right-handed set for every wave, so rp = −rs at normal incidence.
 * ρ = rp/rs = tan Ψ · exp(iΔ) is quoted for exp(+iωt), as in the literature on ellipsometry; that is why Δ is the negative phase here.
 */
import { abs2, add, arg, c, conj, div, exp, mul, root, scale, sub, type C } from './complex';
export type Film = { n: number; k: number; thickness: number };
export type Amplitudes = { rp: C; rs: C };
const RAD = Math.PI / 180, square = (n: number, k: number): C => mul([n, k], [n, k]);
export function film(wavelength: number, theta: number, layers: Film[], substrate: { n: number; k: number }, n0 = 1): Amplitudes {
  const k0 = 2 * Math.PI / wavelength, kx = n0 * Math.sin(theta * RAD), media = [{ n: n0, k: 0, thickness: 0 }, ...layers, { ...substrate, thickness: 0 }].map(m => { const e = square(m.n, m.k); return { e, q: root(sub(e, c(kx * kx))), d: m.thickness }; });
  const face = (i: number, p: boolean): C => { const a = media[i], b = media[i + 1], [u, v] = p ? [mul(b.e, a.q), mul(a.e, b.q)] : [a.q, b.q]; return div(sub(u, v), add(u, v)); };
  // From the bottom up: r = (r₁ + r₂ e^{2iβ}) / (1 + r₁ r₂ e^{2iβ}).
  const run = (p: boolean): C => { let r = face(media.length - 2, p); for (let i = media.length - 3; i >= 0; i--) { const m = media[i + 1], turn = mul(r, exp(mul([0, 2 * k0 * m.d], m.q))), f = face(i, p); r = div(add(f, turn), add(c(1), mul(f, turn))); } return r; };
  return { rp: run(true), rs: run(false) };
}
export type Angles = { psi: number; /** Null where one of the two reflections vanishes. */ delta: number | null };
/** Ψ from 0° to 90° and Δ from 0° to 360°. */
export function angles({ rp, rs }: Amplitudes, dark = 1e-10): Angles {
  const p = Math.sqrt(abs2(rp)), s = Math.sqrt(abs2(rs)); if (p < dark && s < dark) return { psi: NaN, delta: null }; const d = p < dark || s < dark ? null : ((-arg(mul(rp, conj(rs))) / RAD) % 360 + 360) % 360; return { psi: Math.atan2(p, s) / RAD, delta: d };
}
export const ratio = ({ psi, delta }: { psi: number; delta: number }): C => scale([Math.cos(delta * RAD), -Math.sin(delta * RAD)], Math.tan(psi * RAD));
/** The optical constants of a bare surface that would give these two angles. With a film on top the result is not that of any material. */
export function pseudo(psi: number, delta: number, theta: number, n0 = 1): { n: number; k: number } {
  const r = ratio({ psi, delta }), q = div(sub(c(1), r), add(c(1), r)), s = Math.sin(theta * RAD) ** 2, t = Math.tan(theta * RAD) ** 2, e = scale(add(c(1), scale(mul(q, q), t)), s * n0 * n0), m = root(e); return { n: m[0], k: m[1] };
}
/** Light behind a turning analyzer for incident light polarized at 45°, divided by its mean: 1 + a cos 2A + b sin 2A. */
export const analyzer = (psi: number, delta: number) => ({ a: -Math.cos(2 * psi * RAD), b: Math.sin(2 * psi * RAD) * Math.cos(delta * RAD) });
