/** Runs a structure in time with one method. The recording grows while the solver works, so the picture can play from the start. */
import { ask, compile } from '../workbench/engine';
import { level, type Arrows, type Recording } from '../field3d/recording';
import type { BoxNews } from './box.worker';
import { mm } from './circuit';
import { FORMS, getWay, toProblem, type SpaceDoc } from './model';
import { directions, nearest, lengths, strengths } from './pictures';

export interface Report { cells: number; steps: number; dt: number; seconds: number; times: number[]; probes: { values: number[] }[]; energy: [number, { given: number; stored: number; heat: number; left: number }][]; raster: number[][]; moments: number[] }
const neat = (v: number) => +v.toPrecision(4);
/** The drawing alone: no field, and no time. */
export function empty(d: SpaceDoc): Recording {
  const { kind, flat } = FORMS[d.form], v = d.values, e = kind.ends(v, flat);
  return { title: d.name, ...e, mirror: kind.mirror(flat), ...(kind.tick !== 1e-12 && { tick: kind.tick }), times: [kind.scan?.(v, d.detail)[0] ?? 0], quantities: kind.scales(v, flat), curves: { times: [0], list: [] }, scene: kind.scene(v, flat), parts: kind.moments(v, flat, d.detail).parts, looks: kind.looks(v, flat), run: {}, frames: [0, 1].map(() => [new Uint8Array(e.x.length * e.y.length * e.z.length)]) };
}
/** Collects what the solver sends and keeps one recording up to date. */
export class Live {
  rec: Recording; report?: Report; private last = 0; private coarse?: number[][]; /** Lengths of a quantity whose scale grows, one list for each moment. */ private raw: Float32Array[] = [];
  constructor(private doc: SpaceDoc, private still: boolean) { this.rec = empty(doc); }
  add(report: Report, fields: Float32Array) {
    const { rec } = this, v = this.doc.values, { kind, flat } = FORMS[this.doc.form], sizes = report.raster.map(l => l.length), size = sizes.reduce((a, n) => a * n, 1); this.report = report;
    if (size && !this.coarse) {
      const { at, long, tight } = kind.arrows(v, flat), wanted = [at.x, at.y, at.z].map(l => l.map(u => u * mm)); this.coarse = nearest(report.raster, wanted).map(l => [...new Set(l)]); [rec.x, rec.y, rec.z] = report.raster.map(l => l.map(u => neat(u * 1e3)));
      const [x, y, z] = this.coarse.map((l, a) => l.map(i => neat(report.raster[a][i] * 1e3))); rec.arrows = { x, y, z, every: 1, long, mirror: kind.signs, ...(tight && { tight }) } satisfies Arrows;
      if (this.still || kind.scan) { rec.times = []; rec.frames = [[], []]; rec.ways = [[], []]; } else { rec.frames = [0, 1].map(() => [new Uint8Array(size)]); rec.ways = [0, 1].map(() => [new Int8Array(3 * x.length * y.length * z.length)]); if (kind.grows !== undefined) this.raw.push(new Float32Array(size)); }
    }
    // Two fields for each moment, three components in each place.
    const place = kind.scan?.(v, this.doc.detail); let high = 0; for (let from = 0; size && from + 6 * size <= fields.length; from += 6 * size) { const moment = report.moments[this.last++]; rec.times.push(place ? place[Math.round(moment) - 1] : neat(moment / kind.tick)); for (const q of [0, 1]) { const at = from + q * 3 * size; if (q === kind.grows) { const l = lengths(fields, at, size, kind.factors[q]); high = l.reduce((m, u) => Math.max(m, u), high); this.raw.push(l); } rec.frames[q].push(strengths(fields, at, size, rec.quantities[q], kind.factors[q])); rec.ways![q].push(directions(fields, at, sizes, this.coarse!)); } }
    // The largest value is not known before. When it leaves the scale, the scale grows, and every moment is counted again. A new recording tells the view to load it.
    if (kind.grows !== undefined && high > rec.quantities[kind.grows].high) { const q = kind.grows, scale = { ...rec.quantities[q], high: tidy(high * 1.05) }; rec.quantities[q] = scale; rec.frames[q] = this.raw.map(l => Uint8Array.from(l, u => level(scale, u))); this.rec = { ...rec }; }
    if (this.still) return; const now = this.rec;
    // The view keeps these objects, so they are filled and not replaced.
    now.curves.times = place ? place.slice(0, report.times.length) : [0, ...report.times.map(t => t / kind.tick)]; now.curves.list = kind.curves(v, flat, report); kind.fill(v, flat, report, now.scene);
  }
}
/** The next round number above. */
const tidy = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return +([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => k * p >= v)! * p).toPrecision(3); };
export interface Size { cells: number; steps: number }
/** For methods that solve equations, the solver counts no steps, but the description of the structure knows them. */
export const sizeOf = async (d: SpaceDoc, method: string, signal?: AbortSignal): Promise<Size> => { const s = await ask<Size>('size', toProblem(d, method), signal), { steps } = FORMS[d.form].kind; return steps ? { ...s, steps: steps(d.values, d.detail) } : s; };
export interface Progress { share: number; live: Live; ms: number }
export async function runSpace(d: SpaceDoc, method: string, signal: AbortSignal, tell: (p: Progress) => void): Promise<Progress> {
  const { kind, flat } = FORMS[d.form], still = method === 'still', blind = !!getWay(method)?.blind, size = await sizeOf(d, method, signal), module = await compile(); signal.throwIfAborted();
  const list = blind ? undefined : still ? [0] : kind.moments(d.values, flat, d.detail).list.map(t => t * kind.tick), problem = JSON.stringify(toProblem(d, method, list, Math.max(1, Math.round(size.steps / 1500)))), live = new Live(d, still);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./box.worker.ts', import.meta.url), { type: 'module' }), end = () => { worker.terminate(); signal.removeEventListener('abort', stop); }, stop = () => { end(); reject(new DOMException('Cancelled', 'AbortError')); }; signal.addEventListener('abort', stop);
    worker.onerror = e => { e.preventDefault(); end(); reject(new Error('The solver worker could not start.')); };
    worker.onmessage = ({ data }: MessageEvent<BoxNews>) => {
      if ('failure' in data) { end(); reject(new Error(/memory|unreachable|RuntimeError/i.test(data.failure) ? 'The solver stopped, most likely because it ran out of memory. Choose a coarser grid.' : data.failure)); return; }
      live.add(JSON.parse(data.report), data.fields); const p = { share: data.share, live, ms: data.ms }; tell(p); if (data.share >= 1) { end(); resolve(p); }
    };
    worker.postMessage({ module, problem, first: kind.scan ? 1 : 10 });
  });
}
