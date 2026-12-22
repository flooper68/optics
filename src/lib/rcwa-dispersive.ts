import { complex, mul, sub, add, scale, norm, type Complex } from './rcwa-math';
import { zeros, eye, plus, times, solve, block, put, join, transparent, maxNorm, type Dense, type Scattering } from './rcwa-2d-math';
export const divide = (a: Complex, b: Complex) => scale(mul(a, complex(b.re, -b.im)), 1 / norm(b));
export function complexRoot(z: Complex): Complex {
  const r = Math.hypot(z.re, z.im), re = Math.sqrt(Math.max(0, (r + z.re) / 2));
  return complex(re, re > 1e-15 ? z.im / (2 * re) : Math.sqrt(Math.max(0, (r - z.re) / 2)));
}
export const diagonal = (values: Complex[]) => {
  const a = zeros(values.length); values.forEach((v, i) => { a.re[i * a.cols + i] = v.re; a.im[i * a.cols + i] = v.im; }); return a;
};
export function admittances(kx: number[], eps: Complex, tm: boolean) {
  return kx.map(k => { const q = complexRoot(sub(eps, complex(k * k))); return tm ? divide(q, eps) : q; });
}
export function interfaceScattering(left: Complex[], right: Complex[]): Scattering {
  const r = left.map((y, i) => divide(sub(y, right[i]), add(y, right[i])));
  return { r: diagonal(r), rBack: diagonal(r.map(v => scale(v, -1))),
    t: diagonal(left.map((y, i) => divide(scale(y, 2), add(y, right[i])))),
    tBack: diagonal(right.map((y, i) => divide(scale(y, 2), add(left[i], y)))) };
}
export function complexConvolution(n: number, fill: number, ridge: Complex, gap: Complex) {
  const out = zeros(n), contrast = sub(ridge, gap);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const m = i - j, c = m === 0 ? fill : fill === 0 || fill === 1 ? 0 : Math.sin(Math.PI * m * fill) / (Math.PI * m);
    const v = add(scale(contrast, c), i === j ? gap : complex()); out.re[i * n + j] = v.re; out.im[i * n + j] = v.im;
  }
  return out;
}
/** Complex Maxwell propagation in F/G ports: exp(iG k0 d), evaluated on
 * a thin segment and doubled as scattering matrices. Handles absorbing media
 * without a complex eigensolver or exponentially growing full-layer transfer. */
function propagateLayer(g: Dense, length: number): Scattering {
  const n = g.rows / 2;
  if (length === 0) return transparent(n);
  let bound = 0;
  for (let i = 0; i < g.rows; i++) { let row = 0; for (let j = 0; j < g.cols; j++) row += Math.hypot(g.re[i * g.cols + j], g.im[i * g.cols + j]); bound = Math.max(bound, row); }
  const doubling = Math.max(0, Math.ceil(Math.log2(Math.max(1, length * bound / .5))));
  const generator = zeros(2 * n), step = length / 2 ** doubling;
  for (let i = 0; i < g.re.length; i++) { generator.re[i] = -g.im[i] * step; generator.im[i] = g.re[i] * step; }
  let exp = eye(2 * n), term = eye(2 * n);
  for (let k = 1; k <= 24; k++) {
    term = times(term, generator);
    for (let i = 0; i < term.re.length; i++) { term.re[i] /= k; term.im[i] /= k; }
    exp = plus(exp, term); if (maxNorm(term) < 1e-16) break;
    if (k === 24) throw new Error('Complex layer propagation did not converge.');
  }
  const basis = zeros(2 * n), inverse = zeros(2 * n);
  for (let i = 0; i < n; i++) {
    basis.re[i * 2 * n + i] = basis.re[i * 2 * n + n + i] = basis.re[(n + i) * 2 * n + i] = 1;
    basis.re[(n + i) * 2 * n + n + i] = -1;
  }
  for (let i = 0; i < basis.re.length; i++) inverse.re[i] = basis.re[i] / 2;
  const t = times(times(inverse, exp), basis), aa = block(t, 0, 0, n), ab = block(t, 0, n, n), ba = block(t, n, 0, n), bb = block(t, n, n, n);
  const inv = solve(bb, eye(n)), r = times(inv, ba);
  for (let i = 0; i < r.re.length; i++) { r.re[i] *= -1; r.im[i] *= -1; }
  let s: Scattering = { r, tBack: inv, t: plus(aa, times(ab, r)), rBack: times(ab, inv) };
  for (let i = 0; i < doubling; i++) s = join(s, s);
  return s;
}
export interface DispersiveLayer { thickness: number; fill: number; ridge: Complex; gap: Complex }
export function dispersiveStack(kx: number[], wavelength: number, tm: boolean, left: Complex, right: Complex, layers: DispersiveLayer[]): Scattering {
  return dispersivePortStack(kx,wavelength,tm,admittances(kx,left,tm),admittances(kx,right,tm),layers);
}
/** Algebraic reference admittances permit stable field reconstruction at an
 * internal split without introducing fictitious grazing physical ports. */
export function dispersivePortStack(kx:number[],wavelength:number,tm:boolean,left:Complex[],right:Complex[],layers:DispersiveLayer[]):Scattering {
  const n = kx.length, unit = Array.from({ length: n }, () => complex(1));
  let result = interfaceScattering(left, unit);
  for (const layer of layers) {
    if (layer.thickness === 0) continue;
    const eps = complexConvolution(n, layer.fill, layer.ridge, layer.gap);
    const upper = tm ? solve(complexConvolution(n, layer.fill, divide(complex(1), layer.ridge), divide(complex(1), layer.gap)), eye(n)) : eye(n);
    const lower = tm ? eye(n) : { ...eps, re: eps.re.slice(), im: eps.im.slice() };
    if (tm) {
      const inv = solve(eps, eye(n));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { lower.re[i * n + j] -= kx[i] * inv.re[i * n + j] * kx[j]; lower.im[i * n + j] -= kx[i] * inv.im[i * n + j] * kx[j]; }
    } else for (let i = 0; i < n; i++) lower.re[i * n + i] -= kx[i] ** 2;
    const g = zeros(2 * n); put(g, upper, 0, n); put(g, lower, n, 0);
    result = join(result, propagateLayer(g, 2 * Math.PI * layer.thickness / wavelength));
  }
  return join(result, interfaceScattering(unit, right));
}
