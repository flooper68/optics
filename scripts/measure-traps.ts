/** Runs the four misleading calculations of src/lib/workbench/traps.ts and writes them to src/data/method-traps.json for /methods/precision/. Run: `bun scripts/measure-traps.ts`. */
import { readFileSync, writeFileSync } from 'node:fs';
import * as core from '../src/wasm/optics_core.js';
import { difference, solveCase, type Case } from '../src/lib/workbench/measured-methods';
import { LADDER, TRAPS } from '../src/lib/workbench/traps';
import type { Settings, Structure } from '../src/lib/workbench/model';

core.initSync({ module: readFileSync(new URL('../src/wasm/optics_core_bg.wasm', import.meta.url)) });
const run = (structure: Structure, method: string, settings: Partial<Settings>) => solveCase(core.solve, { id: structure.name, structure } as unknown as Case, method, settings).out, short = (v: number) => Number(v.toPrecision(3));
const traps = Object.fromEntries(TRAPS.map(t => {
  const best = run(t.structure, t.reference.method, t.reference.settings), at = (n: number) => run(t.structure, t.method, { ...t.fixed, harmonics: n }); let before = null as ReturnType<typeof run> | null;
  const points = t.steps.map(n => { const o = at(n), sign = t.sign === 'energy' ? Math.abs(1 - o.reflected! - o.transmitted!) : t.sign === 'change' ? before && difference(o, before) : difference(o, run(t.structure, t.sign.method, { ...t.fixed, harmonics: n })); before = o; return { setting: n, sign: sign === null ? null : short(sign), error: short(difference(o, best)) }; });
  console.log(t.id, points.map(p => `${p.setting}: ${p.sign} / ${p.error}`).join('  ')); return [t.id, points];
}));
const best = run(LADDER.structure, LADDER.reference.method, LADDER.reference.settings).transmitted!, ladder = { exact: Number(best.toFixed(6)), points: LADDER.steps.map(n => { const o = run(LADDER.structure, LADDER.method, { resolution: n, padding: 1 }); console.log(n, o.transmitted, o.notes.join('|').slice(0, 120)); return { setting: n, value: Number(o.transmitted!.toFixed(6)) }; }) };
console.log('exact', best); writeFileSync(new URL('../src/data/method-traps.json', import.meta.url), `${JSON.stringify({ traps, ladder }, null, 1)}\n`);
