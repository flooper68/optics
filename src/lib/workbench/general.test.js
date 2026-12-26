import { describe, expect } from 'bun:test';
import { test } from '../../testing/regression';
import { readFileSync } from 'node:fs';
import { initSync, solve as core } from '../../wasm/optics_core.js';
import { candidates, conclude, groupOf, ladder, solveGenerally, spread, traits } from './general';
import { getMethod } from './methods';
import { layer, pick, shape, toScene } from './model';
import { EXAMPLES } from './published';

initSync({ module: readFileSync(new URL('../../wasm/optics_core_bg.wasm', import.meta.url)) });
const example = id => structuredClone(EXAMPLES.find(e => e.id === id).structure);
const run = (s, method, settings) => { const start = performance.now(), o = core(JSON.stringify({ scene: toScene(s), method, settings })), v = JSON.parse(o.json); o.free(); if (v.error) throw new Error(v.error); return { outcome: v.ok, ms: performance.now() - start }; };
const real = (s, without = []) => async (method, settings) => { await new Promise(r => setTimeout(r)); if (without.includes(method)) throw new Error('Left out'); return run(s, method, settings); };
const line = (a, id) => a.lines.find(l => l.id === id);

/** A pretend method: total reflection as a function of the rung. */
const s = example('rods'), sample = run(s, 'li', ladder(getMethod('li', s.kind), s)[0]).outcome, fake = (R, notes = []) => ({ ...sample, reflected: R, transmitted: 1 - R, notes });
const pretend = table => { const at = {}; return async method => { await new Promise(r => setTimeout(r)); const f = table[method]; if (!f) throw new Error('Cannot'); at[method] = (at[method] ?? -1) + 1; const v = f(at[method]); return { outcome: { ...(typeof v === 'number' ? fake(v) : v), unknowns: 100 * (at[method] + 1) }, ms: 1 }; }; };
// The orders of the sample stay the same, so only the totals of the pretend results differ.
const ask = (table, goal = 0.01, time = 20000) => solveGenerally(s, goal, time, pretend(table), () => {});

