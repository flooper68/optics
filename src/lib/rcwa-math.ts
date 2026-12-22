/** Small dense linear algebra for the lossless RCWA solver. No runtime dependencies. */
export type Matrix = number[][];
export const matrix = (n: number, f: (i: number, j: number) => number): Matrix =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => f(i, j)));
export const identity = (n: number) => matrix(n, (i, j) => +(i === j));
export const multiply = (a: Matrix, b: Matrix) => matrix(a.length, (i, j) =>
  a[i].reduce((sum, value, k) => sum + value * b[k][j], 0));

/** Cyclic Jacobi rotations: orthonormal eigenvectors of a real symmetric matrix. */
export function symmetricEigen(input: Matrix) {
  const n = input.length, a = input.map(row => [...row]), vectors = identity(n);
  const scale = Math.max(1, ...a.flat().map(Math.abs));
  for (let sweep = 0; sweep < 80; sweep++) {
    let largest = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const off = a[p][q];
      largest = Math.max(largest, Math.abs(off));
      if (Math.abs(off) < 1e-14 * scale) continue;
      const tau = (a[q][q] - a[p][p]) / (2 * off);
      const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.hypot(1, tau));
      const c = 1 / Math.hypot(1, t), s = t * c;
      a[p][p] -= t * off; a[q][q] += t * off;
      a[p][q] = a[q][p] = 0;
      for (let k = 0; k < n; k++) {
        if (k !== p && k !== q) {
          const ap = a[k][p], aq = a[k][q];
          a[k][p] = a[p][k] = c * ap - s * aq;
          a[k][q] = a[q][k] = s * ap + c * aq;
        }
        const vp = vectors[k][p], vq = vectors[k][q];
        vectors[k][p] = c * vp - s * vq;
        vectors[k][q] = s * vp + c * vq;
      }
    }
    if (largest < 1e-12 * scale) return { values: a.map((row, i) => row[i]), vectors };
  }
  throw new Error('The mode solver did not converge. Try fewer harmonics or a lower index contrast.');
}

export function symmetricPower(a: Matrix, power: number) {
  const { values, vectors: u } = symmetricEigen(a);
  if (values.some(value => value <= 0)) throw new Error('Expected positive dielectric permittivity.');
  return matrix(a.length, (i, j) => values.reduce((sum, value, k) => sum + u[i][k] * value ** power * u[j][k], 0));
}

export type Complex = { re: number; im: number };
export const complex = (re = 0, im = 0): Complex => ({ re, im });
export const add = (a: Complex, b: Complex) => complex(a.re + b.re, a.im + b.im);
export const sub = (a: Complex, b: Complex) => complex(a.re - b.re, a.im - b.im);
export const mul = (a: Complex, b: Complex) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const scale = (a: Complex, s: number) => complex(a.re * s, a.im * s);
export const norm = (a: Complex) => a.re ** 2 + a.im ** 2;
export const div = (a: Complex, b: Complex) => scale(mul(a, complex(b.re, -b.im)), 1 / norm(b));
export const root = (value: number) => value >= 0 ? complex(Math.sqrt(value)) : complex(0, Math.sqrt(-value));
/** exp(i q distance), with positive imaginary q giving decay, never growth. */
export const propagate = (q: Complex, distance: number) => scale(complex(Math.cos(q.re * distance), Math.sin(q.re * distance)), Math.exp(-q.im * distance));

/** Complex Gaussian elimination with scaled partial pivoting. */
export function solveComplex(input: Complex[][], rhs: Complex[]) {
  const n = rhs.length, a = input.map((row, i) => [...row, rhs[i]]);
  const rowScale = a.map(row => Math.max(...row.slice(0, n).map(value => Math.sqrt(norm(value)))));
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let i = k + 1; i < n; i++) {
      if (Math.sqrt(norm(a[i][k])) / rowScale[i] > Math.sqrt(norm(a[pivot][k])) / rowScale[pivot]) pivot = i;
    }
    if (!Number.isFinite(norm(a[pivot][k])) || Math.sqrt(norm(a[pivot][k])) < 1e-13 * rowScale[pivot] || !rowScale[pivot]) {
      throw new Error('Interface matching is singular at this setting. Try a nearby wavelength or angle.');
    }
    [a[k], a[pivot]] = [a[pivot], a[k]];
    [rowScale[k], rowScale[pivot]] = [rowScale[pivot], rowScale[k]];
    for (let i = k + 1; i < n; i++) {
      const factor = div(a[i][k], a[k][k]);
      for (let j = k + 1; j <= n; j++) a[i][j] = sub(a[i][j], mul(factor, a[k][j]));
      a[i][k] = complex();
    }
  }
  const x = Array.from({ length: n }, () => complex());
  for (let i = n - 1; i >= 0; i--) {
    let value = a[i][n];
    for (let j = i + 1; j < n; j++) value = sub(value, mul(a[i][j], x[j]));
    x[i] = div(value, a[i][i]);
  }
  return x;
}
