import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INCOHERENT } from './rcwa-incoherent.ts';
import { thinLayerSpecs, describeIncoherentStructure, layoutStructure } from './rcwa-incoherent-structure.ts';

test('coating slices match the modeled ridge/valley geometry and physical depths', () => {
  const s = { ...DEFAULT_INCOHERENT, coatingThickness: 20 };
  const thin = thinLayerSpecs(s);
  assert.deepEqual(thin.map(l => l.thickness), [20, 510, 20]);
  assert.deepEqual(thin.map(l => [l.ridge, l.gap]), [
    [s.coatingMaterial, s.gapMaterial], [s.ridgeMaterial, s.gapMaterial], [s.ridgeMaterial, s.coatingMaterial],
  ]);
  const layers = describeIncoherentStructure(s);
  assert.deepEqual(layers.map(l => l.id), ['incident', 'ridge-coating', 'relief', 'valley-coating', 'spacer', 'exit']);
  assert.deepEqual(layers.map(l => [l.zStart, l.zEnd]), [[null, 0], [0, 20], [20, 530], [530, 550], [550, 50550], [50550, null]]);
});
test('capping placement moves the actual thick layer above the thin stack', () => {
  const layers = describeIncoherentStructure({ ...DEFAULT_INCOHERENT, placement: 'cap', coatingThickness: 20 });
  assert.deepEqual(layers.map(l => l.id), ['incident', 'spacer', 'ridge-coating', 'relief', 'valley-coating', 'exit']);
  assert.equal(layers[1].zEnd, 50000); assert.equal(layers[2].zStart, 50000); assert.equal(layers[4].zEnd, 50550);
});
test('empty slices and absent materials cannot be selected as physical volumes', () => {
  for (const fill of [0, 1]) {
    const layers = describeIncoherentStructure({ ...DEFAULT_INCOHERENT, fill, thickness: 20, coatingThickness: 20 });
    assert.ok(!layers.some(l => l.id === 'relief'));
    for (const l of layers.filter(l => l.kind === 'thin')) { assert.equal(l.regions.length, 1); assert.equal(l.regions[0].end - l.regions[0].start, 1); }
  }
  assert.deepEqual(describeIncoherentStructure({ ...DEFAULT_INCOHERENT, thickness: 0 }).map(l => l.id), ['incident', 'spacer', 'exit']);
});
test('physical mode uses one scale and visual expansion never changes physical metadata', () => {
  const s = { ...DEFAULT_INCOHERENT, coatingThickness: 20 }, layers = describeIncoherentStructure(s);
  const saved = JSON.stringify(layers), physical = layoutStructure(layers, s.period, true, false), detail = layoutStructure(layers, s.period, false, true);
  for (const l of physical.filter(l => l.layer.thickness !== null)) assert.ok(Math.abs(l.height * s.period - l.layer.thickness) < 1e-8);
  assert.ok(detail.find(l => l.layer.id === 'spacer').height < physical.find(l => l.layer.id === 'spacer').height);
  assert.ok(detail.find(l => l.layer.id === 'ridge-coating').height > physical.find(l => l.layer.id === 'ridge-coating').height);
  assert.equal(JSON.stringify(layers), saved);
});
