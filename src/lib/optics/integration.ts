import type { ExperimentDocument } from "./document";
import { DEFAULT_RCWA, type RCWASettings } from "../rcwa";
import { rebuildRepeat } from "./repeated-stack";
import { rebuildCavity } from "./cavity";
import { constantMaterial } from "./presets";
export function filmToRCWA(d: ExperimentDocument): RCWASettings {
  if (d.model.layers.length !== 1)
    throw new Error(
      "The existing 1D RCWA handoff supports exactly one uniform film. Multilayer stacks are not truncated.",
    );
  const ids = [
    d.model.incidentMaterialId,
    d.model.layers[0].materialId,
    d.model.exitMaterialId,
  ];
  const indices = ids.map((id) => {
    const m = d.materials.find((m) => m.id === id);
    if (
      !m ||
      m.model.kind !== "constant-permittivity" ||
      m.model.epsilon.im !== 0 ||
      m.model.epsilon.re <= 0
    )
      throw new Error(
        "The 1D RCWA handoff requires lossless constant-index materials. Absorption and dispersion are not discarded.",
      );
    return Math.sqrt(m.model.epsilon.re);
  });
  const angle = (d.excitation.incidenceAngleRad * 180) / Math.PI;
  if (angle >= 89)
    throw new Error("The existing RCWA solver requires incidence below 89°.");
  return {
    ...DEFAULT_RCWA,
    wavelength: d.excitation.wavelengthNm,
    thickness: d.model.layers[0].thicknessNm,
    angle,
    incidentIndex: indices[0],
    ridgeIndex: indices[1],
    grooveIndex: indices[1],
    substrateIndex: indices[2],
    polarization: d.excitation.polarization,
  };
}
export function stackToBragg(d: ExperimentDocument) {
  if (d.model.layers.length !== 2)
    throw new Error(
      "Choose exactly two layers to define an AB unit cell; no layers will be discarded.",
    );
  const next = structuredClone(d),
    [a, b] = next.model.layers;
  delete next.model.cavity;
  next.model.repeat = {
    aMaterialId: a.materialId,
    bMaterialId: b.materialId,
    aThicknessNm: a.thicknessNm,
    bThicknessNm: b.thicknessNm,
    pairs: 6,
    designWavelengthNm: d.excitation.wavelengthNm,
    quarterWave: false,
    reverse: false,
  };
  next.selectedExample = null;
  return rebuildRepeat(next);
}
export function braggToCavity(d: ExperimentDocument) {
  const p = d.model.repeat;
  if (!p) throw new Error("A saved AB mirror definition is required.");
  if (p.pairs > 24)
    throw new Error(
      "This cavity profile supports up to 24 pairs per mirror. Reduce pair count explicitly before adding a second mirror.",
    );
  const next = structuredClone(d);
  delete next.model.repeat;
  let id = "new-spacer";
  while (next.materials.some((m) => m.id === id)) id += "-copy";
  next.materials.push(constantMaterial(id, "New ideal spacer", 1));
  next.model.cavity = {
    aMaterialId: p.aMaterialId,
    bMaterialId: p.bMaterialId,
    spacerMaterialId: id,
    aThicknessNm: p.aThicknessNm,
    bThicknessNm: p.bThicknessNm,
    spacerThicknessNm: d.excitation.wavelengthNm / 2,
    leftPairs: p.pairs,
    rightPairs: p.pairs,
    withSpacer: true,
    reverse: p.reverse,
  };
  next.selectedExample = null;
  return rebuildCavity(next);
}
