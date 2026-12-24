// The picture with a play button in the README, after `bun export.ts demo`
import sharp from 'sharp'; import { SITE } from '../tools.mjs';
const W = 1280, H = 720, play = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><circle cx="${W / 2}" cy="${H / 2}" r="62" fill="#0b1413" fill-opacity=".82" stroke="#fff" stroke-width="4"/><path d="M${W / 2 - 20} ${H / 2 - 32} L${W / 2 + 36} ${H / 2} L${W / 2 - 20} ${H / 2 + 32} Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></svg>`;
await sharp(`${import.meta.dirname}/tmp/x-demo.png`).resize(W, H).composite([{ input: Buffer.from(play) }]).png({ palette: true, quality: 90, effort: 9 }).toFile(`${SITE}/docs/demo.png`);
