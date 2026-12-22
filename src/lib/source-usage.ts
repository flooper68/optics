/** Finds which pages use which sources by reading the page files and everything they import.
 * The reference page and the reference check share it, so the list on the site is never typed by hand. */
import { anchorFor, type Source } from './references';

/** Repository path ("src/…") to file text. */
export type SourceFiles = Record<string, string>;
export type SourceUse = { source: string; page: string };
export type ScanResult = { uses: SourceUse[]; unknown: { page: string; reference: string }[] };

/** Data files that list every source or reading note; importing them is not a use. */
const catalogues = [/^src\/data\/sources\//, /^src\/data\/optics-atlas\.ts$/, /^src\/data\/optics-methods\.ts$/];

const normal = (url: string) => url.replace(/&amp;/g, '&').replace(/^http:/, 'https:').replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();

export function sourceForUrl(url: string, sources: Source[]): Source | undefined {
  const wanted = normal(url);
  const known = sources.flatMap(source => [source.url, source.openUrl, ...(source.aliases ?? [])].filter((link): link is string => Boolean(link)).map(link => ({ source, link: normal(link) })));
  return (known.find(k => k.link === wanted) ?? known.find(k => wanted.startsWith(`${k.link}/`) || wanted.startsWith(`${k.link}v`)))?.source;
}

export function importsOf(path: string, files: SourceFiles): string[] {
  const text = files[path] ?? '';
  const found = [...text.matchAll(/(?:from|import)\s*['"](\.[^'"]+)['"]|new URL\(\s*['"](\.[^'"]+)['"]/g)].map(m => (m[1] ?? m[2]).replace(/\?.*$/, ''));
  const folder = path.split('/').slice(0, -1);
  return found.flatMap(spec => {
    const parts = [...folder];
    for (const part of spec.split('/')) if (part === '..') parts.pop(); else if (part !== '.') parts.push(part);
    const base = parts.join('/');
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].filter(candidate => candidate in files).slice(0, 1);
  });
}

/** A page with everything it imports, directly or not. */
export function closureOf(page: string, files: SourceFiles): string[] {
  const seen = new Set<string>(), queue = [page];
  while (queue.length) {
    const path = queue.pop()!;
    if (seen.has(path)) continue;
    seen.add(path);
    if (!catalogues.some(rule => rule.test(path))) queue.push(...importsOf(path, files));
  }
  return [...seen].filter(path => !catalogues.some(rule => rule.test(path)));
}

const urls = (text: string) => [...text.matchAll(/https?:\/\/(?:[^\s"'`<>()]|\([^\s"'`<>()]*\))+/g)].map(m => m[0].replace(/[.,;]+$/, ''));

export function scanPage(page: string, files: SourceFiles, sources: Source[]): ScanResult {
  const byId = new Map(sources.map(source => [source.id, source]));
  const found = new Set<string>();
  const unknown: ScanResult['unknown'] = [];
  for (const path of closureOf(page, files)) {
    const text = files[path];
    const lists = [...text.matchAll(/<References\b([\s\S]*?)\/>/g)].map(m => m[1]);
    const ids = [
      ...[...text.matchAll(/<(?:Cite|EntryLink)\b[^>]*?\bid=\{?["']([^"']+)["']/g)].map(m => m[1]),
      ...[...text.matchAll(/\/references\/#ref-([a-z0-9-]+)/g)].map(m => m[1]),
      ...lists.flatMap(attrs => [
        ...[...(attrs.match(/cited=\{\[([\s\S]*?)\]\}/)?.[1] ?? '').matchAll(/['"]([a-z0-9-]+)['"]/g)].map(m => m[1]),
        ...[...attrs.matchAll(/\bid:\s*['"]([a-z0-9-]+)['"]/g)].map(m => m[1]),
      ]),
    ];
    for (const id of ids) if (byId.has(id)) found.add(id); else unknown.push({ page: path, reference: anchorFor(id) });
    for (const url of urls(text)) { const source = sourceForUrl(url, sources); if (source) found.add(source.id); }
    for (const source of sources) if (source.match?.some(title => text.includes(title))) found.add(source.id);
  }
  return { uses: [...found].map(source => ({ source, page })), unknown };
}

/** External links that are neither a source nor on the allow-list. */
export function unknownLinks(path: string, text: string, sources: Source[], allowed: RegExp[]): string[] {
  return urls(text).filter(url => !sourceForUrl(url, sources) && !allowed.some(rule => rule.test(url)));
}
