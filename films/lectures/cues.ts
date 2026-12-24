import * as P from './plan.ts';
const f = (P as any).plan ?? (P as any).default ?? Object.values(P)[0]; const [id, ...want] = process.argv.slice(2);
const p = typeof f === 'function' ? f(id) : f[id];
p.chapters.forEach((c: any, k: number) => c.beats.forEach((b: any, i: number) => { const n = `${k + 1}.${i + 1}`; if (!want.length || want.includes(n)) console.log(n, `film ${b.start.toFixed(2)} len ${b.length.toFixed(2)} (chapter ${c.start.toFixed(2)}–${c.end.toFixed(2)})`, b.words ? b.words.map((w: any) => Array.isArray(w) ? `${w[0]}@${(+w[1]).toFixed(1)}` : `${w.word ?? w.w ?? w.text}@${(+(w.at ?? w.start ?? w.t)).toFixed(1)}`).join(' ') : b.say); }));
