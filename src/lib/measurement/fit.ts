/** Least squares: the parameters that make a model follow the readings best, and what the readings say about them. */
export type Fit = { values: number[]; /** Sum of squared residuals, each divided by its noise. */ chi: number; steps: number; /** Standard deviations for the given noise, near the solution and only if the model is right. */ sigma: number[]; /** Correlation of each pair of parameters. */ correlation: number[][]; settled: boolean };
export const residuals = (model: (p: number[]) => number[], data: number[], noise: number[]) => (p: number[]) => model(p).map((v, i) => (v - data[i]) / noise[i]);
/** Change of every reading, in units of its noise, for a unit change of each parameter (central differences). */
export function slopes(f: (p: number[]) => number[], p: number[], step: number[]) { return p.map((_, j) => { const a = [...p], b = [...p]; a[j] += step[j]; b[j] -= step[j]; const u = f(a), v = f(b); return u.map((x, i) => (x - v[i]) / (2 * step[j])); }); }
export function invert(m: number[][], least = 1e-300): number[][] | null {
  const n = m.length, a = m.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; if (!(Math.abs(a[p][c]) > least)) return null; [a[c], a[p]] = [a[p], a[c]]; const d = a[c][c]; for (let j = 0; j < 2 * n; j++) a[c][j] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c]; if (f) for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j]; } } return a.map(r => r.slice(n));
}
/** Levenberg and Marquardt's method within bounds. */
export function fit(model: (p: number[]) => number[], data: number[], noise: number[], start: number[], step: number[], low: number[], high: number[]): Fit {
  const f = residuals(model, data, noise), sum = (r: number[]) => r.reduce((t, v) => t + v * v, 0); let p = [...start], r = f(p), chi = sum(r), damp = 1e-3, steps = 0, settled = false;
  for (; steps < 200 && !settled; steps++) { const J = slopes(f, p, step), H = J.map(a => J.map(b => a.reduce((t, v, i) => t + v * b[i], 0))), g = J.map(a => a.reduce((t, v, i) => t + v * r[i], 0)); let moved = false;
    for (let t = 0; t < 14 && !moved; t++) { const inv = invert(H.map((row, i) => row.map((v, j) => i === j ? v * (1 + damp) + 1e-300 : v))); if (!inv) { damp *= 10; continue; } const next = p.map((v, i) => Math.min(high[i], Math.max(low[i], v - inv[i].reduce((s, x, j) => s + x * g[j], 0)))), q = f(next), c = sum(q);
      if (c <= chi) { const small = next.every((v, i) => Math.abs(v - p[i]) < 1e-7 * step[i] + 1e-12 * Math.abs(v)) || chi - c < 1e-13 * (chi + 1e-20); p = next; r = q; chi = c; damp = Math.max(1e-12, damp / 8); moved = true; settled = small; } else damp *= 5; } if (!moved) { settled = true; } }
  return { values: p, chi, steps, settled, ...spread(f, p, step) };
}
/** Uncertainty that the noise alone causes: the inverse of the curvature of the sum of squares. */
export function spread(f: (p: number[]) => number[], p: number[], step: number[]) {
  const J = slopes(f, p, step), size = J.map(a => Math.sqrt(a.reduce((t, v) => t + v * v, 0))), H = J.map((a, i) => J.map((b, j) => a.reduce((t, v, k) => t + v * b[k], 0) / (size[i] * size[j]))), cov = size.every(v => v > 0) ? invert(H, 1e-9) : null;
  // Without an inverse, some change of the parameters leaves every reading as it is.
  return { sigma: cov ? cov.map((r, i) => Math.sqrt(Math.max(0, r[i])) / size[i]) : p.map(() => Infinity), correlation: cov ? cov.map((r, i) => r.map((v, j) => v / Math.sqrt(cov[i][i] * cov[j][j]))) : p.map(() => p.map(() => NaN)) };
}
