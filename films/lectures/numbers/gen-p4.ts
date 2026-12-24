import { go, pub, save, pack, r5 } from './lib.ts';
import { readFileSync } from 'node:fs';
// Magnetic field in the plane of the electric field: curl of E, with the thin ring of cells at the surface filled from its neighbours (H is continuous there).
const S = pub.siliconSphere, N = 300, m = Math.sqrt(12), out: any = {};
for (const [k, l] of [['ring', 1663], ['wire', 1274], ['two', 1152]] as const) {
  const f = [0, 2].map(c => go(S(l), 'multipole', {}, { nx: N, nz: N, above: 270, below: 270, component: c })), i = f[0].field, dx = (i.x1 - i.x0) / N, dz = (i.z1 - i.z0) / N, k0 = 2 * Math.PI / l, at = (c: number, a: number, b: number, s: number) => f[c].values![2 * (b * N + a) + s], R = (a: number, b: number) => Math.hypot(i.x0 + (a + .5) * dx, i.z0 + (b + .5) * dz - 230);
  const H = new Float64Array(2 * N * N), bad = new Uint8Array(N * N);
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const p = b * N + a, near = Math.abs(R(a, b) - 230) < 1.6 * Math.max(dx, dz); if (near) { bad[p] = 1; continue; } const [a0, a1, b0, b1] = [Math.max(0, a - 1), Math.min(N - 1, a + 1), Math.max(0, b - 1), Math.min(N - 1, b + 1)], d = (s: number) => (at(0, a, b1, s) - at(0, a, b0, s)) / ((b1 - b0) * dz) - (at(1, a1, b, s) - at(1, a0, b, s)) / ((a1 - a0) * dx); H[2 * p] = d(1) / k0; H[2 * p + 1] = -d(0) / k0; }
  for (let pass = 0; pass < 200 && bad.some(v => v); pass++) { const now = bad.slice(); for (let p = 0; p < N * N; p++) if (now[p]) { let n = 0, x = 0, y = 0; for (const q of [p - 1, p + 1, p - N, p + N]) if (q >= 0 && q < N * N && !now[q]) { n++; x += H[2 * q]; y += H[2 * q + 1]; } if (n) { H[2 * p] = x / n; H[2 * p + 1] = y / n; bad[p] = 0; } } }
  const mid = 2 * (N / 2 * N + N / 2), x = k0 * 230, sph = (v: number) => { const j = Math.sin(v) / v ** 2 - Math.cos(v) / v, y = -Math.cos(v) / v ** 2 - Math.sin(v) / v; return { p: v * j, dp: Math.sin(v) - j, c: -v * y, dc: -(-Math.cos(v) - y) }; }, X = sph(x), Y = sph(m * x);
  // c₁ of the internal field: ξ = ψ − iχ, and ψξ′ − ξψ′ has the size 1.
  const re = Y.p * X.dp - m * Y.dp * X.p, im = Y.p * X.dc - m * Y.dp * X.c, exact = m * m / Math.hypot(re, im) / m;
  console.log(k, 'middle', r5(Math.hypot(H[mid], H[mid + 1])), 'Mie', r5(exact), 'largest', r5(Math.max(...Array.from({ length: N * N }, (_, p) => Math.hypot(H[2 * p], H[2 * p + 1])))), 'corner', r5(Math.hypot(H[2 * (5 * N + 5)], H[2 * (5 * N + 5) + 1])));
  const small = new Float64Array(2 * 150 * 150); for (let b = 0; b < 150; b++) for (let a = 0; a < 150; a++) for (const s of [0, 1]) small[2 * (b * 150 + a) + s] = (H[2 * (2 * b * N + 2 * a) + s] + H[2 * (2 * b * N + 2 * a + 1) + s] + H[2 * ((2 * b + 1) * N + 2 * a) + s] + H[2 * ((2 * b + 1) * N + 2 * a + 1) + s]) / 4; out[k] = { info: { ...i, nx: 150, nz: 150 }, ...pack(small) };
}
save('p-ball-h', out);
