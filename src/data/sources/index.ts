import type { Source } from '../../lib/references';
import { anchorFor } from '../../lib/references';
import { papers, reviewedOn, sameWork, sourceIdOfPaper, type Paper } from '../optics-atlas';
import { experimentSources } from './experiments';
import { measurementSources } from './measurements';
import { opticsSources } from './optics';

const doiOf = (url = '') => url.match(/^https:\/\/doi\.org\/(.+)$/)?.[1];
const kinds: Record<Paper['status'], Source['kind']> = { Published: 'article', 'In press': 'article', Preprint: 'preprint', Conference: 'conference', Thesis: 'thesis' };
function fromPaper(paper: Paper): Source {
  const links = [paper.url, paper.access].filter((link): link is string => Boolean(link));
  const doi = links.map(doiOf).find(Boolean);
  const url = doi ? `https://doi.org/${doi}` : paper.url;
  const openUrl = links.find(link => link !== url);
  return {
    id: paper.id, authors: paper.authorList ?? paper.authors.split(/, | & /), title: paper.title, kind: kinds[paper.status],
    year: paper.year, venue: paper.venue.replace(' · ', ' '), doi, url, openUrl,
    access: openUrl || paper.status === 'Preprint' ? 'open' : 'paywalled',
    reading: paper.reading, checked: paper.metadataChecked ?? reviewedOn,
  };
}

/** One registry: every paper, book, thesis, dataset and set of notes the site uses or discusses. */
export const sources: Source[] = [...opticsSources, ...experimentSources, ...measurementSources, ...papers.filter(p => !sameWork[p.id]).map(fromPaper)];
const byId = new Map(sources.map(source => [source.id, source]));

export function getSource(id: string): Source {
  const source = byId.get(id);
  if (!source) throw new Error(`Unknown source "${id}". Add it to src/data/sources/.`);
  return source;
}

const notes = new Map(papers.map(paper => [sourceIdOfPaper(paper.id), paper]));
/** The reading note about a source, when there is one. */
export const noteFor = (sourceId: string) => notes.get(sourceId);
export const referenceHref = (id: string) => `/references/#${anchorFor(getSource(id).id)}`;
