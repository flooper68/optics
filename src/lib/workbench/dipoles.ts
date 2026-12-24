/** Light of a dipole in the plane of a flat stack, such as an excited quantum well between two mirrors. */
import type { Structure } from './model';

type C = readonly [number, number];
/** Index and thickness in nm, the layer nearest to the dipole first. */
export type Side = { layers: (readonly [number, number])[]; outside: number };
export type Host = { index: number; above: Side; below: Side };

const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]], mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, one: C = [1, 0];
/** Root with a part along +i that is not negative: waves that decay away from the dipole. */
const root = ([a, b]: C): C => { const r = Math.hypot(a, b), x = Math.sqrt(Math.max(0, (r + a) / 2)) * (b < 0 ? -1 : 1); return [x, Math.sqrt(Math.max(0, (r - a) / 2))]; };
const along = (n: number, k: number, q: C) => root(sub([(n * k) ** 2, 0], mul(q, q)));
/** Magnetic over electric field along the layers, for one direction and polarization. */
const admittance = (n: number, k: number, q: C, tm: boolean): C => { const z = along(n, k, q); return tm ? div([n * n * k, 0], z) : div(z, [k, 0]); };
/** Reflection of the electric field along the layers, seen by the dipole. */
function reflection(side: Side, host: number, k: number, q: C, tm: boolean): C {
  let y = admittance(side.outside, k, q, tm);
  for (const [n, d] of [...side.layers].reverse()) { const a = admittance(n, k, q, tm), p = mul([2 * d, 0], along(n, k, q)), size = Math.exp(-p[1]), x = mul(div(sub(a, y), add(a, y)), [size * Math.cos(p[0]), size * Math.sin(p[0])]); y = mul(a, div(sub(one, x), add(one, x))); }
  const a = admittance(host, k, q, tm); return div(sub(a, y), add(a, y));
}
/** The two sides of the layer made of `material` in a flat structure, seen from its middle. Every index must be a constant, and absorption is left out. */
export function hostOf(s: Structure, material: string): Host | null {
  const n = (id: string) => { const m = s.materials.find(v => v.id === id)?.model; return m?.kind === 'constant' ? m.n : NaN; }, at = s.layers.findIndex(l => l.material === material); if (at < 0) return null;
  const list = s.layers.map(l => [n(l.material), l.thickness] as const), half = [list[at][0], list[at][1] / 2] as const;
  return { index: list[at][0], above: { layers: [half, ...list.slice(0, at).reverse()], outside: n(s.superstrate) }, below: { layers: [half, ...list.slice(at + 1)], outside: n(s.substrate) } };
}
/** What both sides together take from a sheet of dipoles that all swing in step: J = (Y above + Y below) · E. */
export function load(h: Host, wavelength: number): C {
  const k = 2 * Math.PI / wavelength, side = (s: Side) => { const r = reflection(s, h.index, k, [0, 0], false); return mul([h.index, 0], div(sub(one, r), add(one, r))); }; return add(side(h.above), side(h.below));
}
/** Power of one dipole over all directions, divided by its power in the plain material around it. The sum runs below the real axis, so it passes no guided wave. */
export function power(h: Host, wavelength: number, steps = 3000): number {
  const k = 2 * Math.PI / wavelength, end = 6; let sum = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps * end, bend = t < 2, u: C = [t, bend ? -0.08 * Math.sin(Math.PI * t / 2) : 0], du: C = [1, bend ? -0.04 * Math.PI * Math.cos(Math.PI * t / 2) : 0], q = mul(u, [h.index * k, 0]), c = div(along(h.index, k, q), [h.index * k, 0]); let g: C = [0, 0];
    for (const tm of [false, true]) { const a = reflection(h.above, h.index, k, q, tm), b = reflection(h.below, h.index, k, q, tm), e = div(mul(add(one, a), add(one, b)), sub(one, mul(a, b))); g = add(g, tm ? mul(mul(c, c), e) : e); }
    sum += mul(mul(div(u, c), g), du)[0];
  }
  return 0.75 * sum * end / steps;
}
/** Light that leaves through the upper side per unit of sin θ, as a share of the power in plain material. θ is the direction outside, in radians. */
export function leaving(h: Host, wavelength: number, theta: number): number {
  const k = 2 * Math.PI / wavelength, s = Math.sin(theta) * h.above.outside, q: C = [s * k, 0]; let sum = 0;
  for (const tm of [false, true]) { const a = reflection(h.above, h.index, k, q, tm), b = reflection(h.below, h.index, k, q, tm), y = admittance(h.index, k, q, tm), e = div(mul(add(one, a), add(one, b)), mul([2, 0], mul(y, sub(one, mul(a, b))))); sum += (e[0] ** 2 + e[1] ** 2) * mul(y, div(sub(one, a), add(one, a)))[0]; }
  // Plain material: ∫ (1 / 2Y) u du over both polarizations is 2n/3 of the same units.
  return sum * s * h.above.outside / (2 * h.index / 3);
}
/** Share of all light that leaves on top within an angle, in degrees. */
export function share(h: Host, wavelength: number, within = 90, steps = 6000): number {
  const end = Math.sin(within * Math.PI / 180); let sum = 0; for (let i = 0; i < steps; i++) sum += leaving(h, wavelength, Math.asin((i + 0.5) / steps * end)); return sum * end / steps / power(h, wavelength);
}
