import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { initSync, solve, bands, index } from '../../wasm/optics_core.js';
import { deviation, outline, parseDoc, parseTable, pick, problems, quantities, toScene } from './model';
import { METHODS, blocker, getMethod, methodsFor, settingsFor } from './methods';
import { addShape, assignMaterial, drawShape, duplicateSelected, insertLayer, removeSelected, resize, sections, totalHeight } from './edit';
import { coarseFirst, defaultSweep, gap, outside, parameters, sweepCsv, sweepPoints, sweepProblem, verdict } from './sweep';
import { FIT, frame, limitView, rulerMarks, sample, zoomAt } from './view';
import { EXAMPLES, blankDoc, exampleDoc, matchExample, printedAs } from './published';
import library from '../../data/optics-material-library.json';
import { sources } from '../../data/sources';

const root = new URL('../../../', import.meta.url).pathname;
initSync({ module: readFileSync(`${root}src/wasm/optics_core_bg.wasm`) });
const run = (structure, method, custom = {}) => { const m = getMethod(method); const s = solve(JSON.stringify({ scene: toScene(structure), method, settings: settingsFor(m, structure.kind, custom) })); const r = JSON.parse(s.json); s.free(); return r; };

test('the committed WASM was built from the committed Rust sources', () => {
  const hash = createHash('sha256'); for (const f of ['Cargo.toml', 'Cargo.lock', ...['src', 'src/sim'].flatMap(d => readdirSync(`${root}core/${d}`).filter(f => f.endsWith('.rs')).map(f => `${d}/${f}`)).sort()]) hash.update(readFileSync(`${root}core/${f}`));
  expect(readFileSync(`${root}src/wasm/source.sha256`, 'utf8').trim()).toBe(hash.digest('hex'));
});
describe('examples', () => {
  for (const e of EXAMPLES) test(e.title, () => {
    expect(problems(e.structure)).toEqual([]); expect(matchExample(structuredClone(e.structure))?.id).toBe(e.id);
    for (const id of e.runs) expect(blocker(getMethod(id), e.structure)).toBeNull(); expect(e.runs).toContain(e.reference);
    if (e.published) expect(sources.some(s => s.id === e.published.source)).toBe(true);
    // Devices have their own tests, since one calculation does not give their figures.
    if (e.published?.derive) return;
    const r = run(e.structure, e.reference); expect(r.error).toBeUndefined();
    for (const v of e.published?.values ?? []) { if (v.polarization && v.polarization !== e.structure.polarization) continue; expect(Math.abs(printedAs(r.ok, v) - v.value)).toBeLessThan(0.012); }
  }, 20000);
  test('an edited structure no longer claims published values', () => { const d = exampleDoc('rods'); d.structure.layers[0].shapes[0].width = 590; expect(matchExample(d.structure)).toBeNull(); });
});
describe('methods', () => {
  test('every method runs or explains itself on every kind it lists', () => {
    for (const kind of ['grating', 'finite', 'crossed']) for (const m of methodsFor(kind)) {
      if (m.slow) continue; const { structure } = blankDoc(kind); const r = run(structure, m.id, { harmonics: kind === 'crossed' ? 2 : 10, slices: 4, resolution: 12 });
      if (blocker(m, structure)) expect(r.error, m.id).toBeString(); else expect(r.ok, `${m.id}: ${r.error}`).toBeDefined();
    }
  }, 30000);
  test('sources exist', () => { for (const m of METHODS) for (const id of m.sources) expect(sources.some(s => s.id === id), id).toBe(true); });
  test('two independent methods agree on the rods', () => { const s = exampleDoc('rods').structure; const a = run(s, 'differential'), b = run(s, 'fem', { resolution: 40 }); expect(deviation(a.ok, b.ok, 'grating')).toBeLessThan(2e-3); });
});
test('an absorbing substrate is compared on reflection only', () => { const s = exampleDoc('sine').structure; expect(deviation(run(s, 'chandezon').ok, run(s, 'fem', { resolution: 16 }).ok, 'grating')).toBeLessThan(2e-3); }, 30000);
test('library materials reach the solver', () => {
  for (const m of library) { const { wavelengthMinNm: a, wavelengthMaxNm: b } = m.validity; const r = JSON.parse(index(JSON.stringify({ material: m.model, wavelengths: [a / 2, Math.min(b, Math.max(a, 600))] }))); expect(r.error, m.id).toBeUndefined(); expect(r.ok[1]).toHaveLength(2); if (m.model.kind === 'tabulated-nk') expect(r.ok[0]).toBeNull(); }
});
test('band gap of the rod lattice', () => { const r = JSON.parse(bands(JSON.stringify({ scene: toScene(exampleDoc('crystal').structure), settings: { harmonics: 4 }, count: 3, steps: 4 }))).ok; expect(Math.max(...r.tm.map(v => v[0]))).toBeCloseTo(0.2807, 3); expect(Math.min(...r.tm.map(v => v[1]))).toBeCloseTo(0.4174, 2); });
test('a formula is not used outside its measured range', () => { const s = exampleDoc('rods').structure; s.materials[1] = { ...s.materials[1], range: [210, 550] }; expect(problems(s)[0]).toContain('was measured from 210 to 550 nm'); });
describe('files', () => {
  test('round trip', () => { const d = exampleDoc('silver'); expect(parseDoc(JSON.stringify(d))).toEqual(d); });
  test('rejects other content', () => { expect(() => parseDoc('nope')).toThrow('not a JSON'); expect(() => parseDoc('{}')).toThrow('not a workbench'); });
  test('tables', () => { expect(parseTable('# nm n k\n600, 1.5\n500 1.6 0.1')).toEqual([[500, 1.6, 0.1], [600, 1.5, 0]]); expect(parseTable('0.5 2 0', 'um')[0][0]).toBe(500); expect(() => parseTable('500 1 -1')).toThrow('gain'); });
});
test('outlines stay inside the layer', () => { for (const e of EXAMPLES) for (const l of e.structure.layers) for (const q of l.shapes) for (const [x, z] of outline(q, l.thickness, e.structure.kind === 'crossed')) { expect(z).toBeGreaterThanOrEqual(0); expect(z).toBeLessThanOrEqual(l.thickness); /* A shape in the cell may reach over its edge; it then comes in from the other side. */ expect(Math.abs(q.x)).toBeLessThanOrEqual(e.structure.period / 2); expect(Math.abs(x - q.x)).toBeLessThanOrEqual(e.structure.period / 2 + 1e-6); } });
test('quantities list only what was found', () => { const r = run(exampleDoc('rods').structure, 'li').ok; expect(quantities('grating', [r]).map(q => q.id)).toEqual(['R', 'T', 'A', 'r:-1,0', 'r:0,0', 't:-1,0', 't:0,0']); });

