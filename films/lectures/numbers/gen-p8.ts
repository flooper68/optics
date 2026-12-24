import { go, pub, M, save, span, pack, r5 } from './lib.ts';
/** The flat lens: spectra of the three fins, one fin with the light along and across it, and the row of four fins. */
const F = pub.fins, N = pub.FINS, lens = ['violet', 'green', 'red'] as const, plain = (s: any) => ({ ...s, materials: s.materials.map((m: any) => m.id === 'tio2' ? M.constant('tio2', 'n = 2.4', 2.4) : m) });
const out: any = { spec: {}, at: {}, plain: {} };
for (const k of lens) { out.spec[k] = span(400, 750, 176).map(w => [w, r5(go({ ...F(k), wavelength: w }, 'fem', { resolution: 8 }).flipped)]); out.at[k] = r5(go(F(k), 'fem', { resolution: 12 }).flipped); out.plain[k] = r5(go(plain(F(k)), 'fem', { resolution: 12 }).flipped); }
const pic = (s: any, component: number, harmonics: number, nx: number, nz: number, above: number, below: number) => { const o = go(s, 'normal', { harmonics }, { nx, nz, above, below, component }); return { info: o.field, ...pack(o.values!) }; };
// Both pictures show E along x. The fin is turned instead of the light, so that each cut shows the side that the light feels.
out.along = pic({ ...F('green'), circular: undefined, psi: 0 }, 0, 6, 64, 280, 300, 700); out.across = pic({ ...F('green', [90]), circular: undefined, psi: 0 }, 0, 6, 64, 280, 300, 700);
out.row = pic(F('green', [0, 45, 90, 135]), 1, 6, 180, 420, 600, 2600);
// Rows of red fins: one turn of the pattern made of 6, 4 or 3 fins, and the share that goes into the bent beam.
out.steps = [[6, 13], [4, 11], [3, 13]].map(([n, resolution]) => { const o = go(F('red', Array.from({ length: n }, (_, i) => 180 * i / n)), 'fem', { resolution }), q = o.orders.find((v: any) => v.m === -1 && !v.n); return [n, r5(q.t), r5(q.angleT), r5(o.reflected)]; });
console.log(out.at, out.plain, out.steps, out.along.max, out.across.max, out.row.max, out.row.info); save('p-fins', out);
