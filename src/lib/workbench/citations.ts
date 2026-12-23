import { getSource } from '../../data/sources';
import { anchorFor, citeLabel, yearLabel } from '../references';
import { EXAMPLES, PUBLISHED_GAP } from './published';

/** Short citation and link for every source the editor names. Only pages use this, at build time. */
export const workbenchCitations = () => Object.fromEntries([...new Set([...EXAMPLES.flatMap(e => e.published ? [e.published.source] : []), PUBLISHED_GAP.source])].map(id => { const s = getSource(id); return [id, { label: `${citeLabel(s)}, ${yearLabel(s)}`, href: `/references/#${anchorFor(id)}` }]; }));
