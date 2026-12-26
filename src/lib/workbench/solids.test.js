import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import * as core from '../../wasm/optics_core.js';
import { ends, isSolid, parseDoc, pick, problems, toScene } from './model';
import { METHODS, blocker, getMethod, methodsFor, most, settingsFor } from './methods';
import { FORMS, addForm, duplicateSelected, extent, findShape, isSphere, moveShape, placeForm, planAt, pull, sections, setDiameter, setEnds, shapeKind, shapeName, spread, totalHeight, updateShape } from './edit';
import { EXAMPLES, blankDoc, exampleDoc, matchExample } from './published';
import { SOLID, fillers, rounded, volumeRequest } from './solid';

core.initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const run = (s, method, custom = {}) => { const r = core.solve(JSON.stringify({ scene: toScene(s), method, settings: settingsFor(getMethod(method, s.kind), s.kind, custom) })), o = JSON.parse(r.json); r.free(); return o; };
const body = () => blankDoc('body').structure, only = s => s.layers.flatMap(l => l.shapes)[0], sel = (s, q = only(s)) => ({ type: 'shape', layer: s.layers.find(l => l.shapes.includes(q)).id, shape: q.id });
/** Heights of a shape above the substrate: lower and upper end. */
const span = (s, id) => { let low = 0; for (const l of [...s.layers].reverse()) { const q = l.shapes.find(v => v.id === id); if (q) { const [a, b] = ends(q, l.thickness); return [low + l.thickness - b, low + l.thickness - a]; } low += l.thickness; } };

