import { test } from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/uniform-stack-v1.json';
import { validateDocument, parseDocument, serializeDocument } from './validation.ts';
import { initialExperimentState, experimentReducer } from './editor-state.ts';
import { materialAtWavelength } from './materials.ts';
import { degreesToRadians, radiansToDegrees } from './document.ts';
import { readDraft, writeDraft } from './draft-storage.ts';
import { createSolverJobs } from './solver-contract.ts';
import { parameterHistory } from '../parameter-history.ts';
import { parseNumericDraft, formatNumericValue } from '../numeric-input.ts';
const fresh = () => structuredClone(fixture);
const alter = change => { const doc = fresh(); change(doc); return doc; };

test('JSON round trip preserves embedded complex material, source metadata, units and sweep', () => {
  const doc = alter(d => {
    d.materials[1].model.epsilon = { re: -2.5, im: .04 };
    d.materials[1].provenance = { kind: 'source', title: 'Synthetic import fixture', authors: ['Test author'], url: 'https://example.com/fixture', revision: 'test-r1', licence: 'Test data only', notes: 'Synthetic metadata; not a scientific citation.' };
    d.study = { kind: 'wavelength-sweep', startNm: 400, endNm: 800, samples: 41 };
    d.excitation.incidenceAngleRad = degreesToRadians(35);
    d.model.layers.push({ id: 'second', name: 'Second film', materialId: 'dielectric', thicknessNm: 0 });
  });
  assert.deepEqual(parseDocument(serializeDocument(doc)), doc);
  assert.equal(radiansToDegrees(doc.excitation.incidenceAngleRad), 35);
  const owned = validateDocument(doc); owned.model.layers[0].thicknessNm = 1;
  assert.equal(doc.model.layers[0].thicknessNm, 250);
});

test('reject unsupported versions, references, duplicate IDs and silently lossy extensions', () => {
  for (const [change, expected] of [
    [d => d.schemaVersion = 2, /unsupported document version/],
    [d => d.model.layers[0].materialId = 'missing', /unknown material reference missing/],
    [d => d.materials.push(structuredClone(d.materials[0])), /duplicate material ID/],
    [d => d.model.layers.push(structuredClone(d.model.layers[0])), /duplicate layer ID/],
    [d => d.camera = {}, /camera: unsupported field/],
    [d => d.model.layers[0].roughness = 10, /roughness: unsupported field/],
    [d => d.materials[0].model.kind = 'lorentz', /constant-permittivity/],
    [d => d.units.angle = 'deg', /units.angle: expected rad/],
    [d => d.excitation.polarization = 'unpolarized', /expected TE or TM/],
    [d => delete d.selectedExample, /selectedExample/],
  ]) assert.throws(() => validateDocument(alter(change)), expected);
  assert.throws(() => parseDocument('{broken'), /invalid JSON/);
  for (const value of [null, [], 10, 'text']) assert.throws(() => validateDocument(value));
});

test('physical bounds and material validity are checked before calculation', () => {
  for (const change of [
    d => d.model.layers[0].thicknessNm = -1,
    d => d.excitation.wavelengthNm = NaN,
    d => d.excitation.wavelengthNm = Infinity,
    d => d.excitation.wavelengthNm = 0,
    d => d.excitation.incidenceAngleRad = Math.PI / 2,
    d => d.materials[0].model.epsilon.im = .1,
    d => d.materials[0].model.epsilon.re = -1,
    d => d.materials[1].model.epsilon.im = -.1,
    d => d.materials[1].validity.wavelengthMinNm = 700,
    d => d.study = { kind: 'wavelength-sweep', startNm: 200, endNm: 2500, samples: 10 },
    d => d.study = { kind: 'wavelength-sweep', startNm: 500, endNm: 400, samples: 10 },
    d => d.study = { kind: 'wavelength-sweep', startNm: 400, endNm: 500, samples: 1.5 },
    d => d.study = { kind: 'wavelength-sweep', startNm: 400, endNm: 500, samples: 10002 },
  ]) assert.throws(() => validateDocument(alter(change)));
  assert.deepEqual(materialAtWavelength(fixture.materials[1], 633), { re: 2.25, im: 0 });
  assert.throws(() => materialAtWavelength(fixture.materials[1], 2001), /outside/);
});

