export interface ParameterHistory<T> { present: T; past: T[]; future: T[]; key: string; time: number }
export type ParameterAction<T> = { type: 'set'; value: T; key: string; time: number } | { type: 'undo' | 'redo' };
export function parameterHistory<T>(state: ParameterHistory<T>, action: ParameterAction<T>): ParameterHistory<T> {
  if (action.type === 'undo') return state.past.length ? { present: state.past.at(-1)!, past: state.past.slice(0,-1), future: [state.present,...state.future], key:'',time:0 } : state;
  if (action.type === 'redo') return state.future.length ? { present:state.future[0],past:[...state.past,state.present].slice(-50),future:state.future.slice(1),key:'',time:0 } : state;
  if (action.type !== 'set' || JSON.stringify(action.value) === JSON.stringify(state.present)) return state;
  const coalesce = action.key !== '' && action.key === state.key && action.time-state.time<700 && !state.future.length;
  return {present:action.value,past:coalesce?state.past:[...state.past,state.present].slice(-50),future:[],key:action.key,time:action.time};
}
