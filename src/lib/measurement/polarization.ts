/**
 * Polarized light and the elements that change it.
 *
 * Conventions: light travels towards the observer, x is the first axis (p) and y the second (s), and fields go as
 * exp(−iωt). V is positive for right-handed light, whose field turns clockwise for the observer who receives it.
 * Angles of elements are counted from x towards y, in degrees.
 */
import { abs2, add, c, cis, conj, mul, scale, type C } from './complex';

/** [Jxx, Jxy, Jyx, Jyy] */
export type Jones = readonly [C, C, C, C];
export type JonesVector = readonly [C, C];
/** [I, Q, U, V] */
export type Stokes = readonly [number, number, number, number];
/** Sixteen numbers, row by row. */
export type Mueller = readonly number[];
const RAD = Math.PI / 180;

export const stokesOf = ([x, y]: JonesVector): Stokes => { const xy = mul(x, conj(y)); return [abs2(x) + abs2(y), abs2(x) - abs2(y), 2 * xy[0], 2 * xy[1]]; };
/** Share of the light that is polarized. Without light it is not defined. */
export const degree = ([i, q, u, v]: Stokes): number | null => i > 0 ? Math.hypot(q, u, v) / i : null;
/** A set of four numbers is light only if it does not hold more polarized light than light. */
export const isLight = (s: Stokes, slack = 1e-9) => s.every(Number.isFinite) && s[0] >= -slack && Math.hypot(s[1], s[2], s[3]) <= s[0] * (1 + slack) + slack;
/** The Jones vector behind fully polarized light, up to a common phase. Other light has none. */
export function jonesOf(s: Stokes, slack = 1e-6): JonesVector | null {
  const [i, q, u, v] = s, d = degree(s); if (d === null || Math.abs(d - 1) > slack) return null;
  const x = Math.sqrt(Math.max(0, (i + q) / 2)); return x > 1e-9 * Math.sqrt(i) ? [c(x), scale([u, -v], 1 / (2 * x))] : [c(0), c(Math.sqrt(i))];
}
/** The ellipse that the field draws: direction of its long axis, ratio of the axes, and its sense for the receiver. */
export function ellipse(s: Stokes): { angle: number; ratio: number; right: boolean } | null {
  const p = Math.hypot(s[1], s[2], s[3]); if (!(p > 0)) return null;
  const chi = Math.asin(Math.max(-1, Math.min(1, s[3] / p))) / 2; return { angle: Math.atan2(s[2], s[1]) / 2 / RAD, ratio: Math.abs(Math.tan(chi)), right: s[3] > 0 };
}

export const times = (a: Jones, b: Jones): Jones => [add(mul(a[0], b[0]), mul(a[1], b[2])), add(mul(a[0], b[1]), mul(a[1], b[3])), add(mul(a[2], b[0]), mul(a[3], b[2])), add(mul(a[2], b[1]), mul(a[3], b[3]))];
export const act = (a: Jones, v: JonesVector): JonesVector => [add(mul(a[0], v[0]), mul(a[1], v[1])), add(mul(a[2], v[0]), mul(a[3], v[1]))];
const spin = (deg: number): Jones => { const s = Math.sin(deg * RAD), k = Math.cos(deg * RAD); return [c(k), c(s), c(-s), c(k)]; };
/** The same element, turned by an angle. */
export const turned = (a: Jones, deg: number): Jones => times(spin(-deg), times(a, spin(deg)));
/** `leak` is the share of the unwanted polarization that still passes. */
export const polarizer = (deg: number, leak = 0): Jones => turned([c(1), c(0), c(0), c(Math.sqrt(leak))], deg);
/** The field along the slow axis falls behind by `delay` degrees. `deg` is the direction of the fast axis. */
export const retarder = (delay: number, deg: number): Jones => turned([cis(-delay * RAD / 2), c(0), c(0), cis(delay * RAD / 2)], deg);

