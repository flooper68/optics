import { go, pub, save, span, pack, r5 } from './lib.ts';
/** The stack of silicon rods. `bun gen-p11.ts 1..4` calculates one part, without a number the parts are put together.
 * Fourier modes with 3, 4 and 5 harmonics and grid modes with 5 agree within 2 % of the value. All light is unpolarized and compared with a bare wafer. */
const W = pub.woodpile, part = Number(process.argv[2] ?? 0), t: any = { solve: async (s: any) => go(s, 'li', { harmonics: s.layers.some((l: any) => l.shapes.length) ? 3 : 1 }) }, waves = span(8000, 20000, 121);
const curve = async (n: number, o: any = {}) => { const out: number[][] = []; for (const w of waves) out.push([w / 1000, r5(await pub.throughRods(t, W(n, w, o)))]); return out; };
if (part) { const o: any = {};
  if (part === 1) { for (const n of [2, 3, 4]) o['n' + n] = await curve(n); o.flat = await curve(8, { shift: false }); }
  if (part === 2) { o.n5 = await curve(5); o.n8 = await curve(8); o.a30 = await curve(5, { theta: 30 }); }
  if (part === 3) { o.a60 = await curve(5, { theta: 60 }); o.weak = await curve(8, { index: 2 }); }
  if (part === 4) { for (const w of [11500, 17000]) for (const psi of [0, 90]) { const r = go({ ...W(8, w), psi }, 'li', { harmonics: 3 }, { nx: 60, nz: 320, above: 7000, below: 5000, component: psi ? 1 : 0 }); o[`f${w / 100}p${psi}`] = { info: r.field, ...pack(r.values!) }; } }
  save(`p-wood${part}`, o);
} else save('p-wood', Object.assign({}, ...await Promise.all([1, 2, 3, 4].map(i => Bun.file(`${import.meta.dir}/data-p-wood${i}.json`).json()))));
