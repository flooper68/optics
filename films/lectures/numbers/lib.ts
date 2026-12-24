import { readFileSync, writeFileSync } from 'node:fs';
const P = '../../../src/', FILES = `${import.meta.dir}/${P}`;
export const core = await import(P + 'wasm/optics_core.js'); core.initSync({ module: readFileSync(FILES + 'wasm/optics_core_bg.wasm') });
export const M = await import(P + 'lib/workbench/model.ts'), pub = await import(P + 'lib/workbench/published.ts'), dev = await import(P + 'lib/workbench/devices.ts'), dip = await import(P + 'lib/workbench/dipoles.ts'), T = await import(P + 'lib/workbench/templates.ts'), me = await import(P + 'lib/workbench/methods.ts');
export const go = (s: any, id: string, c: any = {}, field?: any) => { const r = core.solve(JSON.stringify({ scene: M.toScene(s), method: id, settings: me.settingsFor(me.getMethod(id), s.kind, c), ...(field ? { field: { y: 0, component: 1, ...field } } : {}) })); const j = JSON.parse(r.json), f = field ? Float32Array.from(r.field) : null; r.free(); if (j.error) throw new Error(j.error); return { ...j.ok, values: f }; };
export const modes = (s: any, o: any) => { const j = JSON.parse(core.cavity(JSON.stringify({ scene: M.toScene(s), ...o }))); if (j.error) throw new Error(j.error); return j.ok; };
/** Complex values as pairs of signed bytes, scaled by the largest one. */
export const pack = (v: ArrayLike<number>, max = 0) => { const a = Array.from(v); max ||= a.reduce((m, x) => Math.max(m, Math.abs(x)), 0); return { max, data: Buffer.from(Int8Array.from(a, x => Math.round(Math.max(-1, Math.min(1, x / max)) * 127)).buffer).toString('base64') }; };
export const save = (n: string, d: any) => { writeFileSync(`${import.meta.dir}/data-${n}.json`, JSON.stringify(d)); console.log(n, 'saved', JSON.stringify(d).length); };
export const span = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
export const r5 = (x: number) => Number(x.toPrecision(5));
export const flatten = (s: any) => ({ ...s, kind: 'grating', period: 200, periodY: 200, layers: s.layers.map((l: any) => ({ ...l, material: l.shapes[0]?.material ?? l.material, shapes: [] })) });
