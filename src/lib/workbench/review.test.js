import { describe, expect, test } from 'bun:test';
import { absorbed } from './devices';
import { setDiameter } from './edit';
import { air, constant, deviation, layer, parseDoc, shape } from './model';
import { exampleDoc, EXAMPLES } from './published';
import { defaultSweep, parameters, sweepPoints, sweepProblem } from './sweep';

const glass = constant('glass', 'Glass', 1.5);
const solid = (shapes, over = {}) => ({ name: 'x', kind: 'crossed', period: 600, periodY: 600, latticeAngle: 90, phi: 0, psi: 0, wavelength: 600, theta: 0, polarization: 'TE', superstrate: 'air', substrate: 'air', materials: [air, glass], layers: [layer(200, 'glass', shapes)], ...over });
const disc = over => shape('air', 200, { plan: 'ellipse', depth: 200, topDepth: 200, ...over });

describe('mistakes found in the review', () => {
  test('light that enters an absorbing substrate counts as absorbed', () => {
    const o = { reflected: 0.3, transmitted: 0.6, orders: [], notes: [] }; expect(absorbed(o)).toBeCloseTo(0.1, 12);
    expect(absorbed({ ...o, notes: ['The substrate absorbs, so transmission is taken at its surface.'] })).toBeCloseTo(0.7, 12);
  });
  test('a sweep of the height stays inside a layer that cannot grow', () => {
    const s = solid([disc({ height: 190, bottom: 0 })]), id = `h:${s.layers[0].shapes[0].id}`, r = defaultSweep(s, id), p = parameters(s).find(v => v.id === id);
    expect(r.to).toBeLessThan(200); expect(sweepProblem({ ...r, to: 270 }, p)).not.toBeNull();
    for (const x of sweepPoints(r)) { const t = p.set(s, x), q = parameters(t).find(v => v.id === id); expect(q?.get).toBeCloseTo(x, 2); }
  });
  test('a new diameter keeps the wall vertical', () => { const s = solid([disc()]), q = setDiameter(s, s.layers[0].shapes[0].id, 133.333).layers[0].shapes[0]; expect(q.topWidth).toBe(q.width); });
  test('cross sections are compared in every part', () => {
    const o = (scattering, absorption) => ({ orders: [], notes: [], scattering: { scattering, absorption, extinction: scattering + absorption, up: [], down: [] } });
    expect(deviation(o(100, 42), o(100, 10), 'finite')).toBeCloseTo(3.2, 9); expect(deviation(o(100, 1e-9), o(100, 0), 'finite')).toBeLessThan(1e-8);
  });
  test('a file with a missing part is refused with a reason', () => {
    const doc = exampleDoc(EXAMPLES[0]), change = f => { const d = JSON.parse(JSON.stringify(doc)); f(d.structure); return JSON.stringify(d); };
    expect(parseDoc(change(s => { delete s.name; })).structure.name).toBe('Structure from a file');
    for (const f of [s => { s.materials[0].model = { kind: 'constant' }; }, s => { s.materials[0].model = { kind: 'oscillator', epsilonInfinity: 1 }; }, s => { s.materials[0].model = { kind: 'tabulated-nk' }; }, s => { s.polarization = 'x'; }, s => { delete s.substrate; }, s => { delete s.layers[0].material; }]) expect(() => parseDoc(change(f))).toThrow(/file/);
  });
});
