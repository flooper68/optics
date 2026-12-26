/** What a calculation says in numbers. */
import { curve, levelAt, read, strength, type Recording } from '../field3d/recording';
import { E0, M0, mm, simple, switched, type Circuit } from './circuit';
export interface Summary { /** Highest voltage in V, without one when it never rises above the source. */ peak?: number; /** One swing in ns. */ period?: number; /** Charge for each volt in pC. */ farad?: number }
/** The voltage swings when it rises above the source by more than this. */
const SEEN = 1.002;
/** Highest point of the voltage after the switch has closed, and the time to the next one. */
export function swing(times: number[], volt: number[], c: Circuit): Summary {
  /* A small loop swings faster, so it needs less distance between two tops. */ const period = (simple(c).period ?? Infinity) * 1e12, after = Math.min(200, .15 * period), apart = Math.min(400, .15 * period), margin = Math.min(100, .04 * period), tops: number[] = []; for (let i = 1; i + 1 < volt.length && tops.length < 2; i++) { if (times[i] < c.at + after || volt[i] < c.volt * SEEN) continue; let best = true; for (let k = 0; k < volt.length; k++) if (Math.abs(times[k] - times[i]) < apart && volt[k] > volt[i]) { best = false; break; } if (best && (!tops.length || times[i] - times[tops[0]] > apart)) tops.push(i); }
  // The last top must not be the end of a rising curve.
  const end = times.at(-1)!, sure = tops.filter(i => end - times[i] > margin), top = (i: number) => { /* Stored curves are rounded, so a top can be flat. Then its middle counts. */ let last = i; while (volt[last + 1] === volt[i]) last++; if (last > i) return [(times[i] + times[last]) / 2, volt[i]] as const; const [a, b, d] = [volt[i - 1], volt[i], volt[i + 1]], even = Math.abs(times[i + 1] - 2 * times[i] + times[i - 1]) < 1e-3 * (times[i + 1] - times[i]), s = even && a - 2 * b + d < 0 ? .5 * (a - d) / (a - 2 * b + d) : 0; return [times[i] + s * (times[i + 1] - times[i]), b - .25 * (a - d) * s] as const; };
  return { ...(sure.length && { /* With a slow switch, a later top can be the highest. */ peak: Math.max(top(sure[0])[1], ...volt) }), ...(sure.length > 1 && { period: (top(sure[1])[0] - top(sure[0])[0]) / 1000 }) };
}
export function fromWaves(rec: Recording, c: Circuit): Summary { const has = rec.curves.list.some(l => l.name === 'Charge on the upper plate'); if (!rec.curves.list.length) return {}; const v = curve(rec, 'Voltage between the plates'), late = v.at(-1)!; return { ...swing(rec.curves.times, v, c), ...(has && late > .5 * c.volt && { farad: curve(rec, 'Charge on the upper plate').at(-1)! / late }) }; }
export const fromRest = (probes: { values: number[] }[]): Summary => ({ farad: probes.at(-1)!.values[0] / probes[0].values[0] * 1e12 });
export const fromFormula = (c: Circuit): Summary => { const s = switched(c); return { ...(s.peak && s.peak > c.volt * SEEN && { peak: s.peak, period: s.period! * 1e9 }), farad: s.farad * 1e12 }; };
/** The magnetic field between the plates at half their radius in nT: from the picture, and from the rate at which the voltage grows. Only on straight wires is nothing else there. */
export function magnetic(rec: Recording, c: Circuit, t: number): { seen: number; formula: number; at: number } | null {
  if (!rec.curves.list.length || rec.curves.times.length < 10) return null; const at = c.radius / 2, v = curve(rec, 'Voltage between the plates'), d = 60, end = rec.curves.times.at(-1)!, now = Math.max(d, Math.min(end - d, t)), rate = (read(rec.curves.times, v, now + d) - read(rec.curves.times, v, now - d)) / (2 * d * 1e-12);
  return { at, seen: strength(rec.quantities[1], levelAt(rec, 1, now, [at, 0, 0])), formula: Math.abs(M0 * E0 / 2 * at * rate / (c.gap * mm) * mm * 1e9) };
}
