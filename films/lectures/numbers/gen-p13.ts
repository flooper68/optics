import { go, pub, save, pack, r5 } from './lib.ts';
/** Butterfly scale: spectra, number of lamellae, and the light that comes back with shifted and with level lamellae. */
const run = (s: any, field?: any) => go(s, 'li', { harmonics: 10 }, field), W = pub.wingScale, EVEN = pub.EVEN, ws = (a: number, b: number, d: number) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => a + d * i);
const mean = (f: (p: 'TE' | 'TM') => any) => { const [a, b] = [run(f('TE')), run(f('TM'))]; return [r5((a.reflected + b.reflected) / 2), r5((a.transmitted + b.transmitted) / 2)]; };
const level = (p: any) => { const s = W(EVEN, 488, p), l = (d: number, w: number) => ({ ...s.layers[0], thickness: d, shapes: [{ ...s.layers[0].shapes[0], width: w, topWidth: w, x: 0 }] }), rows = Array.from({ length: 8 }, () => [l(62, 676), l(145, 60)]).flat(); return { ...s, layers: [...rows, ...s.layers.slice(-2)] }; };
const back = (f: (p: 'TE' | 'TM') => any) => { const te = run(f('TE')), tm = run(f('TM')); return { te: te.orders.map((o: any) => ({ m: o.m, k: o.k[0], a: o.er.slice(2).map(r5), r: r5(o.r) })), mean: [-1, 0, 1].map(m => r5([te, tm].reduce((t, v) => t + v.orders.find((o: any) => o.m === m).r / 2, 0))) }; };
save('p-wing', {
  te: ws(400, 640, 2).map(w => [w, r5(run(W(EVEN, w, 'TE')).reflected)]), tm: ws(400, 640, 2).map(w => [w, r5(run(W(EVEN, w, 'TM')).reflected)]),
  dry: ws(400, 640, 2).map(w => [w, mean(p => W(EVEN, w, p))[0]]), wet: ws(400, 640, 2).map(w => [w, mean(p => W(EVEN, w, p, 1.38))[0]]), pointed: ws(400, 640, 2).map(w => [w, r5(run(W(pub.GROWING, w, 'TE')).reflected)]),
  count: [2, 4, 8, 16].map(n => [n, ...mean(p => W(Array(n).fill(368), 470, p))]), counts: Array.from({ length: 8 }, (_, i) => [2 * i + 2, mean(p => W(Array(2 * i + 2).fill(368), 470, p))[0]]),
  shifted: back(p => W(EVEN, 488, p)), level: back(level) });
