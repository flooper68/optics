import { readFileSync } from 'node:fs'; import { pub, dip, modes, go, T, save, span, r5, pack, flatten } from './lib.ts';
const h = dip.hostOf(flatten(pub.vcsel(6000, 2)), 'well')!, none = { layers: [], outside: 0 }; // an open end without load
type C=[number,number]; const K=(w:number)=>2*Math.PI/w; const Y=(side:any,w:number):C=>{ let y:C=[side.outside,0]; for(const [n,d] of [...side.layers].reverse()){ const c=Math.cos(n*K(w)*d),q=Math.sin(n*K(w)*d); const x:C=[c+y[1]*q/n, -y[0]*q/n], z:C=[y[0]*c, y[1]*c-n*q]; const m=x[0]**2+x[1]**2; y=[(z[0]*x[0]+z[1]*x[1])/m,(z[1]*x[0]-z[0]*x[1])/m]; } return y; };
for (const w of [970, 978.98, 980.5, 980.9815, 981.5, 982.98, 990]) console.log(w, 'above', Y(h.above, w).map(r5), 'below', Y(h.below, w).map(r5), 'sum', dip.load(h, w).map(r5));
const prof = [6000, 3000].map(d => { const f = modes(pub.vcsel(d, 2), { from: d < 4000 ? 970 : 978, to: 983, count: 1, gain: 'well', degree: 7, field: [120, 700] }).field, v = f.values, s = Array.from({ length: f.nr }, (_, i) => { let m = 0; for (let j = 0; j < f.nz; j++) m = Math.max(m, Math.abs(v[j * f.nr + i])); return m; }), top = Math.max(...s); return { d, radius: f.radius, v: s.map(x => r5((x / top) ** 2)) }; });
for (const p of prof) console.log(p.d, p.radius, p.v.filter((_, i) => i % 10 === 0));
const b = structuredClone(T.TEMPLATES.find((x: any) => x.id === 't-blazed')!.structure); console.log(JSON.stringify(b).slice(0, 900));
save('fix', { prof });
