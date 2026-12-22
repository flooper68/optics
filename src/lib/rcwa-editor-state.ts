import { DEFAULT_INCOHERENT, type IncoherentSettings } from './rcwa-incoherent';
export interface EditorHistory { present: IncoherentSettings; past: IncoherentSettings[]; future: IncoherentSettings[]; editKey: string; editedAt: number }
export type EditorAction = { type: 'patch'; patch: Partial<IncoherentSettings>; time: number } | { type: 'replace'; settings: IncoherentSettings } | { type: 'undo' | 'redo' };
export const initialEditorHistory = (): EditorHistory => ({ present: { ...DEFAULT_INCOHERENT }, past: [], future: [], editKey: '', editedAt: 0 });
export function editorReducer(state: EditorHistory, action: EditorAction): EditorHistory {
  if (action.type === 'undo') return state.past.length ? { present: state.past.at(-1)!, past: state.past.slice(0, -1), future: [state.present, ...state.future], editKey: '', editedAt: 0 } : state;
  if (action.type === 'redo') return state.future.length ? { present: state.future[0], past: [...state.past, state.present].slice(-50), future: state.future.slice(1), editKey: '', editedAt: 0 } : state;
  if (action.type !== 'patch' && action.type !== 'replace') return state;
  const next = action.type === 'replace' ? { ...action.settings } : { ...state.present, ...action.patch };
  next.coatingThickness = Math.min(next.coatingThickness, next.thickness);
  next.thicknessSpread = Math.min(next.thicknessSpread, Math.floor(next.spacerThickness / 3) - 1);
  if (JSON.stringify(next) === JSON.stringify(state.present)) return state;
  const key = action.type === 'patch' ? Object.keys(action.patch).sort().join(',') : '';
  const coalesce = action.type === 'patch' && key === state.editKey && action.time - state.editedAt < 700 && state.future.length === 0;
  return { present: next, past: coalesce ? state.past : [...state.past, state.present].slice(-50), future: [], editKey: key, editedAt: action.type === 'patch' ? action.time : 0 };
}
