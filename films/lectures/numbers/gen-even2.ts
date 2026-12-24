import { go, M, pub, r5, pack, save } from './lib.ts'; import { readFileSync } from 'node:fs';
const doc = JSON.parse(readFileSync('../films/docs.json', 'utf8')).effective.structure, f = { nx: 100, nz: 160, above: 500, below: 500 }, out: any = {};
for (const P of [200, 300, 400]) { const s = structuredClone(doc); s.polarization = 'TE'; s.period = P; const q = s.layers[0].shapes[0]; q.width = q.topWidth = P / 2; const o = go(s, 'li', {}, f); out['p' + P] = { info: o.field, ...pack(o.values), period: s.period, wavelength: s.wavelength }; } save('m-even2', out);
