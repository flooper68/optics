import { useCallback, useEffect, useReducer, useState } from 'react';
import type { ExperimentDocument } from './document';
import { experimentReducer, initialExperimentState, type ExperimentAction, type ExperimentState } from './editor-state';
import { draftKey, readDraft, writeDraft, type DraftStorage } from './draft-storage';
import { parseDocument, serializeDocument } from './validation';

interface State { editor: ExperimentState; error: string }
function reducer(state: State, action: ExperimentAction | { type: 'error'; message: string }): State {
  if (action.type === 'error') return { ...state, error: action.message };
  try { return { editor: experimentReducer(state.editor, action), error: '' }; }
  catch (error) { return { ...state, error: error instanceof Error ? error.message : String(error) }; }
}

/** Mount once per workspace. Restoring a saved draft is explicit and undoable. */
export function useExperimentDocument(initial: ExperimentDocument, options: { workspaceId?: string; storage?: () => DraftStorage } = {}) {
  const [state, dispatch] = useReducer(reducer, initial, document => ({ editor: initialExperimentState(document), error: '' }));
  const [draft, setDraft] = useState<ExperimentDocument | null>(null);
  const [storageMessage, setStorageMessage] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const key = options.workspaceId ? draftKey(options.workspaceId) : null;
  useEffect(() => {
    if (key) {
      const result = readDraft(key, options.storage);
      if (result.kind === 'saved') setDraft(result.document);
      if (result.kind === 'error') setStorageMessage(result.message);
    }
    setStorageReady(true);
  }, [key, options.storage]);
  const document = state.editor.history.present;
  // Never overwrite a saved or malformed draft on mount. Save only after a deliberate edit.
  useEffect(() => {
    if (!key || !storageReady || state.editor.revision === 0) return;
    const result = writeDraft(key, document, options.storage);
    setStorageMessage(result.ok ? 'Draft saved on this device.' : result.message);
    setDraft(null);
  }, [key, storageReady, state.editor.revision, document, options.storage]);
  const replace = useCallback((document: ExperimentDocument) => dispatch({ type: 'replace', document }), []);
  return {
    document, revision: state.editor.revision, error: state.error, storageMessage, hasDraft: draft !== null,
    restoreDraft: () => { if (draft) { replace(draft); setDraft(null); } },
    edit: (change: (document: ExperimentDocument) => ExperimentDocument, key = '') => dispatch({ type: 'edit', change, key, time: Date.now() }),
    replace, reset: () => replace(initial),
    undo: () => dispatch({ type: 'undo' }), redo: () => dispatch({ type: 'redo' }),
    canUndo: state.editor.history.past.length > 0, canRedo: state.editor.history.future.length > 0,
    importJSON: (json: string) => {
      try { replace(parseDocument(json)); }
      catch (error) { dispatch({ type: 'error', message: error instanceof Error ? error.message : String(error) }); }
    },
    exportJSON: () => serializeDocument(document),
  };
}
