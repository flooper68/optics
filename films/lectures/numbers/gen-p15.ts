import { go, pub, save, pack, r5 } from './lib.ts';
/** Gold discs above a mirror, with finite elements. `bun gen-p15.ts 1..6` calculates one part, without a number the parts are put together. */
const part = Number(process.argv[2] ?? 0), A = pub.discAbsorber, at = (s: any, field?: any) => go(s, 'fem', { resolution: 10 }, field), R = (d: number, w: number, gap = 30) => r5(at(A(d, w, gap)).reflected);
const curve = (d: number, gap: number, c: number) => [-300, -220, -160, -110, -75, -45, -22, 0, 22, 45, 75, 110, 160, 220, 300].map(x => c + x).map(w => [w, R(d, w, gap)]);
if (part) { const o: any = {};
  if (part === 1) o.d320 = curve(320, 30, 1503);
  if (part === 2) o.d280 = curve(280, 30, 1353);
  if (part === 3) o.d340 = curve(340, 30, 1580);
  if (part === 4) { o.angles = [0, 10, 20, 30, 40].map(t => [t, ...[90, 0].map(psi => r5(at({ ...A(320, 1500, 30, t), psi }).reflected))]); }
  if (part === 5) { o.gaps = [[15, 1770], [20, 1652], [25, 1566], [30, 1503], [35, 1462], [40, 1430], [50, 1388], [60, 1360]].map(([g, w]) => { let best = [w, 9]; for (const x of [-30, -12, 0, 12, 30]) { const r = R(320, w + x, g); if (r < best[1]) best = [w + x, r]; } return [g, ...best]; }); }
  if (part === 6) { const F = (w: number, c: number) => { const v = at(A(320, w), { nx: 240, nz: 200, above: 150, below: 0, component: c }), { nx, nz, z0, z1 } = v.field, rows = Math.round(nz * (110 - z0) / (z1 - z0)), cut = v.values!.slice(0, 2 * nx * rows); return { info: { ...v.field, nz: rows, z1: z0 + (z1 - z0) * rows / nz }, ...pack(cut) }; }; o.on = F(1503, 2); o.off = F(1200, 2); o.onx = F(1503, 0); }
  save(`p-disc${part}`, o);
} else save('p-disc', Object.assign({}, ...await Promise.all([1, 2, 3, 4, 5, 6].map(i => Bun.file(`${import.meta.dir}/data-p-disc${i}.json`).json()))));
