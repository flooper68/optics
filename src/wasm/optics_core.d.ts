/* tslint:disable */
/* eslint-disable */
export function methods(): string;
export function repeat(request: string): string;
export function causality(request: string): string;
export function index(request: string): string;
export function size(problem: string): string;
export function bands(request: string): string;
export function coherence(request: string): string;
export function stack(request: string): string;
export function room(building: string): string;
export function solve(request: string): Solution;
export function volume(request: string): Solution;
export function cavity(request: string): string;
export class BoxRun {
  free(): void;
  [Symbol.dispose](): void;
  constructor(problem: string);
  fields(): Float32Array;
  report(): string;
  advance(steps: number): number;
}
export class Solution {
  private constructor();
  free(): void;
  [Symbol.dispose](): void;
  readonly json: string;
  readonly field: Float32Array;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly __wbg_boxrun_free: (a: number, b: number) => void;
  readonly __wbg_solution_free: (a: number, b: number) => void;
  readonly bands: (a: number, b: number) => [number, number];
  readonly boxrun_advance: (a: number, b: number) => [number, number, number];
  readonly boxrun_fields: (a: number) => [number, number];
  readonly boxrun_new: (a: number, b: number) => [number, number, number];
  readonly boxrun_report: (a: number) => [number, number];
  readonly causality: (a: number, b: number) => [number, number];
  readonly cavity: (a: number, b: number) => [number, number];
  readonly coherence: (a: number, b: number) => [number, number];
  readonly index: (a: number, b: number) => [number, number];
  readonly methods: () => [number, number];
  readonly repeat: (a: number, b: number) => [number, number];
  readonly room: (a: number, b: number) => [number, number];
  readonly size: (a: number, b: number) => [number, number];
  readonly solution_field: (a: number) => [number, number];
  readonly solution_json: (a: number) => [number, number];
  readonly solve: (a: number, b: number) => number;
  readonly stack: (a: number, b: number) => [number, number];
  readonly volume: (a: number, b: number) => number;
  readonly __wbindgen_export_0: WebAssembly.Table;
  readonly __wbindgen_free: (a: number, b: number, c: number) => void;
  readonly __wbindgen_malloc: (a: number, b: number) => number;
  readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
  readonly __externref_table_dealloc: (a: number) => void;
  readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;
/**
* Instantiates the given `module`, which can either be bytes or
* a precompiled `WebAssembly.Module`.
*
* @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
*
* @returns {InitOutput}
*/
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
* If `module_or_path` is {RequestInfo} or {URL}, makes a request and
* for everything else, calls `WebAssembly.instantiate` directly.
*
* @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
*
* @returns {Promise<InitOutput>}
*/
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
