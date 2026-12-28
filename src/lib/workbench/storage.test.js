import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { materialPreset } from '../optics/presets';
import { oscillatorEpsilon } from '../optics/materials';
import { parseDocument, serializeDocument } from '../optics/validation';
import { fromOld } from './legacy';
import { EV_NM, active, parseDoc, toScene } from './model';
import { KIND, forgetMaterial, readDraft, readFile, readLast, saveDraft, saveLast, saveMaterial, savedMaterials } from './storage';
import { blankSpace } from '../space/model';
import { blankRooms } from '../room/model';
import { defaultSweep, parameters, sweepPoints, sweepProblem, zoomSweep } from './sweep';

const fixture = readFileSync(new URL('../optics/fixtures/uniform-stack-v1.json', import.meta.url), 'utf8');
const store = (start = {}) => { const map = new Map(Object.entries(start)), s = { getItem: k => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: k => { map.delete(k); } }; return () => s; };
const blocked = () => { throw new Error('blocked'); };

test('a file of the first editors opens with the same layers and light', () => {
  const { doc, sweep } = fromOld(fixture), s = doc.structure; parseDoc(JSON.stringify(doc)); expect(sweep).toBeUndefined();
  expect(s.layers).toEqual([{ id: 'film', thickness: 250, material: 'dielectric', shapes: [] }]); expect([s.wavelength, s.theta, s.polarization, s.superstrate, s.substrate]).toEqual([633, 0, 'TE', 'vacuum', 'vacuum']);
  expect(s.materials[1].model).toEqual({ kind: 'constant', n: 1.5, k: 0 });
});
test('angles, sweeps and losses change to the present units', () => {
  const d = parseDocument(fixture); d.excitation.incidenceAngleRad = Math.PI / 6; d.materials[1].model.epsilon = { re: 3, im: 4 }; d.study = { kind: 'wavelength-sweep', startNm: 500, endNm: 700, samples: 1001 };
  const { doc, sweep } = fromOld(serializeDocument(d)); expect(doc.structure.theta).toBeCloseTo(30, 9); expect(doc.structure.materials[1].model).toEqual({ kind: 'constant', n: 2, k: 1 });
  expect(sweepPoints(sweep).length).toBe(201); expect(sweepPoints(sweep).at(-1)).toBeCloseTo(700, 6);
});
test('oscillators keep their permittivity when rad/s turn into eV', () => {
  const d = materialPreset(), old = d.materials.find(m => m.model.kind === 'oscillator'); old.model.terms.push({ ...old.model.terms[0], id: 'second', omega0: 4e15, strength: 2e30, enabled: false });
  const { doc, material } = fromOld(serializeDocument(d)), m = doc.structure.materials.find(v => v.id === material).model; expect(m.terms[1].off).toBe(true); expect(active(m).terms.length).toBe(1);
  for (const omega of [1e15, 3e15, 5e15]) { const w = omega * 6.582119569e-16, want = oscillatorEpsilon(old.model, omega); let re = m.epsilonInfinity, im = 0; for (const t of active(m).terms) { const a = t.omega0 ** 2 - w * w, b = t.gamma * w, q = a * a + b * b; re += t.strength * a / q; im += t.strength * b / q; } expect(re).toBeCloseTo(want.re, 8); expect(im).toBeCloseTo(want.im, 8); }
  const used = { ...doc.structure, substrate: material }; expect(toScene(used).materials[material].terms.length).toBe(1); expect(EV_NM).toBeGreaterThan(0);
});
test('broken files say what is wrong', () => { expect(() => readFile('no')).toThrow('JSON'); expect(() => readFile('{}')).toThrow('workbench structure'); expect(() => readFile('{"version":1,"material":{"id":"a","name":"b"}}')).toThrow('material'); const d = JSON.parse(fixture); d.schemaVersion = 2; expect(() => readFile(JSON.stringify(d))).toThrow('version'); });
test('one material can be read from a file', () => { const m = { id: 'a', name: 'Mine', color: '#fff', model: { kind: 'constant', n: 2, k: 0 } }; expect(readFile(JSON.stringify({ version: 1, material: m })).one).toEqual(m); expect(readFile(JSON.stringify(JSON.parse(fixture).materials[1])).one.model.n).toBe(1.5); });
test('a page keeps its draft and still finds an old one', () => {
  const { doc } = fromOld(fixture), s = store({ 'flooper:optics:v1:interface': fixture }); expect(readDraft('interface', s).structure.name).toBe('Uniform layer fixture'); expect(readDraft('other', s)).toBeNull();
  const next = { ...doc, structure: { ...doc.structure, name: 'Changed' } }; expect(saveDraft('interface', next, s)).toBe(true); expect(readDraft('interface', s).structure.name).toBe('Changed'); expect(readDraft('interface', blocked)).toBeNull(); expect(saveDraft('interface', next, blocked)).toBe(false);
});
test('named materials are kept, replaced and forgotten, old ones too', () => {
  const s = store({ 'optics-user-material-names': '["Old gold","Broken"]', 'optics-user-material:Old gold': serializeDocument(materialPreset()), 'optics-user-material:Broken': 'x' }), m = { id: 'q', name: 'Mine', color: '#fff', model: { kind: 'constant', n: 2, k: 0 } };
  saveMaterial(m, s); saveMaterial({ ...m, model: { ...m.model, n: 3 } }, s); expect(savedMaterials(s).map(v => v.name)).toEqual(['Mine', 'Old gold']); expect(savedMaterials(s)[0].model.n).toBe(3);
  forgetMaterial('Old gold', s); expect(savedMaterials(s).map(v => v.name)).toEqual(['Mine']); expect(savedMaterials(blocked)).toEqual([]); expect(saveMaterial(m, blocked)).toBe(false);
});
test('a sweep narrows around the present value and widens again', () => {
  const s = { ...fromOld(fixture).doc.structure, wavelength: 633.4 }, p = parameters(s)[0]; let r = defaultSweep(s);
  for (let i = 0; i < 9; i++) { r = zoomSweep(r, p, 0.2); expect(sweepProblem(r, p)).toBeNull(); expect(sweepPoints(r).some(v => Math.abs(v - 633.4) < 1e-6)).toBe(true); } expect(r.to - r.from).toBeLessThan(0.05);
  for (let i = 0; i < 9; i++) { r = zoomSweep(r, p, 5); expect(sweepProblem(r, p)).toBeNull(); } expect(r.from).toBeGreaterThanOrEqual(1);
});

test('rooms and fields in time never replace each other', () => {
  const s = store(), fields = blankSpace('loop'), rooms = blankRooms(); saveLast(fields, s); saveLast(rooms, s);
  expect(s().getItem(KIND)).toBe('rooms'); expect(readLast('rooms', s)).toEqual(rooms); expect(readLast('space', s)).toEqual(fields); saveLast(fields, s); expect(s().getItem(KIND)).toBe('space'); expect(readLast('rooms', s)).toEqual(rooms);
  expect(readLast('light', s)).toBe(null); expect(readLast(null, s)).toBe(null); expect(readLast('rooms', store({ 'optics-workbench-rooms-1': '{"kind":"rooms"' }))).toBe(null); expect(readLast('rooms', blocked)).toBe(null); saveLast(rooms, blocked);
});
