/** Runs one part of the slow tests, or some of its tests:
 *
 *   bun run regression                     lists the parts
 *   bun run regression gold                runs one part
 *   bun run regression gold "the angle"    runs the tests of the part whose name holds these words
 *
 * It takes one part at a time, on purpose: run only the parts that your change can break. */
import { PARTS } from '../src/testing/regression';
const [name, words, ...more] = process.argv.slice(2), part = PARTS[name];
if (!part || more.length) {
  console.log(`${name ? `There is no part "${process.argv.slice(2).join(' ')}". ` : ''}Choose a part that your change can break:\n`);
  for (const [k, p] of Object.entries(PARTS)) console.log(`  ${k.padEnd(9)} ${String(p.tests.length).padStart(2)} tests   ${p.after}`);
  process.exit(name ? 1 : 0);
}
const chosen = part.tests.filter(t => !words || t.includes(words)); if (!chosen.length) { console.log(`No test of "${name}" holds "${words}":\n  ${part.tests.join('\n  ')}`); process.exit(1); }
const pattern = `(${chosen.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`, report = `${process.env.TMPDIR ?? '/tmp'}/optics-regression-${process.pid}.xml`;
const run = Bun.spawnSync(['bun', 'test', ...part.files.map(f => './' + f), '-t', pattern, '--reporter=junit', `--reporter-outfile=${report}`], { env: { ...process.env, REGRESSION: name }, stdout: 'inherit', stderr: 'inherit' });
const found = await Bun.file(report).text().catch(() => ''); await Bun.file(report).delete().catch(() => {});
const plain = (s: string) => s.replaceAll('&apos;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&'), names = new Set([...found.matchAll(/<testcase [^>]*?name="([^"]*)"(?:[^>]*\/>|[^>]*>(?!\s*<skipped))/g)].map(m => plain(m[1]))), lost = chosen.filter(t => !names.has(t));
if (lost.length) { console.log(`\nThese tests did not run. Were they renamed? Correct src/testing/regression.ts:\n  ${lost.join('\n  ')}`); process.exit(1); }
process.exit(run.exitCode ?? 1);
