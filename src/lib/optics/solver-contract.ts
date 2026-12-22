import type { ExperimentDocument } from './document';

export interface SolverRequest { jobId: number; inputRevision: number; document: ExperimentDocument }
export interface Diagnostic { severity: 'info' | 'warning' | 'error'; code: string; message: string }
export interface SolverResult<T> {
  schemaVersion: 1;
  jobId: number;
  inputRevision: number;
  solver: { id: string; version: string };
  units: Record<string, string>;
  sampling: { wavelengthsNm: number[] };
  sources: { materialId: string; revision: string }[];
  diagnostics: Diagnostic[];
  outcome: { validity: 'valid'; results: T } | { validity: 'invalid'; results: null };
}
export type SolverAdapter<T> = (request: SolverRequest) => SolverResult<T>;

/** Host-side request gate for workers. Invalidate on input change, cancellation and unmount. */
export function createSolverJobs() {
  let sequence = 0;
  let active: { jobId: number; inputRevision: number } | null = null;
  return {
    start(inputRevision: number) { active = { jobId: ++sequence, inputRevision }; return { ...active }; },
    cancel() { active = null; },
    isCurrent(result: { jobId: number; inputRevision: number }) {
      return active !== null && active.jobId === result.jobId && active.inputRevision === result.inputRevision;
    },
  };
}
