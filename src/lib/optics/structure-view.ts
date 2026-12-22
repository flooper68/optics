import type { StructureLayer } from '../rcwa-incoherent-structure';
import type { ExperimentDocument } from './document';

// A finite display window of an infinite planar stack, not a physical lateral period.
// The shared scene uses 5 × 2.7 display units, giving a 1000 × 540 nm window.
export const STACK_DISPLAY_UNIT_NM = 200;
const colors = ['#7fdbca', '#82aaff', '#ffcb6b', '#c792ea'];
export const layerSelectionId = (id: string) => `layer:${id}`;

/** Geometry only. Material response is never converted to a lossless approximation. */
export function uniformStackStructure(document: ExperimentDocument): StructureLayer[] {
  let z = 0;
  const region = (id: string, materialId: string, color: string) => ({
    id, name: document.materials.find(material => material.id === materialId)!.name,
    material: null, start: -.5, end: .5, color,
  });
  const layers: StructureLayer[] = document.model.layers.map((layer, i) => {
    const zStart = z; z += layer.thicknessNm;
    return { id: layerSelectionId(layer.id), name: layer.name, kind: 'thin', geometry: 'uniform', thickness: layer.thicknessNm,
      zStart, zEnd: z, regions: [region(layerSelectionId(layer.id), layer.materialId, colors[i % colors.length])] };
  });
  return [
    { id: 'incident', name: 'Incident medium', kind: 'exterior', geometry: 'uniform', thickness: null, zStart: null, zEnd: 0,
      regions: [region('incident', document.model.incidentMaterialId, '#c3cddd')] },
    ...layers,
    { id: 'exit', name: 'Exit medium', kind: 'exterior', geometry: 'uniform', thickness: null, zStart: z, zEnd: null,
      regions: [region('exit', document.model.exitMaterialId, '#c792ea')] },
  ];
}
