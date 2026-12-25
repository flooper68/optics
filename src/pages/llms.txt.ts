import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../config/site';
import { docs, docHref } from '../config/docs';
import { TOPICS, topicHref } from '../data/measurements';
import { METHOD_PAGES } from '../data/method-pages';
import { PROJECTS_HREF } from '../config/family';
export const GET: APIRoute = async ({ site }) => {
  const about = new Map((await getCollection('docs')).map(e => [e.id, e.data.description]));
  const groups = docs.map(g => `## ${g.title}\n\n${g.pages.map(p => `- [${p.label}](${new URL(docHref(p.id), site)}): ${about.get(p.id)}`).join('\n')}`);
  return new Response(`# ${SITE.name}\n\n> ${SITE.description}\n\nSource: ${SITE.repo}\nMore projects: ${PROJECTS_HREF}\n\n${groups.join('\n\n')}\n\n## Methods\n\n${[{ title: 'All methods', slug: '', good: 'One table of all methods, which to choose, and why they fail.' }, ...METHOD_PAGES, { title: 'How precise is a result?', slug: 'precision', good: 'How to estimate the error of a calculation, and four traps.' }].map(m => `- [${m.title}](${new URL(m.slug ? `/methods/${m.slug}/` : '/methods/', site)}): ${m.good}`).join('\n')}\n\n## Measurements\n\n${TOPICS.map(t => `- [${t.title}](${new URL(topicHref(t.slug), site)}): ${t.text}`).join('\n')}\n`);
};
