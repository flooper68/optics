// Takes the pictures that the home page shows until its 3D views are ready, from the site itself.
// Usage: bun run build && bun run preview   (in another terminal), then
//        PLAYWRIGHT=<folder with playwright-core> node scripts/landing/record.mjs [address]
// Needs Chrome. playwright-core is not a dependency of this project; point PLAYWRIGHT at any installed copy.
import { statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url)), out = `${root}public/landing`;
const { chromium } = createRequire(join(process.env.PLAYWRIGHT ?? root, 'package.json'))('playwright-core');
const address = process.argv[2] ?? 'http://localhost:4321';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const size = file => `${Math.round(statSync(file).size / 1024)} KB`;

async function still(name, width, height, scale, part = 'hero') {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) { return get.call(this, type, { ...options, preserveDrawingBuffer: true }); };
  });
  await page.goto(address);
  if (part !== 'hero') await page.locator(`[data-${part}]`).scrollIntoViewIfNeeded();
  await page.waitForSelector(`[data-${part}="live"]`, { timeout: 20000 });
  await page.waitForTimeout(800);
  const picture = await page.evaluate(part => document.querySelector(`[data-${part}] canvas`).toDataURL('image/webp', .7).split(',')[1], part);
  writeFileSync(`${out}/${name}.webp`, Buffer.from(picture, 'base64'));
  console.log(name, size(`${out}/${name}.webp`));
  await page.close();
}
await Promise.all([still('hero', 1440, 900, 1), still('hero-phone', 390, 844, 1.5), still('bubble', 1440, 900, 1, 'bubble')]);
await browser.close();