describe('general solver: the rules', () => {
  test('two methods of different kinds confirm each other', async () => {
    const a = await ask({ li: i => 0.5 + 0.1 / 8 ** i, fem: i => 0.502 - 0.05 / 8 ** i });
    expect(a.state).toBe('confirmed'); expect(groupOf(a.best)).not.toBe(groupOf(a.second)); expect(a.apart).toBeLessThan(0.01); expect(Math.abs(line(a, 'R').value - 0.501)).toBeLessThanOrEqual(line(a, 'R').error);
  });
  test('two settled methods that disagree are not a confirmation, and the error covers both', async () => {
    const a = await ask({ li: () => 0.5, fem: () => 0.6 }); expect(a.state).toBe('open'); expect(line(a, 'R').error).toBeGreaterThanOrEqual(0.0999);
  });
  test('a third method decides nothing by itself, but the pair that agrees is chosen', async () => {
    const a = conclude([['li', 0.5], ['fem', 0.6], ['fdfd', 0.601]].map(([method, R]) => ({ method, state: 'settled', rungs: [0, 1, 2].map(() => ({ settings: {}, outcome: fake(R), ms: 1, spread: 0 })) })), s, 0.01, 1);
    expect([a.best, a.second].sort()).toEqual(['fdfd', 'fem']);
  });
  test('the only settled method leads, even if two others happen to be closer to each other', () => {
    const at = (method, state, list) => ({ method, state, rungs: list.map(R => ({ settings: {}, outcome: fake(R), ms: 1, spread: null })) }), a = conclude([at('li', 'settled', [0.5, 0.5, 0.5]), at('fem', 'time', [0.7, 0.6]), at('fdfd', 'time', [0.9, 0.601])], s, 0.01, 1);
    expect(a.best).toBe('li'); expect(a.second).toBe('fem'); expect(a.state).toBe('alone'); expect(line(a, 'R').error).toBeCloseTo(0.2, 9);
  });
  test('methods with the same main error never confirm each other', async () => {
    const a = await ask({ li: () => 0.5, adaptive: () => 0.5 }); expect(a.state).toBe('alone'); expect(a.second).toBeNull();
  });
  test('a method that fails is replaced by the next kind', async () => { const a = await ask({ li: () => 0.5, fdfd: () => 0.501 }); expect(a.state).toBe('confirmed'); expect([a.best, a.second].includes('fdfd')).toBe(true); expect(a.ladders.find(l => l.method === 'fem').state).toBe('failed'); });
  test('two equal steps are not enough to settle', () => { expect(spread([fake(0.5), fake(0.5)], s)).toBeNull(); expect(spread([fake(0.7), fake(0.5), fake(0.5)], s)).toBeCloseTo(0.2, 10); });
  test('a result that breaks energy conservation never counts', async () => {
    const a = await ask({ li: () => 0.5, fem: () => fake(0.5, ['Energy is off by 3 %.']) }); expect(a.state).toBe('alone'); expect(spread([fake(0.5), fake(0.5), fake(0.5, ['Energy is off by 3 %.'])], s)).toBe(Infinity);
  });
  test('with one result there is no error to state yet', async () => {
    const a = conclude([{ method: 'li', state: 'climbing', rungs: [{ settings: {}, outcome: fake(0.5), ms: 1, spread: null }] }], s, 0.01, 1); expect(line(a, 'R').error).toBeNull(); expect(a.state).toBe('open');
  });
  test('the same calculation three times is not a settled method', async () => {
    const same = async m => { await new Promise(r => setTimeout(r)); if (!['li', 'fem'].includes(m)) throw new Error('Cannot'); return { outcome: { ...fake(0.5), unknowns: 200, notes: m === 'fem' ? ['The grid was coarsened 1.4 times to limit memory and time.'] : [] }, ms: 1 }; };
    const a = await solveGenerally(s, 0.01, 20000, same, () => {}); expect(a.state).toBe('open'); expect(a.ladders.filter(l => l.state === 'settled')).toEqual([]); for (const l of a.ladders.filter(l => l.rungs.length)) { expect(l.rungs.length).toBe(1); expect(l.state).toBe('top'); } expect(a.ladders.find(l => l.method === 'fem').reason).toContain('too large');
  });
  test('a grid held at its size limit does not settle, even if its margins still grow', async () => {
    const at = {}, held = async m => { await new Promise(r => setTimeout(r)); if (m !== 'fdfd') throw new Error('Cannot'); const i = at[m] = (at[m] ?? -1) + 1; return { outcome: { ...fake(i ? 0.114 + 0.0001 * i : 0.3, i ? ['The grid was coarsened to 2.8 nm per cell to stay within memory limits.'] : []), unknowns: 64000 + 2000 * i }, ms: 1 }; };
    const a = await solveGenerally(s, 0.01, 20000, held, () => {}), l = a.ladders.find(v => v.method === 'fdfd'); expect(l.rungs.length).toBe(2); expect(l.state).toBe('top'); expect(l.reason).toContain('too large'); expect(a.state).toBe('open');
  });
  test('short waves on rods: the limited grid alone states no small error', async () => {
    const q = { ...example('rods'), wavelength: 102 }, a = await solveGenerally(q, 0.01, 60000, async (m, v) => { await new Promise(r => setTimeout(r)); if (m !== 'fdfd') throw new Error('Left out'); return run(q, m, v); }, () => {}); expect(a.state).toBe('open');
  }, 100000);
  test('it stops at the time limit and says so', async () => {
    const slow = async (m, q, signal) => { await new Promise((r, no) => { const t = setTimeout(r, 40); signal.addEventListener('abort', () => { clearTimeout(t); no(new Error('stop')); }); }); return { outcome: fake(Math.random()), ms: 40 }; };
    const start = performance.now(), a = await solveGenerally(s, 1e-9, 300, slow, () => {}); expect(performance.now() - start).toBeLessThan(5000); expect(a.state).toBe('open'); expect(a.ladders.some(l => l.state === 'time')).toBe(true);
  });
  test('a stop by the person gives no answer', async () => { const c = new AbortController(), p = solveGenerally(s, 1e-9, 5000, pretend({ li: i => i, fem: i => -i }), () => c.abort(), c.signal); expect(await p).toBeNull(); });
});

describe('general solver: the choice of methods', () => {
  test('every example has two kinds of methods to try, or an exact one', () => { for (const e of EXAMPLES) { const c = candidates(e.structure); expect(c.length, e.id).toBeGreaterThan(0); expect(traits(e.structure).flat || new Set(c.map(groupOf)).size > 1, e.id).toBe(true); } });
  test('every rung is finer than the one before in every setting it changes', () => { for (const e of EXAMPLES) for (const id of candidates(e.structure)) { const l = ladder(getMethod(id, e.structure.kind), e.structure); for (let i = 1; i < l.length; i++) for (const k of Object.keys(l[i])) if (typeof l[i][k] === 'number') expect(l[i][k], `${e.id} ${id} ${k}`).toBeGreaterThanOrEqual(l[i - 1][k]); } });
});

