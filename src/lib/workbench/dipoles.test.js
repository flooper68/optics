import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cavity, initSync } from '../../wasm/optics_core.js';
import { hostOf, leaving, load, power, share } from './dipoles';
import { bareChip, flatLaser } from './experiments';
import { toScene } from './model';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const laser = hostOf(flatLaser(), 'well'), bare = hostOf(bareChip(), 'well'), none = { layers: [], outside: 1.5 };

test('in plain material a dipole gives exactly the light of plain material', () => { expect(power({ index: 1.5, above: none, below: none }, 600)).toBeCloseTo(1, 6); });
test('near a glass surface it gives the light of a separate sum over angles', () => { expect(power({ index: 1.5, above: { layers: [[1.5, 200]], outside: 1 }, below: none }, 980)).toBeCloseTo(0.9386, 4); });
test('near an almost perfect mirror it follows the formula on the page', () => {
  // The index is so high that hardly any light enters the mirror.
  for (const d of [0.2, 0.33, 0.6, 1.1]) { const x = 4 * Math.PI * d, want = 1 - 1.5 * (Math.sin(x) / x + Math.cos(x) / x ** 2 - Math.sin(x) / x ** 3); expect(power({ index: 1, above: { layers: [], outside: 1 }, below: { layers: [[1, 600 * d]], outside: 4000 } }, 600)).toBeCloseTo(want, 2); }
});
test('a sheet of dipoles needs the wavelength and the gain that the mode finder gives', () => {
  let [a, b] = [980, 982]; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (load(laser, a)[1] * load(laser, c)[1] <= 0) b = c; else a = c; }
  const index = load(laser, a)[0] / (2 * laser.index * (2 * Math.PI / a) * 5), r = JSON.parse(cavity(JSON.stringify({ scene: toScene(flatLaser()), from: 978, to: 984, count: 1, gain: 'well' }))).ok.modes[0];
  expect(Math.abs(a - r.threshold.wavelength)).toBeLessThan(0.001); expect(a).toBeCloseTo(980.98, 2); expect(index).toBeCloseTo(0.0091, 4); expect(Math.abs(r.threshold.index)).toBeCloseTo(0.0091, 4); expect(r.q).toBeGreaterThan(23600); expect(r.q).toBeLessThan(23680);
});
test('the numbers printed on the page', () => {
  expect(share(laser, 980.9815, 5)).toBeCloseTo(0.0743, 3); expect(share(laser, 980.9815)).toBeCloseTo(0.0776, 3); expect(share(laser, 980.98, 5)).toBeGreaterThan(0.07); expect(share(bare, 980.98, 5)).toBeCloseTo(0.00016, 5); expect(share(bare, 980.98)).toBeCloseTo(0.02, 3);
}, 60000);
test('the total stays close to that of plain material', () => { const all = Array.from({ length: 27 }, (_, i) => power(laser, 940 + 3 * i, 400)); expect(Math.min(...all)).toBeCloseTo(0.87, 2); expect(Math.max(...all)).toBeLessThan(1.18); }, 60000);
test('the beam disappears above its wavelength and opens into a cone below it', () => {
  expect(share(laser, 982.98, 5)).toBeLessThan(0.002);
  const cone = Array.from({ length: 300 }, (_, i) => i / 10 * Math.PI / 180).reduce((m, t) => leaving(laser, 978.98, t) > leaving(laser, 978.98, m) ? t : m, 0.001) * 180 / Math.PI; expect(cone).toBeGreaterThan(11); expect(cone).toBeLessThan(13);
}, 60000);
