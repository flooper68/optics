/** Fails when a source record is incomplete, a page cites an unknown source, or a page links to an outside
 * work that is not in the registry. Pattern: processes/references.md in Brain. */
import { Glob } from 'bun';
import { sources } from '../src/data/sources';
import { topics } from '../src/data/sources/topics';
import { papers, sameWork, sourceIdOfPaper } from '../src/data/optics-atlas';
import { methods } from '../src/data/optics-methods';
import { experiments } from '../src/data/experiments';
import { METHOD_PAGES } from '../src/data/method-pages';
import { validateSources } from '../src/lib/references';
import { scanPage, unknownLinks, type SourceFiles } from '../src/lib/source-usage';

/** Outside links that are not literature: this project, the author's site and software documentation. */
const allowed = [
  /^https:\/\/github\.com\/flooper68\/(optics|SciApp)\b/,
  /^https:\/\/flooper\.me\//, /^https:\/\/(robots|optics|agent-kit|count-in)\.flooper\.me\//,
  /^https:\/\/dspace\.vsb\.cz\//, /^https:\/\/opg\.optica\.org\//,
  /^https:\/\/bun\.sh\//, /^https:\/\/www\.rust-lang\.org\//, /^http:\/\/localhost\b/,
  /^http:\/\/www\.w3\.org\//,
];

const files: SourceFiles = {};
for (const path of new Glob('src/**/*.{astro,ts,tsx,json,md}').scanSync('.')) files[path] = await Bun.file(path).text();

const problems = validateSources(sources);
const known = new Set(sources.map(source => source.id));

const listed = topics.flatMap(topic => topic.sources);
for (const id of listed) if (!known.has(id)) problems.push(`topics.ts: unknown source "${id}"`);
for (const id of known) { const times = listed.filter(other => other === id).length; if (times !== 1) problems.push(`topics.ts: "${id}" is listed ${times} times; list it once`); }

for (const [note, id] of Object.entries(sameWork)) if (!known.has(id) || !papers.some(paper => paper.id === note)) problems.push(`optics-atlas.ts: "${note}" does not map to a source`);
for (const method of methods) for (const id of [...method.papers.map(paper => sourceIdOfPaper(paper.id)), ...(method.foundations ?? [])]) if (!known.has(id)) problems.push(`optics-methods.ts: ${method.id} cites unknown source "${id}"`);

const pages = [...experiments.map(experiment => `src/pages/experiments/${experiment.id}.astro`), 'src/pages/methods/background.astro', ...METHOD_PAGES.map(page => `src/pages/methods/${page.slug}.astro`), 'src/pages/methods/precision.astro', 'src/pages/workbench.astro', 'src/pages/workbench/about.astro'];
const used = new Set<string>();
for (const page of pages) {
  if (!(page in files)) { problems.push(`${page} does not exist`); continue; }
  const { uses, unknown } = scanPage(page, files, sources);
  for (const { page: at, reference } of unknown) problems.push(`${at}: unknown source "${reference}"`);
  if (!uses.length) problems.push(`${page}: cites no source`);
  for (const use of uses) used.add(use.source);
}
for (const path of Object.keys(files)) if (/^src\/(pages|components)\/|^src\/content\//.test(path)) for (const url of unknownLinks(path, files[path], sources, allowed)) problems.push(`${path}: ${url} is not a known source; add a record in src/data/sources or allow the site in this script`);

// Pages with the shared <References> list: the list and the citations must agree.
let lists = 0;
for (const [file, text] of Object.entries(files)) {
  if (!/^src\/pages\/.*\.astro$/.test(file) || !/<References\b/.test(text)) continue;
  lists++;
  const cites = [...text.matchAll(/<Cite\b[^>]*?\bid=\{?["']([^"']+)["']/g)].map(m => m[1]);
  const attrs = [...text.matchAll(/<References\b([\s\S]*?)\/>/g)].map(m => m[1]);
  if (attrs.length > 1) problems.push(`${file}: use one <References> per page`);
  const further = attrs[0].match(/further=\{\[([\s\S]*?)\]\}/)?.[1] ?? '';
  const cited = [...(attrs[0].match(/cited=\{\[([\s\S]*?)\]\}/)?.[1] ?? '').matchAll(/['"]([a-z0-9-]+)['"]/g)].map(m => m[1]);
  const extra = [...further.matchAll(/id:\s*['"]([^'"]+)['"]/g)].map(m => m[1]);
  for (const id of new Set(cites)) if (!cited.includes(id)) problems.push(`${file}: <Cite id="${id}"> is missing from <References cited>`);
  for (const id of cited) if (!cites.includes(id)) problems.push(`${file}: "${id}" is listed but no claim cites it; cite it or move it to further reading`);
  for (const id of extra) if (cited.includes(id)) problems.push(`${file}: "${id}" is both a reference and further reading`);
  if ([...further.matchAll(/note:\s*(['"`])(.{12,}?)\1/g)].length !== extra.length) problems.push(`${file}: every further-reading entry needs a short note`);
}

if (problems.length) { console.error(`Reference check failed:\n${problems.map(problem => `  - ${problem}`).join('\n')}`); process.exit(1); }
console.log(`References: ${sources.length} records are complete; ${pages.length} pages cite ${used.size} of them directly; ${lists} shared reference lists agree with their citations.`);
