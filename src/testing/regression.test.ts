import { expect, test } from 'bun:test';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { PARTS } from './regression';

test('every slow test exists once, in a file of its part, and hides no other test', () => {
  // Lists all tests without running one of them.
  const report = `${tmpdir()}/optics-test-names-${process.pid}.xml`; Bun.spawnSync(['bun', 'test', 'src', '-t', 'no test has this name', '--reporter=junit', `--reporter-outfile=${report}`]);
  const plain = (s: string) => s.replaceAll('&apos;', "'").replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'), cases = [...readFileSync(report, 'utf8').matchAll(/<testcase name="([^"]*)"[^>]* file="([^"]*)"/g)].map(([, name, file]) => ({ name: plain(name), file })); rmSync(report);
  expect(cases.length).toBeGreaterThan(500);
  const sorted = new Set(cases.map(c => c.file).filter(f => /import \{ test \} from '.*testing\/regression'/.test(readFileSync(f, 'utf8')))), wrong: string[] = [];
  for (const [part, p] of Object.entries(PARTS)) for (const t of p.tests) { const at = cases.filter(c => c.name === t && sorted.has(c.file)).map(c => c.file); if (at.length !== 1 || !p.files.includes(at[0])) wrong.push(`${part}: "${t}" is in ${at.join(' and ') || 'no file'}`); }
  expect(wrong).toEqual([]);
}, 30000);
