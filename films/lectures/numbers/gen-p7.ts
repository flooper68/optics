// The whole spectrum of the film at 10 degrees, coarse with fine steps wherever it changes fast.
import { go, pub, save, span, r5 } from './lib.ts';
const R = (w: number) => go(pub.holeFilm(10, w), 'normal', { harmonics: 2 }).reflected, m = new Map<number, number>(), add = (w: number) => { if (!m.has(w)) m.set(w, R(w)); }; span(592, 760, 169).forEach(add); add(615.196);
for (let k = 0; k < 9; k++) { const a = [...m].sort((p, q) => p[0] - q[0]); for (let i = 1; i < a.length; i++) if (Math.abs(a[i][1] - a[i - 1][1]) > 0.05) add((a[i][0] + a[i - 1][0]) / 2); }
const a = [...m].sort((p, q) => p[0] - q[0]).map(([w, r]) => [r5(w) && Number(w.toFixed(4)), r5(r)]); save('p-film-wide10', a); let max = a.filter(p => p[1] > 0.5).map(p => p[0]); console.log(a.length, 'above half:', max[0], max.at(-1), 'background', a[0][1], a.at(-1)[1], a.filter((p, i) => i && i < a.length - 1 && p[1] > a[i - 1][1] && p[1] > a[i + 1][1]).map(p => p.join(':')).join(' '));
