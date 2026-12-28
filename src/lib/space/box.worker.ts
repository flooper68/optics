/** Solves one problem in a box, piece by piece, and tells what is new after each piece. Whoever wants to stop it ends the worker. */
import init, { BoxRun } from '../../wasm/optics_core.js';
export type BoxNews = { share: number; /** JSON of the report so far. */ report: string; /** Fields that are new since the last message. */ fields: Float32Array<ArrayBuffer>; ms: number } | { failure: string };
self.onmessage = async ({ data }: MessageEvent<{ module: WebAssembly.Module; problem: string; /** Steps of the first piece. */ first: number }>) => {
  const tell = (news: BoxNews, transfer: Transferable[] = []) => self.postMessage(news, { transfer });
  try {
    await init({ module_or_path: data.module }); const start = performance.now(), run = new BoxRun(data.problem); let steps = data.first, share = 0;
    // A piece takes about half a second, however large the grid is.
    while (share < 1) { const t = performance.now(); share = run.advance(steps); const ms = Math.max(1, performance.now() - t), fields = run.fields() as Float32Array<ArrayBuffer>; tell({ share, report: run.report(), fields, ms: performance.now() - start }, [fields.buffer]); steps = Math.max(1, Math.min(steps * 8, Math.round(steps * 500 / ms))); }
  } catch (e) { tell({ failure: e instanceof Error ? e.message : String(e) }); }
};