describe('solids', () => {
  test('all 17 methods work on some structure in three dimensions', () => { expect(METHODS.length).toBe(17); for (const m of METHODS) expect(m.kinds.some(isSolid)).toBe(true); });
  test('every form can be added, is named after itself and gives a valid structure', () => {
    for (const kind of ['body', 'crossed']) for (const f of FORMS) { const s = blankDoc(kind).structure, a = addForm(s, sel(s), f.id), q = findShape(a.structure, a.selection).shape; expect(problems(a.structure)).toEqual([]); expect(shapeKind(a.structure, q)).toBe(f.name); expect(shapeName(a.structure, q.id)).toContain(f.name); }
  });
  test('a new solid does not touch the one beside it', () => { const s = body(), a = addForm(s, sel(s), 'cylinder'), [q, p] = a.structure.layers[0].shapes; expect(spread(q, 0)[1] <= spread(p, 0)[0] || spread(p, 0)[1] <= spread(q, 0)[0] || spread(q, 1)[1] <= spread(p, 1)[0] || spread(p, 1)[1] <= spread(q, 1)[0]).toBe(true); });
  test('pulling one side leaves the opposite side in place, also when turned', () => {
    for (const turn of [0, 30]) for (const face of ['x+', 'x-', 'y+', 'y-']) { const s = updateShape(body(), only(body()).id, {}), t = updateShape(s, only(s).id, { turn: turn || undefined, topWidth: 150 }), q = only(t), n = only(pull(t, q.id, face, 60)), a = turn * Math.PI / 180, x = face[0] === 'x', sign = face[1] === '+' ? -1 : 1, axis = x ? [Math.cos(a), Math.sin(a)] : [-Math.sin(a), Math.cos(a)], side = v => (v.x + sign * axis[0] * (x ? v.width : v.depth) / 2) * axis[0] + (v.y + sign * axis[1] * (x ? v.width : v.depth) / 2) * axis[1]; expect(side(n)).toBeCloseTo(side(q), 2); expect(x ? n.width : n.depth).toBeCloseTo((x ? q.width : q.depth) + 60, 2); if (x) expect(n.topWidth / n.width).toBeCloseTo(q.topWidth / q.width, 4); }
  });
  test('pulling the top or bottom moves only that end', () => { const s = body(), id = only(s).id, [low, high] = span(s, id); expect(span(pull(s, id, 'z+', 40), id)).toEqual([low, high + 40]); const up = moveShape(s, id, 0, 0, 100); expect(span(up, id)).toEqual([low + 100, high + 100]); expect(span(pull(up, id, 'z-', 30), id)).toEqual([low + 70, high + 100]); expect(problems(up)).toEqual([]); });
  test('lifting one of two solids leaves the other alone', () => { const s = body(), a = addForm(s, sel(s), 'sphere'), first = only(s).id, second = a.selection.shape, before = span(a.structure, first), t = moveShape(a.structure, second, 0, 0, 220); expect(span(t, first)).toEqual(before); expect(span(t, second)[0]).toBe(span(a.structure, second)[0] + 220); const back = moveShape(t, second, 0, 0, -220); expect(span(back, first)).toEqual(before); expect(totalHeight(back)).toBe(totalHeight(a.structure)); });
  test('solids stay above a different substrate', () => { const s = body(), id = only(s).id; expect(span(moveShape(s, id, 0, 0, -50), id)[0]).toBe(0); });
  test('a solid can be put on top of another, on a film and beside the drawing', () => {
    const s = body(), high = totalHeight(s), on = placeForm(s, sel(s), 'box', 10, 20, high), q = findShape(on.structure, on.selection).shape; expect(span(on.structure, q.id)[0]).toBe(high); expect([q.x, q.y]).toEqual([10, 20]); expect(problems(on.structure)).toEqual([]);
    const film = { ...s, layers: [{ id: 'film', thickness: 80, material: s.materials.at(-1).id, shapes: [] }] }, up = placeForm(film, { type: 'cell' }, 'cylinder', 0, 0, 80); expect(up.structure.layers.length).toBe(2); expect(span(up.structure, up.selection.shape)[0]).toBe(80); expect(problems(up.structure)).toEqual([]);
    const empty = placeForm({ ...s, layers: [] }, { type: 'cell' }, 'sphere', 0, 0, 0); expect(problems(empty.structure)).toEqual([]);
  });
  test('the window grows around a moved object and never shrinks', () => { const s = body(), id = only(s).id, t = moveShape(s, id, 900, 0); expect(t.period / 2).toBeGreaterThan(extent(only(t))[1]); expect(moveShape(t, id, -900, 0).period).toBe(t.period); expect(moveShape(blankDoc('crossed').structure, 'none', 900, 0).period).toBe(700); });
  test('a sphere keeps its shape when its diameter changes', () => { const s = exampleDoc('ball').structure, t = setDiameter(s, only(s).id, 400), l = t.layers[0]; expect(isSphere(l.shapes[0], l.thickness)).toBe(true); expect(only(t).depth).toBe(400); const two = exampleDoc('dimer').structure, u = setDiameter(two, only(two).id, 60), m = u.layers[0]; expect(m.shapes.every(q => isSphere(q, m.thickness))).toBe(true); });
  test('height and lower end can be typed', () => { const s = body(), id = only(s).id, t = setEnds(setEnds(s, id, { height: 120 }), id, { bottom: 75 }); expect(span(t, id)).toEqual([75, 195]); });
  test('plans have the size they claim', () => { for (const plan of ['rectangle', 'ellipse', 'diamond', 'hexagon', 'triangle']) { const p = planAt({ ...only(body()), plan, width: 200, topWidth: 200, depth: 100, topDepth: 100 }, 1); expect(Math.max(...p.map(v => v[0])) - Math.min(...p.map(v => v[0]))).toBeCloseTo(200, 6); expect(Math.max(...p.map(v => v[1])) - Math.min(...p.map(v => v[1]))).toBeCloseTo(100, 6); } });
  test('a cut through a turned block has the right width', () => { const s = updateShape(body(), only(body()).id, {}), t = updateShape(s, only(s).id, { turn: 45 }), q = only(t), [part] = sections(t, q, t.layers[0].thickness, 0), xs = part.map(p => p[0]); expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(q.width * Math.SQRT2, 1); expect(sections(t, q, 300, 5000)).toEqual([]); });
  test('saving and opening keeps every property of a solid', () => { let d = blankDoc('body'); d = { ...d, structure: moveShape(updateShape(d.structure, only(d.structure).id, { turn: 20, plan: 'hexagon' }), only(d.structure).id, 5, 6, 70) }; expect(parseDoc(JSON.stringify(d)).structure).toEqual(d.structure); });
  test('a duplicate gets its own id and room', () => { const s = body(), d = duplicateSelected(s, sel(s)); expect(d.structure.layers[0].shapes.length).toBe(2); expect(problems(d.structure)).toEqual([]); });
  test('turning or lifting an example makes it a different structure', () => { const s = exampleDoc('cube').structure; expect(matchExample(s)?.id).toBe('cube'); expect(matchExample(updateShape(s, only(s).id, { turn: 10 }))).toBeFalsy(); });
});

