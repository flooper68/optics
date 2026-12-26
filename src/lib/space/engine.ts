/** Runs a structure in time with one method. The recording grows while the solver works, so the picture can play from the start. */
import { ask, compile } from '../workbench/engine';
import type { Arrows, Recording } from '../field3d/recording';
import type { BoxNews } from './box.worker';
import { PROBE, arrows, looks, mm, moments, places, scales, scene, signs } from './circuit';
import { DETAILS, toProblem, type SpaceDoc } from './model';
import { SIGNS, directions, nearest, strengths } from './pictures';

export interface Report { cells: number; steps: number; dt: number; seconds: number; times: number[]; probes: { values: number[] }[]; energy: [number, { given: number; stored: number; heat: number; left: number }][]; raster: number[][]; moments: number[] }
const neat = (v: number) => +v.toPrecision(4);
/** The drawing alone: no field, and no time. */
export function empty(d: SpaceDoc): Recording {
  const c = d.values, straight = d.form === 'straight', b = Math.max(c.radius, c.height / 2) + c.room, ends = straight ? [[-c.can, c.can], [.05, c.can], [.05, c.height / 2]] : [[-b, c.width + b - 8], [.05, b], [.05, b]], along = straight ? [[0]] : places(c).map(() => [0]);
  return { title: d.name, x: ends[0], y: ends[1], z: ends[2], mirror: [false, true, true], times: [0], quantities: scales(c, straight), curves: { times: [0], list: [] }, scene: { ...scene(c, straight), along }, parts: moments(c, straight).parts, looks: looks(c, straight), run: {}, frames: [0, 1].map(() => [new Uint8Array(8)]) };
}
/** Collects what the solver sends and keeps one recording up to date. */
export class Live {
  rec: Recording; report?: Report; private last = 0; private coarse?: number[][]; private every = 1;
  constructor(private doc: SpaceDoc, private still: boolean) { this.rec = empty(doc); }
  add(report: Report, fields: Float32Array) {
    const { rec } = this, c = this.doc.values, straight = this.doc.form === 'straight', sizes = report.raster.map(l => l.length), size = sizes.reduce((a, n) => a * n, 1); this.report = report;
    if (!this.coarse) {
      const at = arrows(c, straight), wanted = [at.x, at.y, at.z].map(l => l.map(v => v * mm)); this.coarse = nearest(report.raster, wanted).map(l => [...new Set(l)]); [rec.x, rec.y, rec.z] = report.raster.map(l => l.map(v => neat(v * 1e3)));
      const [x, y, z] = this.coarse.map((l, a) => l.map(i => neat(report.raster[a][i] * 1e3))), g = c.gap / 2; rec.arrows = { x, y, z, every: this.every, long: 2.1, mirror: SIGNS, tight: { cut: 'y', from: [-c.radius, -c.radius, -g], to: [c.radius, c.radius, g], long: .85 * c.gap } } satisfies Arrows;
      if (this.still) { rec.times = []; rec.frames = [[], []]; rec.ways = [[], []]; } else { rec.frames = [0, 1].map(() => [new Uint8Array(size)]); rec.ways = [0, 1].map(() => [new Int8Array(3 * x.length * y.length * z.length)]); }
    }
    // Two fields for each moment, three components in each place.
    for (let from = 0; from + 6 * size <= fields.length; from += 6 * size) { rec.times.push(neat(report.moments[this.last++] * 1e12)); for (const q of [0, 1]) { const at = from + q * 3 * size; rec.frames[q].push(strengths(fields, at, size, rec.quantities[q], q ? 1e9 : 1)); rec.ways![q].push(directions(fields, at, sizes, this.coarse!)); } }
    if (this.still) return; const times = report.times, take = (probe: number, factor: number) => [0, ...report.probes[probe].values.map(v => v * factor)];
    // The view keeps these two objects, so they are filled and not replaced.
    rec.curves.times = [0, ...times.map(t => t * 1e12)]; rec.curves.list = straight ? [{ name: 'Voltage between the plates', unit: 'V', values: take(0, 1) }, { name: 'Current in the wires', unit: 'mA', values: take(1, -1e3) }] : [{ name: 'Voltage between the plates', unit: 'V', values: take(PROBE.middle, 1) }, { name: 'Current from the source', unit: 'mA', values: take(PROBE.source, 1e3) }, { name: 'Charge on the upper plate', unit: 'pC', values: take(PROBE.charge, 1e12) }];
    rec.scene.along = straight ? [take(1, -1e3)] : signs(c).map((s, k) => take(PROBE.places + k, s));
  }
}
export interface Size { cells: number; steps: number }
export const sizeOf = (d: SpaceDoc, method: string, signal?: AbortSignal) => ask<Size>('size', toProblem(d, method), signal);
/** Voltage and charge at rest, for the other method. */
export interface Progress { share: number; live: Live; ms: number }
export async function runSpace(d: SpaceDoc, method: string, signal: AbortSignal, tell: (p: Progress) => void): Promise<Progress> {
  const still = method === 'still', size = await sizeOf(d, method, signal), module = await compile(); signal.throwIfAborted();
  const list = still ? [0] : moments(d.values, d.form === 'straight').list.map(t => t * 1e-12), problem = JSON.stringify(toProblem(d, method, list, Math.max(1, Math.round(size.steps / 1500)))), live = new Live(d, still);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./box.worker.ts', import.meta.url), { type: 'module' }), end = () => { worker.terminate(); signal.removeEventListener('abort', stop); }, stop = () => { end(); reject(new DOMException('Cancelled', 'AbortError')); }; signal.addEventListener('abort', stop);
    worker.onerror = e => { e.preventDefault(); end(); reject(new Error('The solver worker could not start.')); };
    worker.onmessage = ({ data }: MessageEvent<BoxNews>) => {
      if ('failure' in data) { end(); reject(new Error(/memory|unreachable|RuntimeError/i.test(data.failure) ? 'The solver stopped, most likely because it ran out of memory. Choose a coarser grid.' : data.failure)); return; }
      live.add(JSON.parse(data.report), data.fields); const p = { share: data.share, live, ms: data.ms }; tell(p); if (data.share >= 1) { end(); resolve(p); }
    };
    worker.postMessage({ module, problem });
  });
}
export { DETAILS };
