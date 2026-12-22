import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editorReducer, initialEditorHistory } from './rcwa-editor-state.ts';

test('continuous edits of the same property form one undo step', () => {
  let state=initialEditorHistory();
  const original=state.present;
  state=editorReducer(state,{type:'patch',patch:{thickness:540},time:1000});
  state=editorReducer(state,{type:'patch',patch:{thickness:550},time:1100});
  assert.equal(state.past.length,1);
  state=editorReducer(state,{type:'undo'});assert.deepEqual(state.present,original);
  state=editorReducer(state,{type:'redo'});assert.equal(state.present.thickness,550);
});
test('a new edit after undo discards the future and keeps the restored geometry', () => {
  let state=initialEditorHistory();
  state=editorReducer(state,{type:'patch',patch:{thickness:600},time:1000});
  state=editorReducer(state,{type:'patch',patch:{fill:.7},time:1200});
  state=editorReducer(state,{type:'undo'});
  state=editorReducer(state,{type:'patch',patch:{angle:20},time:1400});
  assert.equal(state.present.thickness,600);assert.equal(state.present.fill,.5);assert.equal(state.future.length,0);
  assert.equal(editorReducer(state,{type:'redo'}),state);
});
test('linked dimensions remain valid and are restored together by undo', () => {
  let state=initialEditorHistory();
  state=editorReducer(state,{type:'patch',patch:{coatingThickness:80,thicknessSpread:500},time:1000});
  state=editorReducer(state,{type:'patch',patch:{thickness:20,spacerThickness:1000},time:2000});
  assert.equal(state.present.coatingThickness,20);assert.equal(state.present.thicknessSpread,332);
  state=editorReducer(state,{type:'undo'});assert.equal(state.present.coatingThickness,80);assert.equal(state.present.thicknessSpread,500);
});
test('no-op edits preserve history and explicit replacement is undoable', () => {
  let state=initialEditorHistory();assert.equal(editorReducer(state,{type:'patch',patch:{fill:.5},time:1000}),state);
  state=editorReducer(state,{type:'replace',settings:{...state.present,period:1000}});assert.equal(state.past.length,1);
  assert.notEqual(editorReducer(state,{type:'undo'}).present.period,1000);
});
