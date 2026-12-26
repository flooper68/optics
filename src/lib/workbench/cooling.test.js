import { expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import { ANGLES, SUNLIGHT, balance, cooling, emissivity, measured, planck, skyOpen, sunReflected } from './cooling';
import { getMethod, settingsFor } from './methods';
import { toScene } from './model';
import { COOLING_LAYERS, coolingMirror } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const at = (s, id = 'li') => { const m = getMethod(id), o = solve(JSON.stringify({ scene: toScene(s), method: id, settings: settingsFor(m, s.kind, {}) })), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; };
const tools = { solve: async s => at(s) }, near = (v, want, by) => expect(Math.abs(v - want), `${v} is not ${want}`).toBeLessThanOrEqual(by), waves = Array.from({ length: 235 }, (_, i) => 2550 + 100 * i), same = f => waves.map(w => ANGLES.map(() => f(w)));

test('sunlight, heat and sky are what the page says', () => {
  near(SUNLIGHT.reduce((s, [, p]) => s + p, 0), 1000, 2);
  // Stefan and Boltzmann, over all wavelengths, and Wien for the peak.
  let all = 0, top = [0, 0]; for (let w = 1000; w < 1e6; w += 50) { const p = planck(w, 291); all += 50 * p; if (p > top[0]) top = [p, w]; } near(all, 5.670374e-8 * 291 ** 4, 0.5); near(top[1], 9960, 60);
  const open = waves.filter(w => w > 8000 && w < 13000).map(skyOpen); near(open.reduce((s, v) => s + v, 0) / open.length, 0.8, 0.01);
  near(balance({ reflected: 1, emissivity: same(() => 1) }).net, 101, 0.5); near(balance({ reflected: 0, emissivity: same(() => 1) }).below, -55, 0.5);
});
test('the balance of the mirror, and what changes it', async () => {
  const s = coolingMirror(), reflected = await sunReflected(tools, s), e = await emissivity(tools, s), whole = balance({ reflected, emissivity: e }), below = weather => balance({ reflected, emissivity: e }, weather).below;
  near(reflected, 0.974, 0.0005); for (const [k, v] of Object.entries({ radiated: 137, fromSky: 82.1, fromSun: 22.4, net: 32.5 })) near(whole[k], v, 0.06); near(whole.below, 3.7, 0.05);
  near(below({ sun: 0 }), 6.2, 0.05); near(below({ leak: 0 }), 17.7, 0.05); near(below({ leak: 4 }), 5.5, 0.05); near(below({ leak: 8 }), 3.3, 0.05);
  const real = balance({ reflected, emissivity: same(measured) }); near(real.net, 38.6, 0.05); near(real.below, 4.3, 0.05);
  expect(balance({ reflected: 0.9367, emissivity: e }).net).toBeGreaterThan(0); expect(balance({ reflected: 0.936, emissivity: e }).net).toBeLessThan(0);
}, 60000);
test('fewer layers', async () => {
  const silver = await cooling(tools, coolingMirror([])), thick = await cooling(tools, coolingMirror(COOLING_LAYERS.slice(0, 3)));
  near(silver.reflected, 0.978, 0.0005); near(silver.below, -2.55, 0.05); near(thick.reflected, 0.972, 0.0005); near(thick.net, 23, 0.05);
}, 60000);
test('silica alone', async () => { near((await cooling(tools, coolingMirror([['silica', 1045]]))).net, 14, 0.1); near((await cooling(tools, coolingMirror([['silica', 2000]]))).net, 40.2, 0.1); }, 60000);
test('single wavelengths, and a second method', async () => {
  const out = (w, layers = COOLING_LAYERS) => 1 - at(coolingMirror(layers, w)).reflected; near(out(9500), 0.89, 0.002); near(out(10000), 0.81, 0.005); near(out(11500), 0.36, 0.005); expect(out(9500, [])).toBeLessThan(0.01);
  for (const w of [350, 550, 1000, 9500, 12500]) near(at(coolingMirror(COOLING_LAYERS, w), 'eme').reflected, at(coolingMirror(COOLING_LAYERS, w)).reflected, 1e-6);
  let all = 0, back = 0; for (const [w, p] of SUNLIGHT) for (const polarization of ['TE', 'TM']) { all += p; back += p * at({ ...coolingMirror(COOLING_LAYERS, w, 60), polarization }).reflected; } near(back / all, 0.972, 0.0005);
}, 60000);
