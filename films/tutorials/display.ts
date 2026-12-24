/** Every beat as spoken words, each with the word of the script that it belongs to. */
import { LECTURES } from './scripts.ts'; import { writeFileSync } from 'node:fs';
const rules: [RegExp, string][] = [[/^99\.99/, 'ninety-nine point nine nine'], [/^980\.6/, 'nine hundred eighty point six'], [/^FDFD/, 'eff dee eff dee'], [/^(TM|TE)\b/, 'tee em'], [/^CSV/, 'cee ess vee'], [/^3D/, 'three dee'], [/^1972/, 'nineteen seventy-two'], [/^(550|420|600|450|380|637|670|620|150|350)\b/, 'four hundred and twenty'], [/^(100)\b/, 'one hundred'], [/^(24|60|95)\b/, 'twenty-four']];
const out: any = {}; for (const l of LECTURES) out[l.id] = l.chapters.flatMap(c => c.beats).map(([say]) => ({ say, words: say.split(/\s+/).map(w => { const r = rules.find(([a]) => a.test(w)); return { text: w, weight: r ? r[1].length * 0.95 : w.replace(/[^\w’]/g, '').length + 1, stop: /[.?!]$/.test(w) ? 2 : /[,:]$/.test(w) ? 1 : 0 }; }) }));
writeFileSync('display.json', JSON.stringify(out));
