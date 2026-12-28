import init, { bands, causality, cavity, coherence, index, repeat, room, size, solve, stack, volume } from '../../wasm/optics_core.js';
const tasks = { bands, causality, cavity, coherence, index, repeat, room, size, stack };
export type WorkerRequest = { id: number; task: 'solve' | 'volume' | keyof typeof tasks; json: string; module?: WebAssembly.Module };
export type WorkerReply = { id: number; json: string; field?: Float32Array<ArrayBuffer>; ms: number } | { id: number; failure: string };
let ready: Promise<unknown> | undefined;
self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    ready ??= init({ module_or_path: data.module! }); await ready; const start = performance.now();
    if (data.task === 'solve' || data.task === 'volume') { const s = (data.task === 'solve' ? solve : volume)(data.json); const json = s.json, field = s.field as Float32Array<ArrayBuffer>; s.free(); self.postMessage({ id: data.id, json, field, ms: performance.now() - start } satisfies WorkerReply, { transfer: [field.buffer] }); }
    else self.postMessage({ id: data.id, json: tasks[data.task](data.json), ms: performance.now() - start } satisfies WorkerReply);
  } catch (error) { self.postMessage({ id: data.id, failure: error instanceof Error ? error.message : String(error) } satisfies WorkerReply); }
};
