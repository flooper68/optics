/** Runs solver calls in a small pool of workers. Aborting a call that already started terminates its worker. */
import wasmUrl from '../../wasm/optics_core_bg.wasm?url';
import type { Bands, Beam, FieldRequest, MaterialModel, Outcome, Settings, VolumeInfo } from './model';
import type { Scene } from './model';
import type { WorkerReply, WorkerRequest } from './solver.worker';

export type Solved = { outcome: Outcome; field?: Float32Array<ArrayBuffer>; ms: number };
export type SolveInput = { scene: Scene; method: string; settings: Settings; field?: FieldRequest; /** Lights the picture with a beam over `periods` cells to each side. */ beam?: Beam & { part?: number; parts?: number }; periods?: number };
type Job = { task: WorkerRequest['task']; json: string; signal?: AbortSignal; /** Sweeps and studies wait behind what is on screen. */ background: boolean; resolve: (r: { json: string; field?: Float32Array<ArrayBuffer>; ms: number }) => void; reject: (e: Error) => void };
type Slot = { worker: Worker; sent: boolean; job?: Job; id: number };

const LIMIT = typeof navigator === 'undefined' ? 1 : Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
export const WORKERS = LIMIT;
const queue: Job[] = []; const slots: Slot[] = [];
/** Fields are large, so far fewer of them are kept. */
const numbers = new Map<string, Solved>(), fields = new Map<string, Solved>();
let compiled: Promise<WebAssembly.Module> | undefined; let nextId = 0;
const abortError = () => new DOMException('Cancelled', 'AbortError');
export const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
export const compile = () => compiled ??= fetch(wasmUrl).then(async r => { if (!r.ok) throw new Error(`The solver file could not be loaded (${r.status}).`); return WebAssembly.compile(await r.arrayBuffer()); }).catch(e => { compiled = undefined; throw e; });

function drop(slot: Slot) { slot.worker.terminate(); const i = slots.indexOf(slot); if (i >= 0) slots.splice(i, 1); }
function finish(slot: Slot) { slot.job = undefined; void pump(); }
async function pump() {
  if (!queue.length) return; let module: WebAssembly.Module;
  try { module = await compile(); } catch (e) { for (const j of queue.splice(0)) j.reject(e as Error); return; }
  while (queue.length) {
    // One worker always stays free for the calculation the user is waiting for.
    let next = queue.findIndex(j => !j.background); if (next < 0) { if (LIMIT > 1 && slots.filter(s => s.job?.background).length >= LIMIT - 1) return; next = 0; }
    let slot = slots.find(s => !s.job);
    if (!slot) {
      if (slots.length >= LIMIT) return;
      slot = { worker: new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' }), sent: false, id: 0 }; const s = slot; slots.push(s);
      s.worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        const job = s.job; if (!job || data.id !== s.id) return;
        // After a trap the instance is unusable, so the worker is replaced.
        if ('failure' in data) { drop(s); s.job = undefined; job.reject(new Error(/memory|unreachable|RuntimeError/i.test(data.failure) ? 'The solver stopped, most likely because it ran out of memory. Lower the resolution or the harmonics.' : data.failure)); void pump(); return; }
        job.resolve(data); finish(s);
      };
      s.worker.onerror = e => { e.preventDefault(); const job = s.job; drop(s); s.job = undefined; job?.reject(new Error('The solver worker could not start.')); void pump(); };
    }
    const job = queue.splice(next, 1)[0]; if (job.signal?.aborted) { job.reject(abortError()); continue; }
    slot.job = job; slot.id = ++nextId; slot.worker.postMessage({ id: slot.id, task: job.task, json: job.json, module: slot.sent ? undefined : module } satisfies WorkerRequest); slot.sent = true;
  }
}
function call(task: Job['task'], json: string, signal?: AbortSignal, background = false) {
  return new Promise<{ json: string; field?: Float32Array<ArrayBuffer>; ms: number }>((resolve, reject) => {
    if (signal?.aborted) return reject(abortError()); const job: Job = { task, json, signal, background, resolve, reject };
    signal?.addEventListener('abort', () => { const i = queue.indexOf(job); if (i >= 0) { queue.splice(i, 1); reject(abortError()); return; } const slot = slots.find(s => s.job === job); if (slot) { drop(slot); slot.job = undefined; reject(abortError()); void pump(); } }, { once: true });
    queue.push(job); void pump();
  });
}
function unwrap<T>(json: string): T { const r = JSON.parse(json) as { ok?: T; error?: string }; if (r.error !== undefined || r.ok === undefined) throw new Error(r.error ?? 'The solver returned nothing.'); return r.ok; }

