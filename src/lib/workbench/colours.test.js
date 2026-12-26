import { expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { cavity, initSync, solve } from '../../wasm/optics_core.js';
import { modeVolume, peak, purcell } from './devices';
import { getMethod, settingsFor } from './methods';
import { layer, shape, toScene } from './model';
import { EVEN, GROWING, discAbsorber, germaniumOnGold, micropillar, wingScale } from './published';

/* The numbers on the pages about the butterfly, germanium on gold, the gold discs and the micropillar.
   Some take minutes and were calculated once: the discs with 14 elements, and with 7 and 8 harmonics; the pillar with degree 11; and the endlessly wide pillar. */
initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const run = (s, id = 'li', settings = {}) => { const o = solve(JSON.stringify({ scene: toScene(s), method: id, settings: { ...settingsFor(getMethod(id), s.kind, {}), ...settings } })), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; };
const near = (v, want, by) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(by);
const mean = (make, id, settings) => { const [a, b] = ['TE', 'TM'].map(p => run(make(p), id, settings)), half = k => (a[k] + b[k]) / 2; return { r: half('reflected'), t: half('transmitted'), a, b }; };
const part = (o, m, side) => [o.a, o.b].reduce((t, v) => t + v.orders.filter(q => q.m === m).reduce((x, q) => x + q[side], 0) / 2, 0), back = (o, m = 0) => part(o, m, 'r');
const wing = (l, o = {}) => mean(p => wingScale(o.widths ?? EVEN, l, p, o.medium ?? 1), 'li', { harmonics: 10 });

test('the butterfly scale: both peaks, and the same from three methods', () => {
  for (const [p, from, at, value] of [['TE', 460, 477, 0.583], ['TM', 424, 443, 0.691]]) { const q = peak(Array.from({ length: 10 }, (_, i) => [from + 4 * i, run(wingScale(EVEN, from + 4 * i, p), 'li', { harmonics: 10 }).reflected])); near(q.at, at, 1.2); near(q.value, value, 0.002); }
  for (const [id, r] of [['li', 0.689], ['eme', 0.688], ['fem', 0.689]]) near(run(wingScale(EVEN, 445, 'TM'), id).reflected, r, 0.0012);
  const [a, b] = [10, 20].map(harmonics => run(wingScale(EVEN, 445, 'TM'), 'li', { harmonics }).reflected); near(a, b, 0.0005);
}, 120000);
test('more lamellae reflect more blue, and a pointed top less', () => {
  for (const [n, r, t] of [[2, 0.13, 0.58], [4, 0.32, 0.36], [8, 0.54, 0.12], [16, 0.61, 0.02]]) { const o = wing(470, { widths: Array(n).fill(368) }); near(o.r, r, 0.006); near(o.t, t, 0.006); }
  near(run(wingScale(GROWING, 478), 'li', { harmonics: 10 }).reflected, 0.14, 0.005);
}, 60000);
test('the shift of the lamellae sends the blue to both sides, and alcohol takes it away', () => {
  const o = wing(488); near(back(o), 0.06, 0.005); near(back(o, 1) + back(o, -1), 0.5, 0.005); near(Math.asin(488 / 746) * 180 / Math.PI, 41, 0.2);
  const level = p => { const s = wingScale(EVEN, 488, p), rows = Array.from({ length: 8 }, () => [layer(62, 'air', [shape('chitin', 676)]), layer(145, 'air', [shape('chitin', 60)])]).flat(); return { ...s, layers: [...rows, ...s.layers.slice(-2)] }; }, flat = mean(level, 'li', { harmonics: 10 }); near(back(flat), 0.6, 0.006); near(back(flat, 1) + back(flat, -1), 0.06, 0.006);
  const wet = wing(488, { medium: 1.38 }), straight = part(wet, 0, 't'); near(wet.r, 0.014, 0.001); near(straight, 0.3, 0.006); near(wet.t - straight, 0.03, 0.006); const green = peak([540, 544, 548, 552, 556].map(w => [w, wing(w, { medium: 1.38 }).r])); near(green.at, 548, 1.5); near(green.value, 0.25, 0.003); near(1 - wet.r - wet.t, 2 / 3, 0.02); near(2 * (62 * 1.56 + 145), 483, 0.5);
}, 60000);

const coated = (h, w, theta = 7) => mean(p => germaniumOnGold(h, w, theta, p));
const darkest = (h, theta = 7) => { let best = [0, 9]; for (let w = 402; w <= 850; w += 2) { const { r } = coated(h, w, theta); if (r < best[1]) best = [w, r]; } return best; };
test('germanium on gold: the dark colour follows the thickness', () => {
  for (const [h, at, left, thinner] of [[7, 524, 0.2, 4], [10, 562, 0.19, 12], [15, 676, 0.14, 16], [20, 774, 0.09, 18], [25, 850, 0.05, 0]]) { const [w, r] = darkest(h); near(w, at, 1); near(r, left, 0.006); near(w - darkest(h * 0.95)[0], thinner, 1); }
  near((774 - 524) / 13, 19, 0.5); near((750 - 500) / 13, 19, 0.5);
  const [w, r] = darkest(15, 40); near(w, 676, 6); near(r, 0.15, 0.006); const tilted = coated(15, 670, 40); near(tilted.r, 0.154, 0.002); near(tilted.a.reflected, 0.235, 0.002); near(tilted.b.reflected, 0.073, 0.002);
}, 60000);
test('germanium on gold: where red light ends', () => {
  const deep = mean(p => { const s = germaniumOnGold(15, 670, 7, p); return { ...s, layers: s.layers.slice(0, 1), substrate: 'au' }; });
  near(deep.r, 0.14, 0.001); near(deep.t, 0.041, 0.001); near(1 - deep.r - deep.t, 0.819, 0.001); near(coated(0, 670).r, 0.96, 0.005); near(coated(0, 700).r, 0.97, 0.005);
  const thick = mean(p => { const s = germaniumOnGold(25, 850, 7, p); return { ...s, layers: s.layers.slice(0, 1), substrate: 'au' }; }); near(1 - thick.r - thick.t, 0.91, 0.005);
  const clear = mean(p => { const s = germaniumOnGold(15, 670, 7, p); return { ...s, materials: s.materials.map(m => m.id === 'ge' ? { ...m, model: { kind: 'constant', n: 4.6, k: 0 } } : m) }; }); near(clear.r, 0.7, 0.005); near(670 / 4 / 4.6, 36, 0.5);
});

const dip = (diameter, from, gap = 30) => { const q = peak([-15, 0, 15].map(d => [from + d, -run(discAbsorber(diameter, from + d, gap), 'fem', { resolution: 10 }).reflected])); return [q.at, -q.value]; };
test('gold discs: gap and width set the colour', () => {
  for (const [d, gap, from, at, left] of [[320, 30, 1503, 1503, 0.005], [320, 20, 1650, 1652, 0.06], [320, 40, 1432, 1430, 0.054], [280, 30, 1350, 1353, 0.001]]) { const [w, r] = dip(d, from, gap); near(w, at, 3); near(r, left, 0.006); }
  for (const [d, w, gap, r, by] of [[340, 1580, 30, 0.004, 0.006], [320, 1360, 60, 0.27, 0.02], [320, 1500, 150, 0.8, 0.01]]) near(run(discAbsorber(d, w, gap), 'fem', { resolution: 10 }).reflected, r, by);
  near(run(discAbsorber(0), 'li').reflected, 0.98, 0.005);
}, 400000);
test('gold discs: the angle, the mesh and the other method', () => {
  for (const [theta, te, tm] of [[20, 0.009, 0.007], [40, 0.04, 0.01]]) { const s = discAbsorber(320, 1500, 30, theta); near(run({ ...s, psi: 90 }, 'fem', { resolution: 10 }).reflected, te, 0.004); near(run({ ...s, psi: 0 }, 'fem', { resolution: 10 }).reflected, tm, 0.004); }
  near(run(discAbsorber(), 'fem', { resolution: 8 }).reflected, 0.11, 0.005); near(run(discAbsorber(), 'fem', { resolution: 10 }).reflected, 0.007, 0.001);
  for (const [harmonics, at] of [[5, 1454], [6, 1521]]) { const q = peak([-20, 0, 20].map(d => [at + d, -run(discAbsorber(320, at + d), 'normal', { harmonics }).reflected])); near(q.at, at, 8); expect(-q.value).toBeLessThan(0.035); }
}, 400000);

const mode = (diameter, top, at, degree = 9) => { const s = micropillar(diameter, top, at), o = JSON.parse(cavity(JSON.stringify({ scene: toScene(s), degree, from: at - 4, to: at + 4, count: 1, cladding: 3000, field: [160, 1600] }))); if (o.error) throw new Error(o.error); return { ...o.ok.modes[0], volume: modeVolume(s, o.ok) }; };
test('micropillars: quality, volume and how much faster a source gets', () => {
  for (const [d, top, at, q, volume, real, faster] of [[1500, 15, 998.73, 5380, 11.9, 3150, 20], [1000, 15, 985.45, 5040, 5.75, 2000, 26], [1500, 9, 998.73, 818, 11.2, 800, 5], [900, 9, 980.3, 882, 5, 450, 7]]) { const m = mode(d, top, at); near(m.q / q, 1, 0.003); near(m.volume, volume, 0.08); near(purcell(real, m.volume), faster, 0.6); if (d === 900) near(1239.842 / m.wavelength, 1.265, 0.0005); }
  const find = (s, at) => { const t = { ...s, wavelength: at }, o = JSON.parse(cavity(JSON.stringify({ scene: toScene(t), degree: 7, from: at - 8, to: at + 8, count: 1, cladding: 3000, field: [160, 1600] }))).ok; return { q: o.modes[0].q, volume: modeVolume(t, o) }; }, pillar = micropillar(1000, 15, 985.45), one = find(pillar, 985.45), other = find({ ...pillar, layers: pillar.layers.map(l => ({ ...l, thickness: 0.97 * l.thickness })) }, 0.97 * 985.45); near(other.q / one.q, 1.025, 0.006); near(other.volume / one.volume, 1.09, 0.02); near(one.volume, 5.8, 0.05);
  near(mode(1000, 15, 985.45, 7).q, 5085, 5); near(1 / (1 / 2000 - 1 / 5040), 3300, 30); near((985.35 / 3495) ** 3, 0.022, 0.0005);
}, 400000);
