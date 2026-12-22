import { test } from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/uniform-stack-v1.json';
import { uniformStackStructure, STACK_DISPLAY_UNIT_NM, layerSelectionId } from './structure-view.ts';
import { layoutStructure } from '../rcwa-incoherent-structure.ts';

test('uniform stack view preserves layer depths and never creates grating partitions', () => {
  const document = structuredClone(fixture);
  document.model.layers.push({ id: 'incident', name: 'Second layer', thicknessNm: 125, materialId: 'dielectric' });
  document.materials[1].model.epsilon.im = .2;
  const before = JSON.stringify(document);
  const layers = uniformStackStructure(document);
  assert.deepEqual(layers.map(layer => [layer.zStart, layer.zEnd]), [[null, 0], [0, 250], [250, 375], [375, null]]);
  assert.equal(new Set(layers.flatMap(layer => layer.regions.map(region => region.id))).size, 4);
  assert.equal(layers[2].regions[0].id, layerSelectionId('incident'));
  assert.ok(layers.every(layer => layer.geometry === 'uniform' && !layer.lattice && layer.regions.length === 1));
  assert.equal(layers[1].regions[0].index, undefined, 'absorbing material is not approximated as a real index');
  const physical = layoutStructure(layers, STACK_DISPLAY_UNIT_NM, true, false);
  assert.equal(physical[1].height / physical[2].height, 2);
  assert.equal(JSON.stringify(document), before);
});

test('zero-thickness layers remain editable without fictitious display thickness', () => {
  const document = structuredClone(fixture); document.model.layers[0].thicknessNm = 0;
  const layers = uniformStackStructure(document);
  for (const physical of [false, true]) {
    const display = layoutStructure(layers, STACK_DISPLAY_UNIT_NM, physical, false);
    assert.equal(display[1].height, 0);
    assert.equal(display[1].top, display[2].top);
  }
  document.model.layers = [];
  assert.equal(uniformStackStructure(document).length, 2);
});
