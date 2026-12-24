import { pub, dip, modes, save, span, r5, flatten } from './lib.ts';
const s = flatten(pub.vcsel(6000, 2)), h = dip.hostOf(s, 'well')!, w0 = modes(s, { from: 978, to: 983, count: 1, gain: 'well' }).modes[0].wavelength;
const waves = [...span(940, 978, 39), ...span(978.2, 984, 59), ...span(985, 1020, 36)], total = waves.map(w => { const p = dip.power(h, w, 1500); return [w, p, dip.share(h, w, 5, 800) * p].map(r5); });
const angles = span(0, 90, 721), lobes = [w0, w0 - 2, 970, 960].map(w => ({ w, v: angles.map(a => r5(dip.leaving(h, w, a * Math.PI / 180) / Math.max(1e-9, Math.sin(a * Math.PI / 180)) * Math.cos(a * Math.PI / 180))) }));
const load = span(960, 1000, 801).map(w => [w, ...dip.load(h, w)].map(r5)), near = span(w0 - 1, w0 + 1, 401).map(w => [w, ...dip.load(h, w)].map(Number));
// Bare chip: the same well under a plain surface.
const bare = { index: 3.53, above: { layers: [[3.53, 3700]], outside: 1 }, below: { layers: [], outside: 3.53 } } as any;
console.log(w0, 'bare', dip.power(bare, w0), dip.share(bare, w0, 5), dip.share(bare, w0), 'laser', dip.power(h, w0), dip.share(h, w0, 5), dip.share(h, w0), [970, 960].map(w => [dip.power(h, w), dip.share(h, w, 5), dip.share(h, w)]));
save('dipoles', { w0, total, angles, lobes, load, near });
