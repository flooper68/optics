import { parameterHistory, type ParameterHistory } from '../parameter-history';
import type { ExperimentDocument } from './document';
import { validateDocument } from './validation';

export interface ExperimentState { history: ParameterHistory<ExperimentDocument>; revision: number }
export type ExperimentAction =
  | { type: 'edit'; change: (document: ExperimentDocument) => ExperimentDocument; key?: string; time?: number }
  | { type: 'replace'; document: ExperimentDocument }
  | { type: 'undo' | 'redo' };

export function initialExperimentState(document: ExperimentDocument): ExperimentState {
  return { history: { present: validateDocument(document), past: [], future: [], key: '', time: 0 }, revision: 0 };
}
export function experimentReducer(state: ExperimentState, action: ExperimentAction): ExperimentState {
  let history: ParameterHistory<ExperimentDocument>;
  if (action.type === 'edit' || action.type === 'replace') {
    let document: ExperimentDocument;
    if (action.type === 'edit') {
      // Copy before invoking a consumer's updater, so mutation cannot alter undo snapshots.
      document = action.change(validateDocument(state.history.present));
      if (JSON.stringify(document) === JSON.stringify(state.history.present)) return state;
      document = { ...document, selectedExample: null };
    } else document = action.document;
    history = parameterHistory(state.history, {
      type: 'set', value: validateDocument(document), key: action.type === 'edit' ? action.key ?? '' : '',
      time: action.type === 'edit' ? action.time ?? 0 : 0,
    });
  } else history = parameterHistory(state.history, action);
  return history === state.history ? state : { history, revision: state.revision + 1 };
}
