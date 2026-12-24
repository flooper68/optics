import { go, pub, save, span, pack, r5 } from './lib.ts';
const K = await import('../../../src/lib/workbench/cooling.ts');
/** The mirror that cools itself. Curves are flat-layer results of the scattering matrix method. */
const L = pub.COOLING_LAYERS, S = pub.coolingMirror, R = (l: any, w: number, a = 0) => r5(go(S(l, w, a), 'li').reflected), t: any = { solve: async (s: any) => go(s, 'li') };
const heatW = span(2600, 25000, 225), sunW = span(300, 2500, 441), long = [...heatW], o: any = { stack: L };
o.heat = Object.fromEntries(([['all', L], ['silver', []], ['thick', L.slice(0, 3)]] as const).map(([k, l]) => [k, long.map(w => [w / 1000, r5(1 - R(l, w, 5))])]));
o.sun = Object.fromEntries(([['all', L], ['silver', []], ['thick', L.slice(0, 3)]] as const).map(([k, l]) => [k, sunW.map(w => [w, R(l, w)])]));
o.light = K.SUNLIGHT.filter(([w]: any) => w <= 2500).map(([w, p]: any, i: number, a: any[]) => [w, r5(p / (i ? (w <= 1200 ? 5 : 10) : 2.5))]);
o.black = long.map(w => [w / 1000, r5(K.planck(w, 291) * 1000)]); o.sky = long.map(w => [w / 1000, r5(K.skyOpen(w))]); o.measured = long.map(w => [w / 1000, r5(K.measured(w))]);
// Net power at each temperature, without the heat from the air and with it.
const e = await K.emissivity(t, S()), reflected = await K.sunReflected(t, S()), W = Array.from({ length: 235 }, (_, i) => 2550 + 100 * i), sent = (T: number) => W.reduce((s, w, i) => s + 100 * K.planck(w, T) * e[i].reduce((a: number, b: number) => a + b, 0) / 8, 0), b = K.balance({ reflected, emissivity: e });
o.balance = b; o.net = span(0, 8, 81).map(d => { const P = sent(291 - d) - b.fromSky - b.fromSun; return [d, r5(P), r5(6.9 * d)]; });
// Share per wavelength of what is sent out, and of what the sky sends back.
o.out = W.map((w, i) => { const f = e[i].map((v: number, j: number) => [v, v * (1 - K.skyOpen(w) ** (1 / Math.cos(K.ANGLES[j] * Math.PI / 180)))]), m = (k: number) => f.reduce((a: number, x: number[]) => a + x[k], 0) / 8; return [w / 1000, r5(1000 * K.planck(w, 291) * m(0)), r5(1000 * K.planck(w, 291) * m(1))]; });
for (const [k, w, above] of [['wave', 9500, 9000], ['green', 550, 1400]] as const) { const r = go({ ...S(L, w) }, 'li', {}, { nx: 4, nz: 640, above, below: 200, component: 1 }); o[k] = { info: r.field, ...pack(r.values!) }; }
save('p-cool', o);