// Rows of A: I, Q, U, V from the products ExEx*, ExEy*, EyEx*, EyEy*.
const A: C[][] = [[c(1), c(0), c(0), c(1)], [c(1), c(0), c(0), c(-1)], [c(0), c(1), c(1), c(0)], [c(0), c(0, -1), c(0, 1), c(0)]];
const AI: C[][] = [[c(0.5), c(0.5), c(0), c(0)], [c(0), c(0), c(0.5), c(0, 0.5)], [c(0), c(0), c(0.5), c(0, -0.5)], [c(0.5), c(-0.5), c(0), c(0)]];
const product = (a: C[][], b: C[][]) => a.map(r => b[0].map((_, j) => r.reduce((s, v, k) => add(s, mul(v, b[k][j])), c(0))));
/** The Mueller matrix of an element with a Jones matrix: no light loses its polarization in it. */
export function muellerOf(j: Jones): Mueller {
  const k: C[][] = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(s => mul(j[(r >> 1) * 2 + (s >> 1)], conj(j[(r & 1) * 2 + (s & 1)])))); return product(product(A, k), AI).flat().map(v => v[0]);
}
export const apply = (m: Mueller, s: Stokes): Stokes => [0, 1, 2, 3].map(r => s.reduce((t, v, k) => t + m[4 * r + k] * v, 0)) as unknown as Stokes;
export const chain = (a: Mueller, b: Mueller): Mueller => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((t, k) => t + a[4 * (i >> 2) + k] * b[4 * k + (i & 3)], 0));
/** Average of several matrices with weights: light from parts that do not interfere. */
export const mixture = (parts: { m: Mueller; weight: number }[]): Mueller => { const all = parts.reduce((t, p) => t + p.weight, 0); return Array.from({ length: 16 }, (_, i) => parts.reduce((t, p) => t + p.weight * p.m[i], 0) / all); };
/** Without light that passes, the divided matrix is not defined. */
export const normalized = (m: Mueller): Mueller | null => m[0] > 1e-14 ? m.map(v => v / m[0]) : null;

/** The Hermitian matrix whose eigenvalues tell whether a Mueller matrix can exist (Cloude). Its trace is M₀₀. */
export function cloude(m: Mueller): C[][] {
  const k = product(product(AI, [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(s => c(m[4 * r + s])))), A);
  // K holds Jab Jcd*; the same numbers in another order are the outer product of the Jones matrix with itself.
  return [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(s => scale(k[(r >> 1) * 2 + (s >> 1)][(r & 1) * 2 + (s & 1)], 0.5)));
}
/** Eigenvalues of a Hermitian matrix, largest first (Jacobi rotations on the real matrix of twice the size). */
export function eigenvalues(h: C[][]): number[] {
  const n = h.length, N = 2 * n, a = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => { const v = h[i % n][j % n]; return i < n === j < n ? v[0] : i < n ? -v[1] : v[1]; }));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0; for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) off += a[i][j] ** 2; if (off < 1e-30) break;
    for (let p = 0; p < N; p++) for (let q = p + 1; q < N; q++) { if (Math.abs(a[p][q]) < 1e-300) continue; const t0 = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(t0 || 1) / (Math.abs(t0) + Math.hypot(t0, 1)), k = 1 / Math.hypot(t, 1), s = t * k; for (let i = 0; i < N; i++) { const x = a[i][p], y = a[i][q]; a[i][p] = k * x - s * y; a[i][q] = s * x + k * y; } for (let i = 0; i < N; i++) { const x = a[p][i], y = a[q][i]; a[p][i] = k * x - s * y; a[q][i] = s * x + k * y; } }
  }
  return a.map((r, i) => r[i]).sort((x, y) => y - x).filter((_, i) => i % 2 === 0);
}
export type Check = { /** No negative eigenvalue: some mixture of ordinary elements does this. */ possible: boolean; /** One eigenvalue only: a single Jones matrix does this. */ single: boolean; /** No light comes out stronger than it went in. */ passive: boolean; values: number[] };
export function check(m: Mueller, slack = 1e-6): Check {
  const values = eigenvalues(cloude(m)), top = Math.max(Math.abs(values[0]), 1e-300);
  return { values, possible: m[0] >= 0 && values.at(-1)! >= -slack * top, single: values[0] > 0 && values.slice(1).every(v => Math.abs(v) <= slack * top), passive: m[0] + Math.hypot(m[1], m[2], m[3]) <= 1 + slack };
}
/** The Jones matrix behind a Mueller matrix, up to a common phase. Null when the element mixes light that does not interfere. */
export function jonesFrom(m: Mueller, slack = 1e-6): Jones | null {
  if (!check(m, slack).single) return null; const h = cloude(m), at = [0, 1, 2, 3].reduce((b, i) => h[i][i][0] > h[b][b][0] ? i : b, 0), size = Math.sqrt(2 / h[at][at][0]);
  return [0, 1, 2, 3].map(i => scale(h[i][at], size)) as unknown as Jones;
}
/** How much the matrix prefers one input polarization: (max − min) / (max + min) of the light that passes. */
export const diattenuation = (m: Mueller): number | null => m[0] > 1e-14 ? Math.hypot(m[1], m[2], m[3]) / m[0] : null;
/** One for an element that keeps polarized light polarized, zero for one that destroys all polarization (Gil and Bernabeu). */
export const purity = (m: Mueller): number | null => m[0] > 1e-14 ? Math.sqrt(Math.max(0, m.reduce((t, v) => t + v * v, 0) - m[0] ** 2) / (3 * m[0] ** 2)) : null;
