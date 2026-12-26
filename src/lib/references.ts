/** Shared source records for claim-level citations. Pattern: processes/references.md in Brain. */
export type SourceKind = 'article' | 'book' | 'chapter' | 'thesis' | 'conference' | 'preprint' | 'report' | 'documentation' | 'dataset' | 'web';
/** What a reader can reach at `url` or `openUrl`. */
export type SourceAccess = 'open' | 'paywalled' | 'abstract' | 'preview' | 'library record';

export type Source = {
  /** Stable, lowercase, hyphenated ID; also the anchor `ref-<id>`. */
  id: string;
  /** Names as printed in the source, in order. */
  authors: string[];
  /** Inline label override, e.g. "Goodfellow et al." or an organization. */
  citeAs?: string;
  /** Original title. */
  title: string;
  kind: SourceKind;
  /** Publication year. Required unless `undated` says that the source itself carries no date. */
  year?: number;
  undated?: true;
  /** Journal, volume and pages; publisher for books; institution for theses. */
  venue: string;
  /** Books: edition as verified, e.g. "2nd ed.". */
  edition?: string;
  /** Bare DOI without resolver, e.g. 10.1038/323533a0. */
  doi?: string;
  /** Canonical record: DOI resolver, publisher, author or library page. Required unless `noLink` says why there is none. */
  url?: string;
  noLink?: string;
  /** Other addresses of the same work, used to recognise a citation. A prefix is enough. */
  aliases?: string[];
  /** Exact titles that identify the work in page text that has no link to it. */
  match?: string[];
  access: SourceAccess;
  /** Lawful open copy (author manuscript, arXiv, institutional repository). */
  openUrl?: string;
  /** What `openUrl` holds when it is not the same document. */
  openLabel?: string;
  /** What was actually inspected. Metadata alone never supports a detailed summary. */
  reading: string;
  /** ISO date of the last check against the source. */
  checked: string;
};

/** Page-level further-reading entry: a source plus why this reader might want it. */
export type FurtherReading = { id: string; note: string };

const familyName = (name: string) => name.trim().split(/\s+/).pop() ?? name;

export function citeLabel(source: Source): string {
  if (source.citeAs) return source.citeAs;
  const names = source.authors.map(familyName);
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]} et al.`;
}

/** Alphabetical by inline label, then year, as in an author–year bibliography. */
export const compareSources = (a: Source, b: Source) => citeLabel(a).localeCompare(citeLabel(b)) || (a.year ?? 0) - (b.year ?? 0);

export const yearLabel = (source: Source) => source.year ? String(source.year) : 'n.d.';

/** Ends a bibliographic element with a full stop unless it already ends in punctuation. */
export const sentence = (text: string) => /[.?!]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

export const venueLabel = (source: Source) => sentence(source.edition ? `${source.venue}, ${source.edition.replace(/\.$/, '')}` : source.venue);

export const anchorFor = (id: string) => `ref-${id}`;

export function formatAuthors(authors: string[]): string {
  if (authors.length <= 1) return authors[0] ?? '';
  return `${authors.slice(0, -1).join(', ')} & ${authors[authors.length - 1]}`;
}

export const accessLabel: Record<SourceAccess, string> = {
  open: 'Open access',
  paywalled: 'Publisher record; full text may require access',
  abstract: 'Abstract available',
  preview: 'Preview available',
  'library record': 'Library record',
};

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DOI = /^10\.\d{4,9}\/\S+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns human-readable problems; an empty array means the registry is well formed. */
export function validateSources(sources: Source[], currentYear = new Date().getFullYear()): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const works = new Map<string, string>();
  for (const s of sources) {
    const at = `source "${s.id}"`;
    if (!ID.test(s.id)) problems.push(`${at}: ID must be lowercase and hyphenated`);
    if (seen.has(s.id)) problems.push(`${at}: duplicate ID`);
    seen.add(s.id);
    const work = (s.doi ?? s.url ?? s.title).toLowerCase();
    if (works.has(work)) problems.push(`${at}: same work as "${works.get(work)}"; reuse that record`);
    else works.set(work, s.id);
    if (!s.authors.length || s.authors.some(a => !a.trim() || /\b(and colleagues|et al\.?)$/i.test(a))) problems.push(`${at}: authors must be complete names, not placeholders`);
    if (!s.title.trim()) problems.push(`${at}: missing title`);
    if (!s.venue.trim()) problems.push(`${at}: missing venue`);
    if (s.year === undefined ? !s.undated : !Number.isInteger(s.year) || s.year < 1600 || s.year > currentYear + 1) problems.push(`${at}: missing or implausible year ${s.year}`);
    if (s.doi && !DOI.test(s.doi)) problems.push(`${at}: malformed DOI "${s.doi}"`);
    if (!s.url && !s.noLink) problems.push(`${at}: missing link`);
    if (s.doi && !s.url?.includes(s.doi)) problems.push(`${at}: url should resolve the DOI`);
    for (const url of [s.url, s.openUrl, ...(s.aliases ?? [])].filter(Boolean) as string[]) if (!/^https:\/\//.test(url)) problems.push(`${at}: link must be an https URL: ${url}`);
    if (s.kind === 'book' && !s.edition) problems.push(`${at}: books need a verified edition`);
    if (!s.reading.trim()) problems.push(`${at}: state what was inspected`);
    if (!DATE.test(s.checked)) problems.push(`${at}: checked must be an ISO date`);
  }
  return problems;
}
