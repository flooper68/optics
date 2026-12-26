import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { expect, test } from 'bun:test';
import run from './spinning-magnet.json'; import stored from './ball-2025.json';
import { levelAt, unpack, wayAt } from '../lib/field3d/recording';
import { BALL, WHEEL, exact, type Said } from '../lib/space/drive'; import { pushOnBall } from '../lib/space/exact';

const { plate, ball, speeds, twice, measured } = run, open = (name: string) => unpack(new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/simulations/magnet-${name}.bin.gz`, import.meta.url)))));
const apart = (a: Omit<Said, 'torque' | 'work'>, b: Omit<Said, 'torque' | 'work'>) => { const whole = Math.hypot(b.away, b.along); return Math.max(Math.abs(a.away - b.away) / whole, Math.abs(a.along - b.along) / whole, Math.abs(a.heat / b.heat - 1)); };
/** The limits were fixed before the solver was written. A new run of scripts/simulations/spinning-magnet.ts has to stay inside them. */
test('two methods agree on the wheel and on the ball', () => { expect(apart(plate.finest, plate.volume)).toBeLessThan(.03); expect(apart(ball.finest, ball.volume)).toBeLessThan(.03); });
test('the finest grid changes little', () => { expect(apart(plate.fine, plate.finest)).toBeLessThan(.01); expect(apart(ball.fine, ball.finest)).toBeLessThan(.01); });
test('the work that turns the magnet becomes heat', () => { for (const r of [plate.finest, plate.volume, ball.finest, ball.volume]) expect(Math.abs(r.work / r.heat - 1)).toBeLessThan(.01); });
test('the measured values are inside the limits, but for the one that the page names', () => {
  const miss = measured.points.map(p => Math.abs(p.measured[0] / p.grid - 1)); expect(miss.length).toBe(100); expect(miss.reduce((a, b) => a + b, 0) / 100).toBeLessThan(.15);
  const over = measured.points.filter((_, i) => miss[i] > .25); expect(over.map(p => [p.name, Math.round(p.distance)])).toEqual([['force along the axis', 120]]);
  // The page says that every measured value is smaller than the calculated one, and that one is one of the weakest forces.
  expect(measured.points.every(p => p.measured[0] < p.exact && p.measured[0] < p.grid)).toBe(true); const forces = measured.points.filter(p => !p.name.startsWith('torque')).map(p => p.measured[0]).sort((a, b) => a - b); expect(forces.length).toBe(60); expect(forces.indexOf(over[0].measured[0])).toBeLessThan(7);
  expect(stored.source).toBe('barker-2025-turning-dipole');
});
test('the story of the two pushes holds', () => {
  // At low speed the push along is larger, at high speed the push away. The first has a peak, the second only grows.
  expect(speeds[0].along).toBeGreaterThan(5 * speeds[0].away); const last = speeds.at(-1)!; expect(last.away).toBeGreaterThan(2 * last.along);
  expect(speeds.every((s, i) => !i || s.away > speeds[i - 1].away)).toBe(true); const top = speeds.reduce((a, s, i) => s.along > speeds[a].along ? i : a, 0); expect(speeds.every((s, i) => !i || (i <= top ? s.along > speeds[i - 1].along : s.along < speeds[i - 1].along))).toBe(true);
  for (const t of twice) expect(apart(t, speeds.find(s => s.speed === t.speed)!)).toBeLessThan(.03);
});
test('the solver is close to the exact solution on both grids that the page names', () => { const e = ball.exact, force = Math.hypot(e.away, e.along); for (const v of [(ball.finest.away - e.away) / force, (ball.finest.along - e.along) / force, ball.finest.torque / e.torque - 1]) expect(Math.abs(v)).toBeLessThan(.01); expect(measured.formula).toBeCloseTo(Math.max(...measured.points.map(p => Math.abs(p.grid / p.exact - 1))), 4); expect(measured.formula).toBeLessThan(.02); });
/** Said in the film, which cannot be changed by a new run. */
test('the film says the right numbers', () => {
  expect(plate.finest.away).toBeGreaterThan(5.75); expect(plate.finest.away).toBeLessThan(6); expect(Math.round(plate.finest.along)).toBe(5); expect(Math.round(Math.hypot(plate.finest.away, plate.finest.along) / 9.81 * 10)).toBe(8);
  expect(speeds.reduce((a, b) => b.along > a.along ? b : a).speed).toBe(15); expect(Math.round(plate.finest.cells / 1e4)).toBe(13); expect(plate.finest.steps).toBe(512); expect(Math.round(measured.average * 100)).toBe(10); expect(Math.round(measured.worst.miss * 100)).toBe(27);
});
test('beside the magnet the ball is turned the other way, on the axis the same way', () => { expect(exact(BALL).torque).toBeLessThan(0); expect(exact({ ...BALL, angle: 0 }).torque).toBeGreaterThan(0); expect(ball.finest.torque).toBeLessThan(0); });
test('the copper ball of 2021 is far from the exact solution, as the page says', () => { expect(measured.earlier.push).toBeLessThan(.4 * .199); expect((pushOnBall({ radius: .025, sigma: 5.8e7, turns: 8, moment: 138, at: [0, 0, -.07] }).force[2] * 1e3).toFixed(0)).toBe('199'); });
test('the stored pictures show what the page says', () => {
  const rec = open('plate'), wheel = rec.scene.magnets![0].through, mean = (r: number) => { let s = 0, n = 0; for (let t = 100; t < 200; t += 10) for (let a = 200; a <= 340; a += 20) { s += levelAt(rec, 1, t, [r * Math.cos(a * Math.PI / 180), 0, wheel[2] + r * Math.sin(a * Math.PI / 180)]); n++; } return s / n; };
  // The field is strong outside the wheel and weak inside.
  expect(mean(WHEEL.ring + 20)).toBeGreaterThan(1.5 * mean(WHEEL.ring - 20));
  // The push that is drawn is the one that the page prints: down and along the way of the near side.
  const push = rec.scene.push!.force.map(l => l.slice(-128).reduce((s, v) => s + v, 0) / 128); expect(push[2]).toBeCloseTo(-plate.finest.away, 1); expect(Math.abs(push[0])).toBeCloseTo(plate.finest.along, 1); expect(Math.abs(push[1])).toBeLessThan(.01);
  const near = rec.scene.magnets![0], speed = Math.sign(near.axis[1]); expect(Math.sign(push[0])).toBe(-speed);
  // The rings of current run both ways under the wheel at the same moment.
  const rows = Array.from({ length: 21 }, (_, i) => -50 + 5 * i).map(x => wayAt(rec, 0, 150, [x, 0, -1])[1]); expect(Math.min(...rows)).toBeLessThan(-.8); expect(Math.max(...rows)).toBeGreaterThan(.8);
});
