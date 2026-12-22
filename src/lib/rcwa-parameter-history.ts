import { useReducer } from 'react';
import { parameterHistory } from './parameter-history';
export { parameterHistory, type ParameterHistory, type ParameterAction } from './parameter-history';
export function useParameterHistory<T>(initial: T) {
  const [history,dispatch]=useReducer(parameterHistory<T>,{present:initial,past:[],future:[],key:'',time:0});
  return { value:history.present, set:(value:T,key='')=>dispatch({type:'set',value,key,time:Date.now()}), undo:()=>dispatch({type:'undo'}), redo:()=>dispatch({type:'redo'}), canUndo:!!history.past.length,canRedo:!!history.future.length };
}
