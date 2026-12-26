import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../pages/experiments/', import.meta.url), pages = readdirSync(DIR).filter(f => f.endsWith('.astro') && f !== 'index.astro');
/** The pages that have no film yet. */
const SILENT = ['bragg-mirrors', 'cavities', 'interface', 'kramers-kronig', 'layer-stack', 'material-builder', 'material-library', 'material-models', 'matrix-methods', 'rcwa-2d', 'rcwa-incoherent', 'rcwa', 'thin-film'];

test('every experiment page shows the result before the paper and the explanation', () => {
  expect(pages.length).toBeGreaterThan(30);
  for (const page of pages) {
    const text = readFileSync(new URL(page, DIR), 'utf8').split('---').slice(2).join('---'), at = what => { const i = text.indexOf(what); return i < 0 ? null : i; };
    const order = [at('<PaperCredit '), at('class="optics-intro"'), at('<Lecture '), at('<WorkbenchEmbed '), at('<Paper '), at('<section ')].filter(i => i !== null);
    expect([page, at('<Lecture ') === null, at('class="optics-intro"') !== null || at('<header') !== null]).toEqual([page, SILENT.includes(page.replace('.astro', '')), true]);
    expect([page, order]).toEqual([page, [...order].sort((a, b) => a - b)]);
    expect([page, /<WorkbenchEmbed experiment="[^"]+" focused \/>/.test(text)]).toEqual([page, true]);
    expect([page, at('<Paper ') === null]).toEqual([page, at('<PaperCredit ') === null]);
  }
});
