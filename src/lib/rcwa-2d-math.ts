/** Dense complex matrices. Separate real/imaginary buffers keep the 2D solver fast. */
export interface Dense { rows: number; cols: number; re: Float64Array; im: Float64Array }
export const zeros = (rows: number, cols = rows): Dense => ({ rows, cols, re: new Float64Array(rows * cols), im: new Float64Array(rows * cols) });
export function eye(n: number) { const a = zeros(n); for (let i = 0; i < n; i++) a.re[i * n + i] = 1; return a; }
export function plus(a: Dense, b: Dense, factor = 1) {
  const c = zeros(a.rows, a.cols);
  for (let i = 0; i < c.re.length; i++) { c.re[i] = a.re[i] + factor * b.re[i]; c.im[i] = a.im[i] + factor * b.im[i]; }
  return c;
}
export function times(a: Dense, b: Dense) {
  const c = zeros(a.rows, b.cols);
  for (let i = 0; i < a.rows; i++) for (let k = 0; k < a.cols; k++) {
    const ar = a.re[i * a.cols + k], ai = a.im[i * a.cols + k];
    if (ar === 0 && ai === 0) continue;
    for (let j = 0; j < b.cols; j++) {
      const pos = i * b.cols + j, bp = k * b.cols + j;
      c.re[pos] += ar * b.re[bp] - ai * b.im[bp]; c.im[pos] += ar * b.im[bp] + ai * b.re[bp];
    }
  }
  return c;
}
export function block(a: Dense, row: number, col: number, rows: number, cols = rows) {
  const b = zeros(rows, cols);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    b.re[i * cols + j] = a.re[(row + i) * a.cols + col + j]; b.im[i * cols + j] = a.im[(row + i) * a.cols + col + j];
  }
  return b;
}
export function put(a: Dense, b: Dense, row: number, col: number, scale = 1) {
  for (let i = 0; i < b.rows; i++) for (let j = 0; j < b.cols; j++) {
    a.re[(row + i) * a.cols + col + j] = scale * b.re[i * b.cols + j]; a.im[(row + i) * a.cols + col + j] = scale * b.im[i * b.cols + j];
  }
}
export function solve(a0: Dense, b0: Dense) {
  const a = { ...a0, re: a0.re.slice(), im: a0.im.slice() }, b = { ...b0, re: b0.re.slice(), im: b0.im.slice() };
  const n = a.rows, m = b.cols;
  const scales = Array.from({ length: n }, (_, i) => {
    let maximum = 0; for (let j = 0; j < n; j++) maximum = Math.max(maximum, Math.hypot(a.re[i * n + j], a.im[i * n + j])); return maximum;
  });
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let i = k + 1; i < n; i++) if (Math.hypot(a.re[i * n + k], a.im[i * n + k]) / scales[i] > Math.hypot(a.re[pivot * n + k], a.im[pivot * n + k]) / scales[pivot]) pivot = i;
    if (!scales[pivot] || Math.hypot(a.re[pivot * n + k], a.im[pivot * n + k]) < 1e-13 * scales[pivot]) throw new Error('A boundary system is singular. Try a nearby wavelength or angle.');
    for (const target of [a, b]) for (let j = 0; j < target.cols; j++) {
      const u = k * target.cols + j, v = pivot * target.cols + j;
      [target.re[u], target.re[v]] = [target.re[v], target.re[u]]; [target.im[u], target.im[v]] = [target.im[v], target.im[u]];
    }
    [scales[k], scales[pivot]] = [scales[pivot], scales[k]];
    const dr = a.re[k * n + k], di = a.im[k * n + k], den = dr * dr + di * di;
    for (let i = k + 1; i < n; i++) {
      const ar = a.re[i * n + k], ai = a.im[i * n + k], fr = (ar * dr + ai * di) / den, fi = (ai * dr - ar * di) / den;
      for (const target of [a, b]) for (let j = target === a ? k + 1 : 0; j < target.cols; j++) {
        const u = i * target.cols + j, v = k * target.cols + j;
        target.re[u] -= fr * target.re[v] - fi * target.im[v]; target.im[u] -= fr * target.im[v] + fi * target.re[v];
      }
      a.re[i * n + k] = a.im[i * n + k] = 0;
    }
  }
  const x = zeros(n, m);
  for (let i = n - 1; i >= 0; i--) for (let j = 0; j < m; j++) {
    let re = b.re[i * m + j], im = b.im[i * m + j];
    for (let k = i + 1; k < n; k++) {
      const ap = i * n + k, xp = k * m + j;
      re -= a.re[ap] * x.re[xp] - a.im[ap] * x.im[xp]; im -= a.re[ap] * x.im[xp] + a.im[ap] * x.re[xp];
    }
    const ar = a.re[i * n + i], ai = a.im[i * n + i], den = ar * ar + ai * ai;
    x.re[i * m + j] = (re * ar + im * ai) / den; x.im[i * m + j] = (im * ar - re * ai) / den;
  }
  return x;
}
export function maxNorm(a: Dense) { let value = 0; for (let i = 0; i < a.re.length; i++) value = Math.max(value, Math.hypot(a.re[i], a.im[i])); return value; }