describe('general solver: the true value lies within the error', () => {
  const LONG = 400000;
  /** `truth` comes from a method or settings that the solver did not use. */
  const check = async (s, truth, ids, goal, without = []) => { const a = await solveGenerally(s, goal, 120000, real(s, without), () => {}); expect(a.state).toBe('confirmed'); for (const id of ids) { const l = line(a, id), v = pick(truth, id); expect(l.error, id).toBeGreaterThan(0); expect(Math.abs(l.value - v), `${id}: ${l.value} ± ${l.error}, true ${v}`).toBeLessThanOrEqual(l.error); } return a; };
  test('a sphere, checked against its series', async () => { const s = example('sphere'); const a = await check(s, run(s, 'multipole', {}).outcome, ['sca', 'ext'], 0.02, ['multipole', 'aperiodic', 'volume', 'fdfd']); expect(a.apart).toBeLessThan(0.01); }, LONG);
  test('a cylinder, checked against its series', async () => { const s = example('cylinder'); await check(s, run(s, 'multipole', {}).outcome, ['sca', 'ext'], 0.01, ['multipole']); }, LONG);
  test('rods, checked against 50 harmonics and fine slices', async () => { const s = example('rods'); await check(s, run(s, 'li', { ...ladder(getMethod('li', s.kind), s).at(-1), harmonics: 50, slices: 240 }).outcome, ['R', 'T'], 0.003); }, LONG);
  test('above an absorbing metal only reflection is stated, because the light inside it depends on the depth', async () => { const s = example('sine'), a = await check(s, run(s, 'chandezon', ladder(getMethod('chandezon', s.kind), s).at(-1)).outcome, ['R'], 0.02, ['chandezon']); expect(a.lossy).toBe(true); expect(a.lines.every(l => l.id === 'R' || l.id.startsWith('r:'))).toBe(true); }, LONG);
  test('a silver grating, checked against 50 harmonics and fine slices', async () => { const s = example('silver'), q = ladder(getMethod('differential', s.kind), s).find(v => v.harmonics === 50); await check(s, run(s, 'differential', q).outcome, ['R'], 0.003); }, LONG);
  test('flat layers are exact, and the elements agree', async () => { const s = example('germanium'), a = await solveGenerally(s, 0.01, 60000, real(s), () => {}); expect(a.state).toBe('exact'); expect(line(a, 'R').error).toBe(0); expect(a.apart).toBeLessThan(0.01); }, LONG);
  test('grid modes that round several settings to one grid do not settle on it', async () => {
    const s = example('checker'); Object.assign(s, { period: 1000, periodY: 1000, wavelength: 1100, theta: 0, layers: [layer(500, s.superstrate, [[-250, -250], [250, 250]].map(([x, y]) => shape('hi', 300, { x, y, depth: 300, topDepth: 300 })))], materials: [...s.materials, { id: 'hi', name: 'Hi', color: '#888', model: { kind: 'constant', n: 3.4, k: 0 } }] });
    const a = await solveGenerally(s, 0.01, 60000, real(s, ['fem', 'fdfd', 'normal', 'differential', 'adaptive']), () => {}), eme = a.ladders.find(l => l.method === 'eme'); const sizes = eme.rungs.map(r => r.outcome.unknowns); expect(new Set(sizes).size).toBe(sizes.length); expect(a.state).not.toBe('confirmed'); expect(eme.state).not.toBe('settled');
  }, LONG);
  test('two spheres above each other share no centre, so they are not exact either', async () => {
    const s = example('dimer'), q = s.layers[0].shapes[0]; s.layers = [{ ...s.layers[0], thickness: 165, shapes: [{ ...q, x: 0, y: 0, height: 80, bottom: 0 }, { ...q, id: 'up', x: 0, y: 0, height: 80, bottom: 85 }] }];
    const a = await solveGenerally(s, 0.01, 60000, real(s, ['boundary', 'aperiodic', 'fem', 'volume', 'fdfd']), () => {}); expect(a.state).toBe('alone'); expect(line(a, 'ext').error).toBeNull();
  }, LONG);
  test('two close spheres are not called exact, because their series is cut off', async () => { const s = example('dimer'), a = await solveGenerally(s, 0.02, 60000, real(s, ['aperiodic', 'fem', 'volume', 'fdfd']), () => {}); expect(a.state).not.toBe('exact'); expect(a.second).toBe('boundary'); expect(line(a, 'sca').error).toBeGreaterThan(0); }, LONG);
});
