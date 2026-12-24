import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import { getMethod, settingsFor } from './methods';
import { toScene } from './model';
import { throughRods, woodpile } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const by = (id, harmonics) => ({ solve: async s => { const m = getMethod(id), o = solve(JSON.stringify({ scene: toScene(s), method: id, settings: { ...settingsFor(m, s.kind, {}), harmonics } })), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; } });
const li = by('li', 3), near = (v, want, d) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(d), percent = async (layers, wavelength = 11000, more = {}) => 100 * await throughRods(li, woodpile(layers, wavelength, more));

test('every layer takes away light, as in the table on the page', async () => {
  for (const [n, want] of [[2, 84], [3, 41.6], [4, 27.2], [5, 9.2], [8, 1.27]]) near(await percent(n), want, 0.2);
}, 60000);
test('the dark range of five layers and its edges', async () => {
  for (const w of [10100, 11600, 14800]) expect(await percent(5, w)).toBeLessThan(30);
  for (const w of [9900, 15000]) expect(await percent(5, w)).toBeGreaterThan(30);
  const tilted = w => percent(5, w, { theta: 60 }); near(await tilted(11400), 2.1, 0.2); expect(await tilted(10300)).toBeGreaterThan(30); expect(await tilted(10600)).toBeLessThan(30);
}, 60000);
test('without the shift, and with a low index, more light passes', async () => {
  near(await percent(8, 11000, { shift: false }), 5.7, 0.2); near(await percent(8, 8000, { index: 2 }), 49, 1);
}, 60000);
test('eight layers are dark from every direction', async () => {
  for (const phi of [0, 45]) for (const theta of [30, 60, 75]) expect(100 * await throughRods(li, { ...woodpile(8, 11500, { theta }), phi })).toBeLessThan(2);
}, 60000);
test('a second method and more harmonics give the same light', async () => {
  const want = await throughRods(li, woodpile(5)); for (const t of [by('li', 4), by('eme', 4)]) near(await throughRods(t, woodpile(5)) / want, 1, 0.03);
}, 60000);
test('a bare wafer lets 68% in', async () => near((await li.solve({ ...woodpile(5), layers: [{ ...woodpile(5).layers[0], base: 'air', background: 'air', shapes: [] }] })).transmitted, 0.68, 0.005), 60000);
