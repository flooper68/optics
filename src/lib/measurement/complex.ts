/** Small complex arithmetic for the measurement pages: [real, imaginary]. */
export type C = readonly [number, number];
export const c = (re: number, im = 0): C => [re, im];
export const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const scale = (a: C, s: number): C => [a[0] * s, a[1] * s];
export const conj = (a: C): C => [a[0], -a[1]];
export const abs2 = (a: C) => a[0] * a[0] + a[1] * a[1];
export const div = (a: C, b: C): C => scale(mul(a, conj(b)), 1 / abs2(b));
export const cis = (t: number): C => [Math.cos(t), Math.sin(t)];
export const arg = (a: C) => Math.atan2(a[1], a[0]);
export const exp = (a: C): C => scale(cis(a[1]), Math.exp(a[0]));
/** Square root with a positive imaginary part, or a positive real one: a wave that travels or dies out ahead. */
export function root(a: C): C { const r = Math.hypot(a[0], a[1]), re = Math.sqrt(Math.max(0, (r + a[0]) / 2)), im = Math.sqrt(Math.max(0, (r - a[0]) / 2)); return a[1] < 0 ? (im > 1e-14 * r ? [-re, im] : [re, 0]) : [re, im]; }
