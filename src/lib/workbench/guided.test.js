import { expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { initSync, solve } from '../../wasm/optics_core.js';
import { resonance } from './devices';
import { getMethod, settingsFor } from './methods';
import { toScene } from './model';
import { roundHoles } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const light = (r, f, k, { harmonics = 3, id = 'normal', psi = 90 } = {}) => { const s = roundHoles(r, f, k, psi), m = getMethod(id), o = solve(JSON.stringify({ scene: toScene(s), method: id, settings: { ...settingsFor(m, s.kind, {}), harmonics } })), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return v.ok; };
const line = (r, k, at, by, more) => { const c = resonance(Array.from({ length: 15 }, (_, i) => at + by * (i - 7) / 7).map(f => [f, light(r, f, k, more).reflected])); return { f: c.position, half: c.half, q: c.position / 2 / c.half }; };
const near = (v, want, share) => expect(Math.abs(v / want - 1), `${v} is not ${want}`).toBeLessThanOrEqual(share);

test('smaller holes hold the light longer, as in the table on the page', () => {
  for (const [r, at, by, q] of [[0.2, 0.382, 0.004, 204], [0.15, 0.3676, 0.0016, 462], [0.1, 0.35466, 0.0004, 1640]]) near(line(r, 0, at, by).q, q, 0.02);
}, 60000);
test('the hidden line: half the tilt, four times the time', () => {
  const rows = [[0.01, 0.34982, 0.00002, 38000], [0.02, 0.34938, 0.00008, 9300], [0.05, 0.3462, 0.0005, 1500], [0.1, 0.3361, 0.0012, 560], [0.2, 0.3102, 0.0018, 356]].map(([k, at, by, q]) => { const l = line(0.2, k, at, by); near(l.q, q, 0.02); return l.q * k * k; });
  for (const v of rows.slice(0, 3)) near(v, 3.75, 0.03);
  for (const f of [0.3495, 0.34982, 0.34995]) near(light(0.2, f, 0).transmitted, light(0.2, 0.3492, 0).transmitted, 0.02);
}, 60000);
/** Equations 2 to 10 of the paper with its own numbers for the plain film; only the place and half the width of the line are ours. */
const formula = (f, at, half) => { const e = 7.18 + 15.18 * f - 14.16 * f * f, a = 2 * Math.PI * Math.sqrt(f * f - 0.04), b = 2 * Math.PI * Math.sqrt(e * f * f - 0.04), p = b / 2, c = Math.cos(p), d = (a * a + b * b) / (2 * a * b) * Math.sin(p), n = c * c + d * d, t = [c / n, d / n], g = (b * b - a * a) / (2 * a * b) * Math.sin(p), r = [-g * t[1], g * t[0]], x = (f - at) / half, w = [1 / (1 + x * x), x / (1 + x * x)], s = [t[0] + r[0], t[1] + r[1]]; return (t[0] - s[0] * w[0] + s[1] * w[1]) ** 2 + (t[1] - s[0] * w[1] - s[1] * w[0]) ** 2; };
test('the formula of the paper gives the shape of both lines', () => {
  for (const [at, by, most] of [[0.3101, 0.0018, 0.005], [0.36306, 0.0003, 0.05]]) { const l = line(0.2, 0.2, at, by, { harmonics: 4 }), all = []; for (let i = -10; i <= 10; i++) { const f = l.f + i * 0.8 * l.half, t = light(0.2, f, 0.2, { harmonics: 4 }).transmitted; all.push(t); expect(Math.abs(t - formula(f, l.f, l.half)), `${f}`).toBeLessThan(most); } expect(Math.min(...all)).toBeLessThan(0.02); expect(Math.max(...all)).toBeGreaterThan(0.95); }
}, 60000);
test('light with the other polarization does not see these lines', () => { for (const at of [0.3102, 0.3633]) { const v = [-0.0005, 0, 0.0005].map(d => light(0.2, at + d, 0.2, { psi: 0 }).transmitted); expect(Math.max(...v) - Math.min(...v)).toBeLessThan(0.03); } });
