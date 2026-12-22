import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { citeLabel, compareSources, validateSources } from './references.ts';
import { sources } from '../data/sources/index.ts';

const base = { id: 'a-2000', authors: ['Ada Lovelace'], title: 'T', kind: 'article', year: 2000, venue: 'V', url: 'https://example.org', access: 'open', reading: 'Abstract', checked: '2026-09-13' };

describe('references', () => {
  test('labels follow author count', () => {
    assert.equal(citeLabel(base), 'Lovelace');
    assert.equal(citeLabel({ ...base, authors: ['A B', 'C D'] }), 'B & D');
    assert.equal(citeLabel({ ...base, authors: ['A B', 'C D', 'E F'] }), 'B et al.');
    assert.equal(citeLabel({ ...base, citeAs: 'Org' }), 'Org');
  });
  test('sorting is alphabetical then chronological', () => {
    const later = { ...base, id: 'b', year: 2010 };
    assert.deepEqual([later, base].sort(compareSources).map(s => s.year), [2000, 2010]);
  });
  test('catches malformed records', () => {
    const bad = [base, { ...base }, { ...base, id: 'Bad ID', authors: ['H. Jin and colleagues'], doi: '10.1/x', year: 3000, kind: 'book', checked: 'yesterday' }];
    const problems = validateSources(bad, 2026).join('\n');
    for (const expected of ['duplicate ID', 'lowercase', 'placeholders', 'malformed DOI', 'implausible year', 'edition', 'ISO date']) assert.ok(problems.includes(expected), expected);
  });
  test('site registry is valid', () => assert.deepEqual(validateSources(sources), []));
});

test('bibliographic punctuation is not doubled', async () => {
  const { sentence, venueLabel } = await import('./references.ts');
  assert.equal(sentence('Who invented it?'), 'Who invented it?');
  assert.equal(sentence('Deep Learning'), 'Deep Learning.');
  assert.equal(venueLabel({ venue: 'MIT Press', edition: '1st ed.' }), 'MIT Press, 1st ed.');
});

test('optics reading notes credit authors without placeholders', async () => {
  const { papers } = await import('../data/optics-atlas.ts');
  for (const paper of papers) {
    for (const name of [paper.authors, ...(paper.authorList ?? [])]) assert.doesNotMatch(name, /and colleagues|et al\.?$/i, paper.id);
  }
});
