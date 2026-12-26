/** Shows that a change of the solvers left every answer as it was, to the last bit.
 *
 *   bun scripts/answers.ts requests <file> <method>...   every example with these methods, one request on each line. Name only those that the change touches
 *   (cd core && cargo run --release --example answers -- <file> <answers>)     on the old code, then on the new code
 *   bun scripts/answers.ts compare <file> <old answers> <new answers>
 *
 * Both runs need the same computer, because computers round differently. */
import { readFileSync, writeFileSync } from 'node:fs';
import { EXAMPLES } from '../src/lib/workbench/published'; import { TEMPLATES } from '../src/lib/workbench/templates'; import { EXPERIMENTS } from '../src/lib/workbench/experiments';
import { METHODS, methodsFor } from '../src/lib/workbench/methods'; import { isSolid, type Run, type Structure } from '../src/lib/workbench/model'; import { fieldInput, runInput } from '../src/lib/workbench/view';
const [job, file, old, now] = process.argv.slice(2), wanted = process.argv.slice(4);
if (job === 'requests') {
  const known: string[] = METHODS.map(m => m.id), wrong = wanted.filter(m => !known.includes(m));
  if (!wanted.length || wrong.length) { console.error(`${wrong.length ? `Not a method: ${wrong.join(', ')}. ` : ''}Name the methods that the change touches: ${known.join(', ')}`); process.exit(1); }
  const lines = new Set<string>(), add = (s: Structure, r: Run) => wanted.includes(r.method) && lines.add(JSON.stringify({ task: 'solve', input: { ...runInput(s, r), ...fieldInput(s, r, { y: 0, component: isSolid(s.kind) ? 3 : 0 }) } }));
  // Known structures with all methods, also with those that must refuse them.
  for (const e of [...EXAMPLES, ...TEMPLATES]) for (const m of methodsFor(e.structure.kind)) add(e.structure, { method: m.id, slot: 0, settings: e.settings?.[m.id] ?? {} });
  for (const open of Object.values(EXPERIMENTS)) for (const e of open().examples) for (const r of e.doc.runs) add(e.doc.structure, r);
  writeFileSync(file, [...lines].join('\n') + '\n'); console.log(lines.size, 'requests');
}
if (job === 'compare') {
  const read = (f: string) => new Map(readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l) as { line: number; ms: number; field: string; json: string }).map(a => [a.line, a])), a = read(old), b = read(now), asked = readFileSync(file, 'utf8').trim().split('\n'); let wrong = 0; const numbers = (v: unknown): number[] => typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : [], apart = (p: string, q: string) => { const [m, n] = [p, q].map(s => numbers(JSON.parse(s))); return m.length === n.length ? Math.max(...m.map((v, i) => Math.abs(v - n[i]))) : Infinity; }, time: Record<string, [number, number]> = {};
  asked.forEach((q, i) => { const { scene, method } = JSON.parse(q).input, x = a.get(i), y = b.get(i), t = time[`${method} ${scene.kind}`] ??= [0, 0]; if (x && y) { t[0] += x.ms; t[1] += y.ms; } if (x && y && x.json === y.json && x.field === y.field) return; wrong++; console.log(`line ${i + 1}: ${method}, ${scene.kind}: ${!x || !y ? 'missing' : x.json === y.json ? 'the picture differs' : `the numbers differ by at most ${apart(x.json, y.json).toExponential(1)}`}`); });
  for (const [k, [x, y]] of Object.entries(time)) if (x > 2000) console.log(k.padEnd(24), `${(x / 1000).toFixed(1)} s → ${(y / 1000).toFixed(1)} s`);
  console.log(`${asked.length - wrong} of ${asked.length} answers are equal to the last bit.`); if (wrong) process.exit(1);
}
