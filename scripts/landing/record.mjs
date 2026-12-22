// Records the home page's pictures from the site itself: a video of three experiments' calculated 3D fields being turned,
// and the still pictures shown until the hero's 3D view is ready.
// Usage: bun run build && bun run preview   (in another terminal), then
//        PLAYWRIGHT=<folder with playwright-core> node scripts/landing/record.mjs [address] [clips|stills]
// Needs Chrome and ffmpeg. playwright-core is not a dependency of this project; point PLAYWRIGHT at any installed copy.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url)), out = `${root}public/landing`;
const { chromium } = createRequire(join(process.env.PLAYWRIGHT ?? root, 'package.json'))('playwright-core');
const address = process.argv[2] ?? 'http://localhost:4321', only = process.argv[3];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const tmp = mkdtempSync(join(tmpdir(), 'optics-'));
mkdirSync(`${out}/clips`, { recursive: true });
const size = file => `${Math.round(statSync(file).size / 1024)} KB`;

async function clip(id) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${address}/experiments/${id}/`);
  const canvas = page.locator('canvas[aria-label^="Derived electromagnetic field volume"]');
  await canvas.waitFor({ timeout: 40000 });
  await canvas.evaluate(c => scrollTo({ top: c.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' }));
  await page.waitForTimeout(5000);
  const box = await canvas.boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2, reach = 95, seconds = 6;
  await page.mouse.move(cx, cy); await page.mouse.down();
  await canvas.evaluate(c => {
    const chunks = [], rec = window.__rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 20e6 });
    rec.ondataavailable = e => chunks.push(e.data);
    window.__video = new Promise(done => { rec.onstop = async () => { const b = new Uint8Array(await new Blob(chunks).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); done(btoa(s)); }; });
    rec.start();
  });
  // there and back, so that the video ends where it starts
  for (const from = Date.now(); Date.now() - from < seconds * 1000;) {
    const p = (Date.now() - from) / (seconds * 1000) * 2 * Math.PI;
    await page.mouse.move(cx + reach * Math.sin(p), cy - 40 * (1 - Math.cos(p)) / 2);
    await page.waitForTimeout(12);
  }
  const video = await page.evaluate(() => { window.__rec.stop(); return window.__video; });
  await page.close();
  const raw = join(tmp, `${id}.webm`), file = `${out}/clips/${id}.mp4`;
  writeFileSync(raw, Buffer.from(video, 'base64'));
  const ffmpeg = args => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  ffmpeg(['-i', raw, '-an', '-vf', "crop=iw*0.62:iw*0.62*9/16,scale=640:360:flags=lanczos,fps=30", '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file]);
  ffmpeg(['-i', file, '-frames:v', '1', '-q:v', '4', file.replace('.mp4', '.jpg')]);
  console.log(id, size(file));
}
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
const jobs = [];
if (only !== 'stills') jobs.push(...['rcwa', 'rcwa-2d', 'rcwa-incoherent'].map(clip));
if (only !== 'clips') jobs.push(still('hero', 1440, 900, 1), still('hero-phone', 390, 844, 1.5), still('bubble', 1440, 900, 1, 'bubble'));
await Promise.all(jobs);
await browser.close();
rmSync(tmp, { recursive: true });
