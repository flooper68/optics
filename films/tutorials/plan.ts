/** Turns scripts and recordings into the times of a film. Without a recording the length is guessed from the text. */
import { existsSync, readFileSync } from 'node:fs';
import { LECTURES } from './scripts.ts';
export const GAP = 0.55, CHAPTER = 1.1, CARD = 3.2, CLOSE = 3;
export function plan(id: string) {
  const l = LECTURES.find(v => v.id === id)!, file = `${import.meta.dir}/voice/${id}/times.json`, voice = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; let now = CARD, n = 0;
  const chapters = l.chapters.map(c => { const start = now; now += 0.35; const beats = c.beats.map(([say, , extra]: any) => { const v = voice?.[n]; if (v && v.say !== say) throw new Error(`${id} ${n}: the recording belongs to another sentence: ${v.say}`); n++; const length = v?.length ?? say.length / 15.5, list = say.split(/\s+/), total = say.length; let at = 0; const words = v?.words ?? list.map((text: string) => { const w = { text, start: at / total * length, end: 0 }; at += text.length + 1; w.end = at / total * length; return w; }); const b = { say, start: now, length, words }; now += length + (extra?.hold ?? 0) + GAP; return b; }); now += CHAPTER - GAP; return { title: c.title, start, end: now, beats }; });
  return { id, title: l.title, question: l.question, open: l.open, credit: l.credit, label: l.label, chapters, close: now, seconds: now + CLOSE, voiced: !!voice };
}
if (import.meta.main) for (const l of LECTURES) { const p = plan(l.id); console.log(l.id, p.seconds.toFixed(1), 's'); }
