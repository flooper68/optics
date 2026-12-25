/** For every method: runs the case that suits it, the case that does not, and a method that does solve the second one (src/lib/workbench/method-pairs.ts).
 * Writes errors, times and warnings to src/data/method-pairs.json and pictures of the field to public/methods. Run: `bun scripts/measure-pairs.ts [method…]`. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import sharp from 'sharp';
import * as core from '../src/wasm/optics_core.js';
import { difference, solveCase, type Case } from '../src/lib/workbench/measured-methods';
import { PAIRS, type Pair, type PairRun, type Side } from '../src/lib/workbench/method-pairs';
import { fieldInput, RAMPS } from '../src/lib/workbench/view';
import type { FieldInfo, Settings, Structure } from '../src/lib/workbench/model';

core.initSync({ module: readFileSync(new URL('../src/wasm/optics_core_bg.wasm', import.meta.url)) });
const root = new URL('..', import.meta.url), file = new URL('src/data/method-pairs.json', root), pictures = new URL('public/methods/', root); mkdirSync(pictures, { recursive: true });
/** Time that this program used the processor, so waiting for other programs does not count. */
const clock = () => { const t = process.cpuUsage(); return (t.user + t.system) / 1000; };
const asCase = (s: Side) => ({ id: s.title, structure: s.structure }) as unknown as Case;
function run(side: Side, method: string, settings: Partial<Settings>, best: ReturnType<typeof solveCase>['out']): PairRun {
  try {
    const a = solveCase(core.solve, asCase(side), method, settings, clock); let ms = a.ms; for (let k = 0, sum = 0; ms < 1500 && (k < 4 || sum < 60 && k < 200); k++, sum += ms) ms = Math.min(ms, solveCase(core.solve, asCase(side), method, settings, clock).ms);
    return { error: Number(difference(a.out, best).toPrecision(2)), ms: Number(ms.toPrecision(2)), warning: a.out.notes.find(n => /not conserved|not balanced|almost touch/i.test(n)) ?? null, lowered: a.out.notes.find(n => /enlarged|coarsened|raised/i.test(n)) ?? null };
  } catch (e) { return { refused: (e as Error).message.replace(/^.*?: /, '') }; }
}
function field(structure: Structure, method: string, settings: Partial<Settings>): { info: FieldInfo; data: Float32Array } | null {
  const input = fieldInput(structure, { method, settings } as Parameters<typeof fieldInput>[1], { y: 0, component: 0 }), wide = structure.period > 6 * structure.wavelength;
  // Mesh methods know the field only in their own box, so a wide structure gets less room above and below than in the app.
  if (wide) { const room = 1.5 * structure.wavelength; Object.assign(input.field!, { nx: 660, nz: 110, above: room, below: room }); }
  const s = core.solve(JSON.stringify(input)), v = JSON.parse(s.json), data = Float32Array.from(s.field); s.free(); return v.error || !v.ok.field ? null : { info: v.ok.field, data };
}
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
async function draw(name: string, info: FieldInfo, values: number[], top: number, stops: string[]) {
  const c = stops.map(rgb), out = Buffer.alloc(values.length * 3); values.forEach((v, k) => { if (!Number.isFinite(v)) { out.fill(170, 3 * k, 3 * k + 3); return; } const p = Math.min(0.99999, v / top) * (c.length - 1), i = Math.floor(p); for (let j = 0; j < 3; j++) out[3 * k + j] = Math.round(c[i][j] + (c[i + 1][j] - c[i][j]) * (p - i)); });
  await sharp(out, { raw: { width: info.nx, height: info.nz, channels: 3 } }).resize({ width: info.nx > 400 ? 1100 : 440 }).webp({ quality: 82 }).toFile(new URL(`${name}.webp`, pictures).pathname);
}
const ERROR_RAMP = ['#ffffff', '#f7c3a0', '#e76624', '#5c1f05'], size = (d: Float32Array) => Array.from({ length: d.length / 2 }, (_, i) => Math.hypot(d[2 * i], d[2 * i + 1]));
const stored = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { pairs: {} }, wanted = process.argv.slice(2);
for (const p of PAIRS.filter((p: Pair) => !wanted.length || wanted.includes(p.method))) {
  const [good, bad] = [p.works, p.fails].map(s => solveCase(core.solve, asCase(s), s.reference.method, s.reference.settings).out);
  const works = p.settings.map(q => run(p.works, p.method, q, good)), fails = p.settings.map(q => run(p.fails, p.method, q, bad)), instead = run(p.fails, p.instead.method, p.instead.settings, bad);
  // The right field comes from the method that does solve the case, on the same points as the wrong one.
  const wrong = field(p.fails.structure, p.method, p.settings[p.show ?? 0]), right = field(p.fails.structure, p.instead.method, p.instead.settings); let frame = null, apart = null;
  if (right) {
    const r = size(right.data), known = r.filter(Number.isFinite).sort((a, b) => a - b), top = known[Math.floor(0.995 * known.length)]; if (known.length < r.length) console.log(`  ${r.length - known.length} of ${r.length} points of the right field are undefined`); frame = { x0: right.info.x0, x1: right.info.x1, z0: right.info.z0, z1: right.info.z1, top: Number(top.toPrecision(2)) }; await draw(`${p.method}-right`, right.info, r, top, RAMPS.light.abs);
    if (wrong && wrong.data.length === right.data.length) { await draw(`${p.method}-wrong`, wrong.info, size(wrong.data), top, RAMPS.light.abs); const gap = size(wrong.data.map((v, i) => v - right.data[i])); await draw(`${p.method}-gap`, wrong.info, gap, top, ERROR_RAMP); const sum = (v: number[]) => v.reduce((s, x, i) => Number.isFinite(r[i]) ? s + x * x : s, 0), ratio = Math.sqrt(sum(gap) / sum(r)); apart = Number.isFinite(ratio) ? Number(ratio.toPrecision(2)) : null; }
  }
  const say = (v: PairRun) => 'refused' in v ? `refused: ${v.refused}` : `${v.error} (${v.ms} ms)${v.warning ? ` “${v.warning}”` : ''}${v.lowered ? ` LOWERED “${v.lowered}”` : ''}`; console.log(`${p.method}\n  works   ${works.map(say).join(' → ')}\n  fails   ${fails.map(say).join(' → ')}\n  instead ${p.instead.method} ${say(instead)}; fields differ by ${apart}`);
  const old = stored(); old.pairs[p.method] = { works, fails, instead, frame, apart }; old.computer = `${cpus()[0].model}, one thread, WebAssembly`; writeFileSync(file, `${JSON.stringify(old, null, 1)}\n`);
}