/** The plane waves of a beam are divided between the workers, and their fields are added. */
async function shared(input: SolveInput, signal?: AbortSignal, background = false) {
  const n = Math.max(1, Math.min(3, LIMIT)), parts = await Promise.all(Array.from({ length: n }, (_, part) => call('solve', JSON.stringify({ ...input, beam: { ...input.beam, part, parts: n } }), signal, background))), sum = parts[0];
  for (const p of parts) if (JSON.parse(p.json).error) return p; for (const p of parts.slice(1)) for (let i = 0; i < sum.field!.length; i++) sum.field![i] += p.field![i]; return { ...sum, ms: Math.max(...parts.map(p => p.ms)) };
}
function recall(json: string, field: boolean) { const store = field ? fields : numbers, hit = store.get(json); if (hit) { store.delete(json); store.set(json, hit); } return hit; }
/** A result that is already known, without waiting for a worker. */
export const peek = (input: SolveInput) => recall(JSON.stringify(input), !!input.field);
export async function solve(input: SolveInput, signal?: AbortSignal, background = false): Promise<Solved> {
  const json = JSON.stringify(input), hit = recall(json, !!input.field); if (hit) return hit;
  const r = input.beam && input.field && !input.beam.parts ? await shared(input, signal, background) : await call('solve', json, signal, background); const s = { outcome: unwrap<Outcome>(r.json), field: r.field?.length ? r.field : undefined, ms: r.ms };
  const store = input.field ? fields : numbers; store.set(json, s); if (store.size > (input.field ? 260 : 4000)) store.delete(store.keys().next().value!); return s;
}
/** Any other question to the core, by the name of its function. */
export const ask = async <T>(task: Exclude<WorkerRequest['task'], 'solve' | 'volume'>, request: unknown, signal?: AbortSignal, background = false) => unwrap<T>((await call(task, JSON.stringify(request), signal, background)).json);
export const bands = (scene: Scene, harmonics: number, count: number, steps: number, signal?: AbortSignal) => ask<Bands>('bands', { scene, settings: { harmonics }, count, steps }, signal);
export const refractiveIndex = (material: MaterialModel, wavelengths: number[], signal?: AbortSignal) => ask<([number, number] | null)[]>('index', { material, wavelengths }, signal);

export type VolumeRequest = { scene: Scene; /** Only for structures in three dimensions; others have one method each. */ method?: string; settings: Partial<Settings>; size: [number, number, number]; width: number; depth: number; from: number; to: number; beam?: Beam; average?: { layer: number; spread: number } };
export type Volume = { info: VolumeInfo; data: Float32Array<ArrayBuffer> };
const volumes = new Map<string, Volume>();
/** Fields in space. A few of them are kept. */
export async function volume(request: VolumeRequest, signal?: AbortSignal): Promise<Volume> {
  const json = JSON.stringify(request), hit = volumes.get(json); if (hit) return hit; const r = await call('volume', json, signal), v = { info: unwrap<VolumeInfo>(r.json), data: r.field! }; volumes.set(json, v); if (volumes.size > 6) volumes.delete(volumes.keys().next().value!); return v;
}
