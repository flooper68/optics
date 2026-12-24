import { go, pub, r5, save } from './lib.ts';
const s = structuredClone(pub.EXAMPLES.find((e: any) => e.id === 'lamellar').structure), o = go(s, 'adaptive', { harmonics: 40 }, { nx: 1000, nz: 3, above: -490, below: -490 }), v = o.values as Float32Array, k = o.field, z = [0, 1, 2].map(j => k.z0 + (k.z1 - k.z0) * (j + 0.5) / 3);
const H = Array.from({ length: 1000 }, (_, i) => [r5(v[2 * (1000 + i)]), r5(v[2 * (1000 + i) + 1])]), eps = [0.22 ** 2 - 6.71 ** 2, 2 * 0.22 * 6.71], q = eps[0] ** 2 + eps[1] ** 2;
const E = H.map((_, i) => { const a = (v[2 * (2000 + i)] - v[2 * i]) / (z[2] - z[0]) * 159.15, b = (v[2 * (2000 + i) + 1] - v[2 * i + 1]) / (z[2] - z[0]) * 159.15, x = Math.abs(-500 + (i + 0.5)); return x < 250 ? [r5((a * eps[0] + b * eps[1]) / q), r5((b * eps[0] - a * eps[1]) / q)] : [r5(a), r5(b)]; });
console.log(JSON.stringify(k), z, [0, 200, 240, 249, 250, 251, 260, 300, 500].map(i => [i, H[i], E[i]])); save('m-row', { H, E });
