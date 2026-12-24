/** What both film folders share: Chrome, the site's folder and the sound of a film. */
import { execFileSync } from 'node:child_process'; import { existsSync } from 'node:fs'; import { resolve } from 'node:path';
export { chromium } from 'playwright-core';
export const SITE = resolve(import.meta.dirname, '..');
/** The sound is not in git. It is cut together from the recordings for every film, so that it always fits the pauses in the script. */
export const sound = (folder, id) => { if (!existsSync(`${folder}/voice/${id}/times.json`)) return null; execFileSync('bun', [`${folder}/voice.ts`, id], { stdio: 'inherit' }); return `${folder}/voice/${id}/film.wav`; };
