/** Fails when a built page links to a page, file or anchor that does not exist in dist/, or to this repository
 * at a path that does not exist here. Run after `astro build`. */
import { existsSync, statSync } from 'node:fs';
import { Glob } from 'bun';

const root = 'dist';
const pages = [...new Glob('**/*.html').scanSync(root)];
const html = new Map<string, string>();
for (const page of pages) html.set(page, await Bun.file(`${root}/${page}`).text());
const ids = new Map([...html].map(([page, text]) => [page, new Set([...text.matchAll(/\sid=(?:"([^"]+)"|'([^']+)'|([^\s>"']+))/g)].map(m => m[1] ?? m[2] ?? m[3]))]));
const decode = (text: string) => text.replaceAll('&amp;', '&').replaceAll('&#38;', '&');

const problems = new Set<string>();
let links = 0;
for (const [page, text] of html) {
  const here = `/${page.replace(/index\.html$/, '')}`;
  for (const m of text.matchAll(/\s(?:href|src|poster)=(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/g)) {
    const link = decode(m[1] ?? m[2] ?? m[3] ?? '');
    if (link.startsWith('data:') || link.startsWith('mailto:')) continue;
    links++;
    const repository = link.match(/^https:\/\/github\.com\/flooper68\/optics\/(?:blob|tree)\/main\/([^#?]+)/);
    if (repository && !existsSync(repository[1])) problems.add(`${page}: ${link} is not a file in this repository`);
    if (/flooper-blog|calculationsApp|\/playground\b/.test(link)) problems.add(`${page}: ${link} points at a private or former address`);
    const url = new URL(link, `https://optics.flooper.me${here}`);
    if (url.origin !== 'https://optics.flooper.me') continue;
    const path = decodeURIComponent(url.pathname);
    const file = path.endsWith('/') ? `${path}index.html` : path;
    if (!existsSync(root + file) || statSync(root + file).isDirectory()) { problems.add(`${page}: ${link} does not exist`); continue; }
    const anchor = decodeURIComponent(url.hash.slice(1));
    if (anchor && !url.hash.startsWith('#:~') && file.endsWith('.html') && !ids.get(file.slice(1))?.has(anchor)) problems.add(`${page}: no element with id "${anchor}" on ${path}`);
  }
}
if (problems.size) { console.error(`Link check failed:\n${[...problems].map(problem => `  - ${problem}`).join('\n')}`); process.exit(1); }
console.log(`Links: ${links} links on ${pages.length} pages resolve.`);
