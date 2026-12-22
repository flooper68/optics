import type { ExperimentDocument } from './document';
import { parseDocument, serializeDocument } from './validation';

export interface DraftStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
export type DraftRead = { kind: 'empty' } | { kind: 'saved'; document: ExperimentDocument } | { kind: 'error'; message: string };
export type DraftWrite = { ok: true } | { ok: false; message: string };
export const draftKey = (workspaceId: string) => `flooper:optics:v1:${workspaceId}`;

/** The getter is inside the try: merely accessing localStorage can throw. */
export function readDraft(key: string, storage: () => DraftStorage = () => window.localStorage): DraftRead {
  try {
    const json = storage().getItem(key);
    return json === null ? { kind: 'empty' } : { kind: 'saved', document: parseDocument(json) };
  } catch (error) { return { kind: 'error', message: `Draft unavailable: ${error instanceof Error ? error.message : String(error)}` }; }
}
export function writeDraft(key: string, document: ExperimentDocument, storage: () => DraftStorage = () => window.localStorage): DraftWrite {
  try { storage().setItem(key, serializeDocument(document)); return { ok: true }; }
  catch (error) { return { ok: false, message: `Draft not saved: ${error instanceof Error ? error.message : String(error)}` }; }
}
