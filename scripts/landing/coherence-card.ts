// Draws the card of the coherence experiment from the example that its page opens with.
// Usage: bun scripts/landing/coherence-card.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { coherence, initSync } from '../../src/wasm/optics_core.js';
import { EXPERIMENTS } from '../../src/lib/workbench/experiments';
import { toScene, type Coherence } from '../../src/lib/workbench/model';

const file = (path: string) => new URL(`../../${path}`, import.meta.url);
initSync({ module: readFileSync(file('src/wasm/optics_core_bg.wasm')) });
const { structure } = EXPERIMENTS['rcwa-incoherent']().examples[0].doc, layer = structure.layers.reduce((best, l, i, all) => l.thickness > all[best].thickness ? i : best, 0);
const points = Array.from({ length: 601 }, (_, i) => 628 + i * 0.02).map(wavelength => {
  const reply = JSON.parse(coherence(JSON.stringify({ scene: toScene({ ...structure, wavelength }), settings: { harmonics: 5 }, layer, spread: 100 }))) as { ok?: Coherence; error?: string };
  if (!reply.ok) throw new Error(reply.error);
  return reply.ok.reflected;
});
const top = Math.max(...points.map(p => p[0])) * 1.12;
const path = (kind: 0 | 2) => `M${points.map((p, i) => `${(i / (points.length - 1) * 320).toFixed(1)} ${(168 - p[kind] / top * 150).toFixed(1)}`).join('L')}`;
writeFileSync(file('public/landing/cards/rcwa-incoherent.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#07161F"/><path d="${path(0)}L320 168L0 168Z" fill="#5CC8E8" opacity=".14"/><path d="${path(0)}" fill="none" stroke="#5CC8E8" stroke-width="2"/><path d="${path(2)}" fill="none" stroke="#F2C94C" stroke-width="3.5"/></svg>\n`);