test('coupled preset/import edits are atomic and undo restores the matching label', () => {
  let state = initialExperimentState(fresh());
  const replacement = alter(d => { d.selectedExample = { id: 'other', name: 'Other configuration' }; d.model.layers[0].thicknessNm = 500; d.excitation.wavelengthNm = 800; });
  state = experimentReducer(state, { type: 'replace', document: replacement });
  replacement.model.layers[0].thicknessNm = 999;
  assert.equal(state.history.present.model.layers[0].thicknessNm, 500);
  assert.equal(state.history.past.length, 1);
  state = experimentReducer(state, { type: 'undo' });
  assert.deepEqual(state.history.present, fixture);
  state = experimentReducer(state, { type: 'redo' });
  assert.equal(state.history.present.excitation.wavelengthNm, 800);
  assert.equal(state.history.present.selectedExample.name, 'Other configuration');
  state = experimentReducer(state, { type: 'edit', change: d => { d.model.layers[0].thicknessNm = 600; return d; }, key: 'thickness', time: 1000 });
  assert.equal(state.history.present.selectedExample, null);
  assert.equal(state.history.past.at(-1).model.layers[0].thicknessNm, 500);
  assert.equal(experimentReducer(state, { type: 'undo' }).history.present.selectedExample.name, 'Other configuration');
});

test('rejected edits preserve history and revisions never rewind', () => {
  let state = initialExperimentState(fresh());
  const before = serializeDocument(state.history.present);
  assert.throws(() => experimentReducer(state, { type: 'edit', change: d => { d.excitation.wavelengthNm = -1; return d; } }));
  assert.equal(serializeDocument(state.history.present), before); assert.equal(state.history.past.length, 0);
  assert.equal(experimentReducer(state, { type: 'edit', change: d => d }), state);
  state = experimentReducer(state, { type: 'edit', change: d => ({ ...d, excitation: { ...d.excitation, wavelengthNm: 700 } }) });
  state = experimentReducer(state, { type: 'undo' }); assert.equal(state.revision, 2);
  state = experimentReducer(state, { type: 'redo' }); assert.equal(state.revision, 3);
});

test('neutral history keeps RCWA coalescing and branch behavior', () => {
  let state = { present: { n: 1 }, past: [], future: [], key: '', time: 0 };
  state = parameterHistory(state, { type: 'set', value: { n: 2 }, key: 'n', time: 1000 });
  state = parameterHistory(state, { type: 'set', value: { n: 3 }, key: 'n', time: 1200 });
  assert.equal(state.past.length, 1);
  state = parameterHistory(state, { type: 'undo' }); assert.equal(state.present.n, 1);
  state = parameterHistory(state, { type: 'set', value: { n: 4 }, key: 'n', time: 1300 });
  assert.equal(state.future.length, 0);
  state = parameterHistory(state, { type: 'set', value: { n: 5 }, key: '', time: 1400 });
  assert.equal(state.past.length, 2);
});

test('drafts round trip; inaccessible storage, quota errors and invalid saved data are recoverable', () => {
  const values = new Map(); const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  assert.deepEqual(readDraft('test', storage), { kind: 'empty' });
  assert.deepEqual(writeDraft('test', fresh(), storage), { ok: true });
  assert.deepEqual(readDraft('test', storage), { kind: 'saved', document: fixture });
  const denied = () => { throw new Error('denied'); };
  assert.match(readDraft('test', denied).message, /denied/);
  assert.match(writeDraft('test', fresh(), denied).message, /not saved/);
  assert.match(writeDraft('test', fresh(), () => ({ getItem: () => null, setItem: () => { throw new Error('quota'); } })).message, /quota/);
  values.set('broken', '{'); assert.equal(readDraft('broken', storage).kind, 'error'); assert.equal(values.get('broken'), '{');
  assert.equal(writeDraft('test', alter(d => d.schemaVersion = 2), storage).ok, false);
  assert.deepEqual(readDraft('test', storage).document, fixture);
});

test('worker gate rejects older requests even at the same input revision and after cancellation', () => {
  const jobs = createSolverJobs();
  const first = jobs.start(0), second = jobs.start(0);
  assert.equal(jobs.isCurrent(first), false); assert.equal(jobs.isCurrent(second), true);
  const third = jobs.start(1); assert.equal(jobs.isCurrent(second), false);
  assert.equal(jobs.isCurrent({ ...third, inputRevision: 0 }), false);
  jobs.cancel(); assert.equal(jobs.isCurrent(third), false);
  assert.ok(jobs.start(2).jobId > third.jobId);
});

test('numeric drafts preserve precision and reject incomplete or nonfinite values', () => {
  for (const value of ['', ' ', '-', '1e', 'NaN', 'Infinity']) assert.equal(parseNumericDraft(value), null);
  assert.equal(parseNumericDraft('1e-8'), 1e-8);
  assert.equal(formatNumericValue(1e-8), '1e-8');
  assert.equal(formatNumericValue(1.23456789, 6), '1.234568');
});
