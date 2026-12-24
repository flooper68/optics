import { readFileSync } from 'node:fs'; import { pub, dip, dev, modes, save, span, r5, flatten, go } from './lib.ts';
const G = JSON.parse(readFileSync('data-grating.json', 'utf8')), k = 2 * Math.PI / 1550;
// Endless bars: even modes from the exact equation, wall by wall.
const bars = [['mirror-tm', true], ['mirror-te', false]].map(([id, tm]: any) => {
  const s = pub.EXAMPLES.find((e: any) => e.id === id)!.structure, l = s.layers.find((v: any) => v.shapes.length), P = s.period, w = l.shapes[0].width, h = l.thickness, m = (q: string) => s.materials.find((v: any) => v.id === q).model, n = m(l.shapes[0].material).n, g = P - w, es = n * n, p = tm ? es : 1;
  const part = (q: number, half: number) => q >= 0 ? Math.sqrt(q) * Math.sin(Math.sqrt(q) * half) : -Math.sqrt(-q) * Math.sinh(Math.sqrt(-q) * half), c = (q: number, half: number) => q >= 0 ? Math.cos(Math.sqrt(q) * half) : Math.cosh(Math.sqrt(-q) * half);
  const f = (n2: number) => { const a = k * k * (es - n2), b = k * k * (1 - n2); return part(a, w / 2) / p * c(b, g / 2) + part(b, g / 2) * c(a, w / 2); }, roots: number[] = [];
  for (let x = es; x > -4; x -= 0.002) if (f(x) * f(x - 0.002) < 0) { let a = x - 0.002, b = x; for (let i = 0; i < 60; i++) { const q = (a + b) / 2; if (f(a) * f(q) <= 0) b = q; else a = q; } roots.push((a + b) / 2); }
  const shape = (n2: number) => { const a = k * k * (es - n2), b = k * k * (1 - n2), v = span(-P / 2, P / 2, 201).map(x => Math.abs(x) <= w / 2 ? c(a, Math.abs(x)) * c(b, g / 2) : c(b, P / 2 - Math.abs(x)) * c(a, w / 2)), top = Math.max(...v.map(Math.abs)); return v.map(x => r5(x / top)); };
  const two = roots.slice(0, 2).map(n2 => { const v = shape(n2), xs = span(-P / 2, P / 2, 201); const weight = v.map((x, i) => x * x / (tm && Math.abs(xs[i]) <= w / 2 ? es : 1)), inside = weight.filter((_, i) => Math.abs(xs[i]) <= w / 2).reduce((a, b) => a + b, 0) / weight.reduce((a, b) => a + b, 0); return { n2, n: Math.sqrt(n2), inside, shape: v }; });
  console.log(id, 'period', P, 'width', w, 'height', h, 'index', n, 'roots', roots.map(x => x.toFixed(4)), 'phase one pass', (two[0].n - two[1].n) * h / 1550, two.map(v => v.inside.toFixed(3))); return { P, w, h, n, modes: two }; });
save('grating', { ...G, bars });
const D = JSON.parse(readFileSync('data-dipoles.json', 'utf8')), h = dip.hostOf(flatten(pub.vcsel(6000, 2)), 'well')!, A = span(0, 90, 1801), lobe = (w: number) => A.map(a => r5(dip.leaving(h, w, a * Math.PI / 180) / Math.max(1e-9, Math.sin(a * Math.PI / 180)) * Math.cos(a * Math.PI / 180)));
const shifts = span(-2.4, 2.4, 49).map(d => ({ d: r5(d), v: lobe(D.w0 + d).map((x, i, a) => i ? x : a[1]) }));
for (const s of shifts.filter((_, i) => i % 8 === 0)) { const m = Math.max(...s.v); console.log(s.d.toFixed(2), 'peak', m, 'at', A[s.v.indexOf(m)]); }
save('dipoles', { ...D, angles: undefined, lobes: undefined, shifts: shifts.map(s => ({ d: s.d, v: s.v.slice(0, 601) })) });
const S = JSON.parse(readFileSync('data-solar.json', 'utf8')), wires = structuredClone(pub.EXAMPLES.find((x: any) => x.id === 'wires')!.structure), list = [...Array.from({ length: 62 }, (_, i) => 305 + 10 * i), 922.5], a4 = list.map(x => { const o = go({ ...wires, wavelength: x }, 'normal', { harmonics: 4 }); return [x, dev.absorbed(o), o.reflected] as any; });
S.wires = a4.map((v: any) => [v[0], r5(v[1])]); S.reflect.wires = a4.map((v: any) => r5(v[2])); S.currents.wires = dev.current(S.wires, 'direct'); console.log(S.currents); save('solar', S);
