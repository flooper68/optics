import { go, pub, save, span, pack, r5 } from './lib.ts';
/** Tiny holes in silver. `bun gen-p9.ts 1..6` calculates one part, without a number the parts are put together.
 * Grid modes with 5 and 6 harmonics and adaptive modes with 7 agree within 1 to 2 nm and 1 percentage point. Finite elements do not: refined, their solver stops too early. */
const H = pub.holes, part = Number(process.argv[2] ?? 0), t = (s: any) => r5(go(s, 'eme', { harmonics: 5 }).orders.find((q: any) => !q.m && !q.n).t), line = (side: number, film: number, period: number, a: number, b: number, n: number) => span(a, b, n).map(w => [w, t(H(side, film, w, period))]);
const thick = span(200, 600, 21);
if (part) { const o: any = { h: {} }; if (part < 5) thick.forEach((h, i) => { if (i % 4 === part - 1) o.h[h] = line(280, h, 750, 770, 870, 51); });
  if (part === 5) { o.near = line(280, 320, 700, 730, 830, 51); o.far = line(280, 320, 800, 800, 900, 51); } if (part === 6) { o.narrow = line(260, 320, 750, 770, 870, 51); o.wide = line(300, 320, 750, 770, 870, 51); }
  if (part === 1) for (const w of [790, 816]) for (const [k, component] of [['x', 0], ['z', 2]] as const) { const r = go(H(280, 320, w), 'eme', { harmonics: 6 }, { nx: 120, nz: 220, above: 500, below: 500, component }); o[`${k}${w}`] = { info: r.field, ...pack(r.values!) }; }
  save(`p-holes${part}`, o);
} else { const all: any = { h: {} }; for (const i of [1, 2, 3, 4, 5, 6]) { const o = await Bun.file(`${import.meta.dir}/data-p-holes${i}.json`).json(); Object.assign(all.h, o.h); for (const k of Object.keys(o)) if (k !== 'h') all[k] = o[k]; } save('p-holes', all); }