export interface Scattering { r: Dense; tBack: Dense; t: Dense; rBack: Dense }
export const transparent = (n: number): Scattering => ({ r: zeros(n), tBack: eye(n), t: eye(n), rBack: zeros(n) });

/** Redheffer composition: a lies above b. Inverts no growing propagation factors. */
export function join(a: Scattering, b: Scattering): Scattering {
  const n = a.r.rows;
  const rhs = zeros(n, 2 * n); put(rhs, times(b.r, a.t), 0, 0); put(rhs, b.tBack, 0, n);
  const solved = solve(plus(eye(n), times(b.r, a.rBack), -1), rhs);
  const left = block(solved, 0, 0, n), right = block(solved, 0, n, n);
  return { r: plus(a.r, times(a.tBack, left)), tBack: times(a.tBack, right),
    t: times(b.t, plus(a.t, times(a.rBack, left))), rBack: plus(b.rBack, times(b.t, times(a.rBack, right))) };
}

/** exp(i G length) only for a thin segment, then stable scattering doubling. */
export function slab(g: Dense, length: number): Scattering {
  const size = g.rows, n = size / 2, harmonics = n / 2;
  if (length === 0) return transparent(n);
  let infinityNorm = 0;
  for (let i = 0; i < size; i++) { let sum = 0; for (let j = 0; j < size; j++) sum += Math.abs(g.re[i * size + j]); infinityNorm = Math.max(infinityNorm, sum); }
  const doublings = Math.max(0, Math.ceil(Math.log2(Math.max(1, length * infinityNorm / .5))));
  const step = length / 2 ** doublings, generator = zeros(size);
  for (let i = 0; i < g.re.length; i++) generator.im[i] = g.re[i] * step;
  let propagator = eye(size), term = eye(size);
  for (let k = 1; k <= 24; k++) {
    term = times(term, generator);
    for (let i = 0; i < term.re.length; i++) { term.re[i] /= k; term.im[i] /= k; }
    propagator = plus(propagator, term);
    if (maxNorm(term) < 1e-16) break;
    if (k === 24) throw new Error('Thin-layer propagation did not converge.');
  }
  // Algebraic reference ports: E=a+b, H=J(a-b), J=[0,-I;I,0].
  // These carry a positive/negative normal flux without fictitious grazing modes.
  const c = zeros(size), inverse = zeros(size);
  for (let i = 0; i < n; i++) {
    const j = i < harmonics ? i + harmonics : i - harmonics, sign = i < harmonics ? -1 : 1;
    c.re[i * size + i] = c.re[i * size + n + i] = 1;
    c.re[(n + i) * size + j] = sign; c.re[(n + i) * size + n + j] = -sign;
    inverse.re[i * size + i] = inverse.re[(n + i) * size + i] = .5;
    inverse.re[i * size + n + j] = -.5 * sign; inverse.re[(n + i) * size + n + j] = .5 * sign;
  }
  const t = times(times(inverse, propagator), c);
  const aa = block(t, 0, 0, n), ab = block(t, 0, n, n), ba = block(t, n, 0, n), bb = block(t, n, n, n);
  const inv = solve(bb, eye(n)), reflection = times(inv, ba);
  for (let i = 0; i < reflection.re.length; i++) { reflection.re[i] *= -1; reflection.im[i] *= -1; }
  let s: Scattering = { r: reflection, tBack: inv, t: plus(aa, times(ab, reflection)), rBack: times(ab, inv) };
  for (let i = 0; i < doublings; i++) s = join(s, s);
  return s;
}