describe('editing', () => {
  const rods = () => structuredClone(EXAMPLES.find(e => e.id === 'rods').structure), chosen = s => { const l = s.layers.find(v => v.shapes.length); return l ? { type: 'shape', layer: l.id, shape: l.shapes[0].id } : { type: 'layer', layer: s.layers[0].id }; };
  test('a new layer goes where it is asked and changes nothing else', () => { const s = rods(), { structure: n, selection } = insertLayer(s, 0, 70); expect(n.layers.length).toBe(s.layers.length + 1); expect(n.layers[0].id).toBe(selection.layer); expect(totalHeight(n)).toBe(totalHeight(s) + 70); expect(n.layers.slice(1)).toEqual(s.layers); expect(problems(n)).toEqual([]); });
  test('drawing, duplicating and deleting keep every id unique and every structure solvable', () => {
    for (const e of EXAMPLES) for (const tool of ['block', 'ellipse', ...(e.structure.kind === 'crossed' ? [] : ['sine'])]) { const a = addShape(e.structure, chosen(e.structure), tool), ids = a.structure.layers.flatMap(l => [l.id, ...l.shapes.map(q => q.id)]); expect(new Set(ids).size).toBe(ids.length); expect(a.selection.type).toBe('shape'); const d = duplicateSelected(a.structure, a.selection); expect(d.structure.layers.flatMap(l => l.shapes).length).toBeGreaterThan(a.structure.layers.flatMap(l => l.shapes).length); expect(removeSelected(a.structure, a.selection).structure.layers.flatMap(l => l.shapes).length).toBe(e.structure.layers.flatMap(l => l.shapes).length); }
  });
  test('a shape drawn above the structure gets a layer of its own', () => { const s = rods(), n = drawShape(s, { tool: 'block', x: 20, width: 120, side: 'above', thickness: 90 }).structure; expect(totalHeight(n)).toBe(totalHeight(s) + 90); expect(n.layers[0].shapes[0].x).toBe(20); expect(run(n, 'li').ok.reflected).toBeGreaterThan(0); });
  test('pulling the right edge leaves the left edge in place', () => { const s = rods(), sel = chosen(s), layer = s.layers.find(l => l.id === sel.layer), shape = layer.shapes[0], n = resize(s, { layer, shape }, 'e', shape.x + shape.width / 2 - 100, 0, v => v), q = n.layers.find(l => l.id === sel.layer).shapes[0]; expect(q.width).toBeCloseTo(shape.width - 100, 6); expect(q.x - q.width / 2).toBeCloseTo(shape.x - shape.width / 2, 6); });
  test('a material goes to the chosen part only', () => { const s = rods(), sel = chosen(s), n = assignMaterial(s, sel, s.superstrate); expect(n.layers.find(l => l.id === sel.layer).shapes[0].material).toBe(s.superstrate); expect(n.substrate).toBe(s.substrate); });
  test('outlines stay inside their layer', () => { for (const e of EXAMPLES) for (const l of e.structure.layers) for (const q of l.shapes) for (const part of sections(e.structure, q, l.thickness)) for (const [, z] of part) { expect(z).toBeGreaterThanOrEqual(-1e-6); expect(z).toBeLessThanOrEqual(l.thickness + 1e-6); } });
});
describe('sweep', () => {
  test('every parameter of every example reads back what was set, and its default sweep is valid', () => { for (const e of EXAMPLES) for (const p of parameters(e.structure)) { const r = defaultSweep(e.structure, p.id), xs = sweepPoints(r); expect(sweepProblem(r, p)).toBeNull(); expect(xs.length).toBeGreaterThan(4); expect(outside(r, p.get)).toBe(false); const v = xs[1], s = p.set(e.structure, v); expect(parameters(s).find(q => q.id === p.id).get).toBeCloseTo(v, 3); } });
  test('coarse points come first and each point comes once', () => { expect(coarseFirst(10)).toEqual([0, 4, 8, 2, 6, 1, 3, 5, 7, 9]); });
  test('the export has one row per point and method', () => { const s = blankDoc('grating').structure, p = parameters(s)[0], o = run(s, 'li').ok, rows = sweepCsv(p, 'grating', [{ name: 'Li, "fast"', xs: [500, 510], outcomes: [o, null] }]).trim().split('\n'); expect(rows.length).toBe(2); expect(rows[1].startsWith('500,"Li, ""fast""",')).toBe(true); });
  test('two methods that match are said to agree', () => { const s = EXAMPLES.find(e => e.id === 'rods').structure, a = run(s, 'li').ok, b = run(s, 'exponential').ok; expect(verdict('grating', { name: 'Li', outcome: a }, [{ name: 'Exponential', outcome: b }])).toBe('Exponential agrees with Li to better than 0.000001.'); });
  test('the verdict names the method that disagrees', () => { const s = EXAMPLES.find(e => e.id === 'rods').structure, a = run(s, 'fem').ok, b = run(s, 'li').ok, text = verdict('grating', { name: 'FEM', outcome: a }, [{ name: 'Li', outcome: b }, { name: 'Wrong', outcome: { ...b, reflected: 0, transmitted: 0, orders: b.orders.map(v => ({ ...v, r: 0, t: 0 })) } }]); expect(text).toContain('Wrong'); expect(gap(0)).toBe('0'); });
});
describe('view', () => {
  const s = EXAMPLES[0].structure;
  test('zooming keeps the point under the cursor in place', () => { const v = limitView(s, { zoom: 2, x: 0, z: 0 }), f = frame(s, 800, 500, v), n = zoomAt(s, f, v, 1.5, 420, 260), g = frame(s, 800, 500, n); expect(g.X(f.toX(420))).toBeCloseTo(420, 3); expect(g.Z(f.toZ(260))).toBeCloseTo(260, 3); });
  test('the fitted view shows the whole structure', () => { for (const e of EXAMPLES) { const f = frame(e.structure, 800, 500, FIT); expect(f.Z(0)).toBeGreaterThan(0); expect(f.Z(totalHeight(e.structure))).toBeLessThan(500); } });
  test('ruler marks are round and far enough apart', () => { const m = rulerMarks(-730, 910, 0.5); expect(m).toContain(0); expect((m[1] - m[0]) * 0.5).toBeGreaterThanOrEqual(56); });
  test('a repeated cell carries the phase of the light', () => { const p = { info: { nx: 1, nz: 1 }, data: new Float32Array([3, 4]) }; expect(sample(p, undefined, 'abs', 0)).toBeCloseTo(5, 5); expect(sample(p, undefined, 're', 0, Math.cos(Math.PI), Math.sin(Math.PI))).toBeCloseTo(-3, 5); expect(sample(p, p, 'abs', 0)).toBe(0); });
});
