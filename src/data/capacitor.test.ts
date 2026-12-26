import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { unpack, wayAt } from '../lib/field3d/recording';
import { expect, test } from 'bun:test';
import run from './capacitor.json';
/** The limits were fixed before the solver was written. A new run of scripts/simulations/capacitor.ts has to stay inside them. */
test('the two finest grids agree, and the open sides send nothing back', () => { expect(run.grids.middle).toBeLessThan(.02); expect(run.grids.edge).toBeLessThan(.02); expect(run.box).toBeLessThan(.02); });
test('no energy is lost', () => expect(run.energy.missing).toBeLessThan(.01));
test('the magnetic field between the plates is a straight line with the slope of the changing electric field, at every single point', () => { for (const p of run.slow.spots.filter(p => p.r <= 6)) for (const s of p.slopes) expect(Math.abs(s / run.slow.maxwell - 1)).toBeLessThan(.02); });
test('the voltage swings like the simple circuit', () => { expect(Math.abs(run.swing.period / run.simple.period - 1)).toBeLessThan(.1); expect(Math.abs(run.swing.decay / run.simple.decay - 1)).toBeLessThan(.1); expect(Math.abs(run.swing.peak / run.simple.peak - 1)).toBeLessThan(.1); });
test('three methods agree on what each of them can answer', () => { for (const w of run.compare.waves) { expect(Math.abs(w.charge / run.compare.rest.charge - 1)).toBeLessThan(.01); expect(Math.abs(w.charge / (run.simple.farad * 1e12) - 1)).toBeLessThan(.02); } });
/** Said in the film, which cannot be changed by a new run. */
test('the film says the right numbers', () => { expect(run.swing.peak.toFixed(2)).toBe('1.54'); expect(run.simple.peak.toFixed(2)).toBe('1.54'); expect((run.swing.period * 1e9).toFixed(1)).toBe('2.8'); const gap = (ns: number) => { const i = run.curves.times.indexOf(ns); return run.curves.far[i] - run.curves.ringing[i]; }; expect(gap(.2)).toBeGreaterThan(.01); expect((run.fine.cells / 1e6).toFixed(1)).toBe('2.8'); expect(run.fine.steps).toBe(30982); expect((run.fine.step * 1e12).toFixed(2)).toBe('0.19'); });
test('the arrows point the right way: down between the plates, and around the current by the right-hand rule', async () => {
  const open = async (name: string) => unpack(new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/simulations/${name}.bin.gz`, import.meta.url))))), loop = await open('capacitor'), line = await open('capacitor-straight');
  // The upper plate is positive, so the field points down. Both halves of the picture agree, also the mirrored ones.
  for (const [x, y, z] of [[5, 0, .05], [-5, 2.5, -.05], [0, -5, .05]] as const) expect(wayAt(loop, 0, 3000, [x, y, z])[2]).toBeLessThan(-.97);
  // Above the upper wire the field points up, and below the lower wire too: away from positive, towards negative.
  for (const z of [14.2, -14.2]) expect(wayAt(loop, 0, 1000, [12.5, 0, z])[2]).toBeGreaterThan(.9);
  // The current runs down the straight wires. Seen from above, its field runs clockwise.
  for (const z of [.05, -.05, 6.75, -6.75]) for (const g of [0, 45, 135, 200, 290]) { const a = g * Math.PI / 180, w = wayAt(line, 1, 2000, [7.5 * Math.cos(a), 7.5 * Math.sin(a), z]); expect(w[0] * Math.sin(a) - w[1] * Math.cos(a)).toBeGreaterThan(.9); }
  // In the middle of the loop, the field of the current comes out on the side of the camera.
  expect(wayAt(loop, 1, 700, [12.5, 0, 2.25])[1]).toBeLessThan(-.97); expect(wayAt(loop, 1, 700, [12.5, 0, -2.25])[1]).toBeLessThan(-.97);
});
