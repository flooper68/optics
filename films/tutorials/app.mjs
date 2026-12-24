import { chromium } from '../tools.mjs';
/** Where the site runs: `bun run build && bun run preview`, or another address in APP. */
export const APP = process.env.APP ?? 'http://localhost:4321';
/** The workbench in a window of its own, dark, with nothing stored. */
export const openApp = async (scale = 1, url = `${APP}/workbench/`) => {
  const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: scale, colorScheme: 'dark' }); p.setDefaultTimeout(process.env.PART ? 9000 : 20000);
  p.on('pageerror', e => console.log('PAGE ERROR', e.message)); await p.addInitScript(() => { localStorage.setItem('theme', 'dark'); const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => r(t => f(window.WAVE ?? t)); }); await p.goto(url); await p.waitForSelector('.wb-status'); await settled(p); await p.waitForTimeout(1800); return { b, p };
};
/** Every method has its answer, and fields and sweep are drawn. */
export const settled = async (p, wait = 120000) => { const t = Date.now(); let ok = 0; while (Date.now() - t < wait) { const done = await p.evaluate(() => { const s = document.querySelector('.wb-status')?.textContent ?? ''; return !/Calculating/.test(s) && ![...document.querySelectorAll('.wb-over')].some(e => /Calculating/.test(e.textContent ?? '')) && !document.querySelector('.wb-progress') && !document.querySelector('.wb-results [data-stale]:not(:has(button)), .wb-stage [data-dim]'); }); ok = done ? ok + 1 : 0; if (ok >= 3) return (Date.now() - t) / 1000; await p.waitForTimeout(150); } console.log('NOT SETTLED'); return -1; };