describe('methods in three dimensions', () => {
  test('settings stay inside what the memory of a browser allows', () => { for (const kind of ['crossed', 'body']) for (const m of methodsFor(kind)) if (m.uses.includes('harmonics')) expect(settingsFor(m, kind, { harmonics: 60 }).harmonics).toBeLessThanOrEqual(10); expect(most(getMethod('chandezon'), 'crossed', 'harmonics')).toBe(6); expect(getMethod('eme', 'crossed').uses).toContain('harmonics'); expect(getMethod('eme', 'grating').uses).toEqual(getMethod('eme').uses); });
  // FDTD needs several seconds here; the core has its own test for it. The laser and the micropillar are for the Modes panel: as objects in a beam they are too large, and the core says so.
  for (const e of EXAMPLES.filter(v => isSolid(v.structure.kind) && !['vcsel', 'pillar'].includes(v.id))) test(`${e.title}: its methods run and can give a field in space`, () => {
    const s = e.structure; for (const m of s.kind === 'body' ? e.runs.map(id => getMethod(id, s.kind)) : methodsFor(s.kind)) { if (m.slow || blocker(m, s)) continue; const o = run(s, m.id, m.uses.includes('harmonics') ? { harmonics: 3, slices: 4 } : { resolution: 6 }); expect(o.error).toBeUndefined(); expect(Number.isFinite(pick(o.ok, s.kind === 'body' ? 'sca' : 'T'))).toBe(true); }
    const used = fillers(s, e.runs.map(method => ({ method, slot: 0, settings: {} }))); expect(used.length).toBeGreaterThan(0); const r = volumeRequest(s, used, SOLID, used[0].method); expect(r.method).toBe(used[0].method); expect(r.average).toBeUndefined();
  }, 240000);
  test('a sphere resting on glass blocks the methods that need one medium', () => { const s = exampleDoc('ball').structure, t = { ...s, substrate: 'glass' }; for (const id of ['multipole', 'boundary', 'volume']) { expect(blocker(getMethod(id), s)).toBeNull(); expect(blocker(getMethod(id), t)).not.toBeNull(); } expect(blocker(getMethod('fem'), t)).toBeNull(); });
  test('on a slanted lattice the editor and the core refuse the same methods', () => { const s = { ...blankDoc('crossed').structure, latticeAngle: 60 }; for (const m of methodsFor('crossed')) if (m.id !== 'fdtd') expect(`${m.id}: ${!run(s, m.id, { harmonics: 2, slices: 2 }).error}`).toBe(`${m.id}: ${!blocker(m, s)}`); });
  for (const kind of ['body', 'crossed']) test(`what a method refuses in the core, the editor refuses first: ${kind}`, () => {
    for (const f of FORMS) { const s = blankDoc(kind).structure, a = addForm({ ...s, layers: s.layers.map(l => ({ ...l, shapes: [] })) }, { type: 'cell' }, f.id).structure; for (const m of methodsFor(kind)) { if (m.slow || blocker(m, a) || m.id === 'aperiodic' && !['box', 'sphere', 'pyramid'].includes(f.id)) continue; const o = run(a, m.id, m.uses.includes('harmonics') ? { harmonics: 2, slices: 1 } : { resolution: 6 }); expect(`${kind} ${f.id} ${m.id}: ${o.error ?? 'ok'}`).toBe(`${kind} ${f.id} ${m.id}: ok`); } }
  }, 240000);
});
test('the shape of the scattered light is closed and goes through every calculated direction', () => {
  const o = run(exampleDoc('ball').structure, 'multipole').ok.scattering, f = rounded(o), n = f.around, down = o.down.find(c => c[0] === 0)[1], up = o.up.find(c => c[0] === 0)[1];
  expect([f.polar[0], f.polar.at(-1), f.values.length]).toEqual([0, 180, f.polar.length * n]); for (let j = 0; j < n; j++) { expect(f.values[j]).toBeCloseTo(down, 3); expect(f.values.at(-1 - j)).toBeCloseTo(up, 3); }
  // The power through the whole shape is still the scattering cross section.
  let total = 0; f.polar.forEach((p, i) => { for (let j = 0; j < n; j++) total += f.values[i * n + j] * Math.sin(p * Math.PI / 180); }); total *= 2 * Math.PI / n * Math.PI / (f.polar.length - 1); expect(Math.abs(total / o.scattering - 1)).toBeLessThan(0.02);
  expect(rounded({ ...o, sphere: undefined })).toBeNull();
});
