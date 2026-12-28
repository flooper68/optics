import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { experiments, featured, newest } from './experiments';

test('the catalogue lists every experiment page once, with the day it was added', () => {
  const pages = readdirSync(new URL('../pages/experiments/', import.meta.url)).filter(file => file.endsWith('.astro') && file !== 'index.astro').map(file => file.replace('.astro', ''));
  expect(experiments.map(experiment => experiment.id).sort()).toEqual(pages.sort());
  for (const { id, added } of experiments) expect([id, new Date(added).toISOString().slice(0, 10)]).toEqual([id, added]);
});

test('the landing page features three experiments of the catalogue', () => {
  expect(new Set(featured).size).toBe(3);
  for (const experiment of featured) expect(experiments).toContain(experiment);
});

test('the newest experiments come first, and the later one in the catalogue wins on the same day', () => {
  const all = newest(experiments.length), place = (id: string) => all.findIndex(experiment => experiment.id === id);
  expect(newest(4)).toEqual(all.slice(0, 4));
  for (let i = 1; i < all.length; i++) expect(all[i].added <= all[i - 1].added).toBe(true);
  expect(place('coil-crack')).toBeLessThan(place('heat-wave')); expect(place('heat-wave')).toBeLessThan(place('spinning-magnet')); expect(place('spinning-magnet')).toBeLessThan(place('capacitor'));
});
