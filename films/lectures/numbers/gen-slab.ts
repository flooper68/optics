import { go, pub, dev, save, span, pack, r5 } from './lib.ts';
const s = structuredClone(pub.EXAMPLES.find((x: any) => x.id === 'slab')!.structure), at = (f: number) => dev.atFrequency(s, f, -0.13, 0.18), H = { harmonics: 5 };
const wide = [...span(0.60, 0.685, 86), ...span(0.686, 0.699, 131), ...span(0.70, 0.76, 61)].map(f => { const o = go(at(f), 'normal', { harmonics: 4 }); return [r5(f), r5(o.reflected)]; });
const fine = span(0.6884, 0.6964, 81).map(f => [r5(f), r5(go(at(f), 'normal', H).reflected)]), fit = dev.resonance(Array.from({ length: 15 }, (_, i) => 0.6894 + 0.0004 * i).map(f => [f, go(at(f), 'normal', H).reflected] as [number, number]));
const pic = (f: number, component = 1) => { const o = go(at(f), 'normal', H, { nx: 100, nz: 150, above: 700, below: 700, component }); return { f, R: o.reflected, info: o.field, ...pack(o.values!) }; };
const list = [0, 1, 2].map(c => pic(fit.position, c)), c = list.map(l => l.max), best = c.indexOf(Math.max(...c)); const maxed = list[best], off = pic(fit.position - 0.006, best);
console.log(fit, 'Q', fit.position / 2 / fit.half, c, off.max, 'R', maxed.R, off.R, Math.min(...fine.map(v => v[1])), Math.max(...fine.map(v => v[1])));
save('slab', { wide, fine, fit, on: maxed, off, component: best });
