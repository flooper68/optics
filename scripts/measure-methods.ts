/** Runs every workbench method on a few test structures with finer and finer settings, and writes the error and the time of each run to
 * src/data/method-measurements.json. The method pages show these numbers. Run: `bun scripts/measure-methods.ts [case…]`.
 * Times belong to the computer that ran it; the errors do not. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import * as core from '../src/wasm/optics_core.js';
import { CASES, difference, solveCase, seriesOf, type CaseId, type Point } from '../src/lib/workbench/measured-methods';

core.initSync({ module: readFileSync(new URL('../src/wasm/optics_core_bg.wasm', import.meta.url)) });
const file = new URL('../src/data/method-measurements.json', import.meta.url), LIMIT = 12, BUDGET = 24;
/** Time that this program used the processor, so waiting for other programs does not count. */
const clock = () => { const t = process.cpuUsage(); return (t.user + t.system) / 1000; };
type Row = { method: string; points: Point[] };
const stored = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { cases: {} }, wanted = process.argv.slice(2) as CaseId[];
for (const c of CASES.filter(c => !wanted.length || wanted.includes(c.id))) {
  const best = solveCase(core.solve, c, c.reference.method, c.reference.settings).out, rows: Row[] = [];
  const check = c.check && difference(solveCase(core.solve, c, c.check.method, c.check.settings).out, best);
  console.log(c.id, 'reference', c.reference.method, check === undefined ? '' : `second method differs by ${check.toExponential(1)}`);
  for (const id of c.methods) {
    const points: Point[] = []; let spent = 0;
    for (const s of seriesOf(id, c)) {
      if (spent > BUDGET) break; const a = solveCase(core.solve, c, id, s.settings, clock); let ms = a.ms; spent += ms / 1000;
      // Short runs are repeated, because other work on the computer only ever makes them slower.
      for (let k = 0, sum = 0; ms < 1500 && (k < 4 || sum < 60 && k < 200); k++, sum += ms) ms = Math.min(ms, solveCase(core.solve, c, id, s.settings, clock).ms);
      points.push({ setting: s.value, error: Number(difference(a.out, best).toPrecision(3)), ms: Number(ms.toPrecision(2)), unknowns: a.out.unknowns ?? null, coarsened: a.out.notes.some(n => /enlarged|coarsened|raised|At most/.test(n)) });
      if (a.ms > LIMIT * 1000) break;
    }
    rows.push({ method: id, points }); console.log(' ', id, points.map(p => `${p.setting}:${p.error}(${p.ms}ms${p.coarsened ? '*' : ''})`).join(' '));
  }
  const old = stored(); old.cases[c.id] = { check: check === undefined ? null : Number(check.toPrecision(2)), rows };
  old.computer = `${cpus()[0].model}, one thread, WebAssembly`; writeFileSync(file, `${JSON.stringify(old, null, 1)}\n`);
}
