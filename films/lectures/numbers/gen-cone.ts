// The beam at many wavelengths, sampled finely around its narrow peak: [shift, peak angle, [angle, light]…]
import { readFileSync, writeFileSync, renameSync } from 'node:fs'; import { pub, dip, span, flatten } from './lib.ts';
const D = JSON.parse(readFileSync('data-dipoles.json', 'utf8')), h = dip.hostOf(flatten(pub.vcsel(6000, 2)), 'well')!, r3 = (v: number) => +v.toPrecision(4);
const lobe = (w: number, a: number) => { const t = Math.max(0.02, a) * Math.PI / 180; return dip.leaving(h, w, t) / Math.sin(t); };
const out = span(-2.04, 2.04, 205).map(d => { const w = D.w0 + d; let c = 0, best = -1; for (let a = 0; a <= 30; a += 0.05) { const v = lobe(w, a); if (v > best) { best = v; c = a; } } for (let s = 0.02; s > 1e-4; s /= 3) for (const a of [-2, -1, 0, 1, 2].map(k => c + k * s)) { const v = a < 0 ? -1 : lobe(w, a); if (v > best) { best = v; c = a; } }
  const at = new Set([...span(0, 30, 61), 0, c, ...[.02, .04, .07, .1, .14, .2, .28, .4, .6, .85, 1.2, 1.7, 2.4].flatMap(k => [c - k, c + k])]), A = [...at].filter(a => a >= 0 && a <= 30).sort((x, y) => x - y); return [r3(d), r3(c), A.map(a => [r3(a), r3(lobe(w, a))])]; });
for (const o of out.filter((_, i) => i % 12 === 0)) console.log(o[0], o[1], Math.max(...(o[2] as any).map((v: any) => v[1])));
writeFileSync('cone.json', JSON.stringify(out)); console.log(JSON.stringify(out).length);
