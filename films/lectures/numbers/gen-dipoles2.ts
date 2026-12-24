import { readFileSync } from 'node:fs'; import { pub, dip, save, span, r5, flatten } from './lib.ts';
const D = JSON.parse(readFileSync('data-dipoles.json', 'utf8')), h = dip.hostOf(flatten(pub.vcsel(6000, 2)), 'well')!, A = span(0, 89.75, 360), bare = { index: 3.53, above: { layers: [[3.53, 3700]], outside: 1 }, below: { layers: [], outside: 3.53 } } as any;
const lobe = (q: any, w: number, a: number) => { const t = Math.max(0.02, a) * Math.PI / 180; return r5(dip.leaving(q, w, t) / Math.sin(t) * 1); };
D.angles = A; D.bare = A.map(a => lobe(bare, D.w0, a)); D.laser = A.map(a => lobe(h, D.w0, a)); D.shifts = span(-2.4, 2.4, 49).map(d => ({ d: r5(d), v: span(0, 30, 301).map(a => lobe(h, D.w0 + d, a)) }));
console.log('bare', D.bare.slice(0, 5), 'laser', D.laser.slice(0, 12)); for (const s of D.shifts.filter((_: any, i: number) => i % 8 === 0)) { const m = Math.max(...s.v); console.log(s.d, m, s.v.indexOf(m) / 10); } save('dipoles', D);
