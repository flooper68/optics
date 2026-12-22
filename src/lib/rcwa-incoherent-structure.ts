import type { IncoherentSettings } from './rcwa-incoherent';
import type { Material } from './rcwa-materials';

export interface ThinLayerSpec { id: string; name: string; thickness: number; fill: number; ridge: Material; gap: Material }
/** The shared top-to-bottom slices passed to the optical solver and 3D view.
 * A relief coating has horizontal ridge and valley films, not sidewall films. */
export function thinLayerSpecs(s: IncoherentSettings): ThinLayerSpec[] {
  return (s.coatingThickness > 0 ? [
    { id: 'ridge-coating', name: 'Ridge coating slice', thickness: s.coatingThickness, fill: s.fill, ridge: s.coatingMaterial, gap: s.gapMaterial },
    { id: 'relief', name: 'Relief slice', thickness: s.thickness - s.coatingThickness, fill: s.fill, ridge: s.ridgeMaterial, gap: s.gapMaterial },
    { id: 'valley-coating', name: 'Valley coating slice', thickness: s.coatingThickness, fill: s.fill, ridge: s.ridgeMaterial, gap: s.coatingMaterial },
  ] : [{ id: 'relief', name: 'Relief slice', thickness: s.thickness, fill: s.fill, ridge: s.ridgeMaterial, gap: s.gapMaterial }]).filter(layer => layer.thickness > 0);
}
export interface StructureRegion { id: string; name: string; material: Material | null; index?: number; start: number; end: number; color: string }
export interface StructureLayer {
  id: string; name: string; thickness: number | null; zStart: number | null; zEnd: number | null;
  kind: 'thin' | 'thick' | 'exterior'; regions: StructureRegion[];
  /** Continuous planar layer; no repeated unit-cell partitions in the display. */
  geometry?: 'uniform';
  lattice?: { ratioY: number; fillX: number; fillY: number };
}
const region = (id: string, name: string, material: Material | null, start: number, end: number, color: string, index?: number): StructureRegion => ({ id, name, material, start, end, color, index });
export function describeIncoherentStructure(s: IncoherentSettings): StructureLayer[] {
  const slices: StructureLayer[] = thinLayerSpecs(s).map(layer => ({
    id: layer.id, name: layer.name, thickness: layer.thickness, zStart: 0, zEnd: 0, kind: 'thin',
    regions: [
      region(`${layer.id}:ridge`, layer.id === 'ridge-coating' ? 'Coating on ridge' : 'Ridge', layer.ridge, -s.fill / 2, s.fill / 2, layer.id === 'ridge-coating' ? '#ffcb6b' : '#7fdbca'),
      region(`${layer.id}:gap`, layer.id === 'valley-coating' ? 'Coating in valley' : 'Gap', layer.gap, s.fill / 2, 1 - s.fill / 2, layer.id === 'valley-coating' ? '#ffcb6b' : '#b8c6e5'),
    ].filter(r => r.end - r.start > 1e-12),
  }));
  const spacer: StructureLayer = { id: 'spacer', name: s.placement === 'cap' ? 'Thick capping layer' : 'Thick substrate', thickness: s.spacerThickness, zStart: 0, zEnd: 0, kind: 'thick', regions: [region('spacer:material', 'Bulk material', s.spacerMaterial, -.5, .5, '#82aaff')] };
  const finite = s.placement === 'cap' ? [spacer, ...slices] : [...slices, spacer];
  let z = 0;
  for (const layer of finite) { layer.zStart = z; z += layer.thickness!; layer.zEnd = z; }
  return [
    { id: 'incident', name: 'Incident medium', thickness: null, zStart: null, zEnd: 0, kind: 'exterior', regions: [region('incident:material', 'Incident medium', null, -.5, .5, '#c3cddd', s.incidentIndex)] },
    ...finite,
    { id: 'exit', name: 'Exit medium', thickness: null, zStart: z, zEnd: null, kind: 'exterior', regions: [region('exit:material', 'Exit medium', null, -.5, .5, '#c792ea', s.substrateIndex)] },
  ];
}
export interface DisplayLayer { layer: StructureLayer; top: number; height: number }
/** Display dimensions use one lateral period as the unit. Only detail mode
 * changes layer heights; the inspector always uses physical z and thickness. */
export function layoutStructure(layers: StructureLayer[], period: number, physical: boolean, exploded: boolean): DisplayLayer[] {
  let top = 0;
  return layers.map(layer => {
    const height = layer.thickness === null ? .55 : layer.geometry === 'uniform' && layer.thickness === 0 ? 0 : physical ? layer.thickness / period : layer.kind === 'thick' ? Math.min(1.5, layer.thickness / period) : Math.max(.1, layer.thickness / period);
    const out = { layer, top, height }; top += height + (exploded ? .28 : 0); return out;
  });
}
