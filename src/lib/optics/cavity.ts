import type { ExperimentDocument } from "./document";
import { braggPreset } from "./repeated-stack";
import { constantMaterial } from "./presets";
export interface CavityDefinition {
  aMaterialId: string;
  bMaterialId: string;
  spacerMaterialId: string;
  aThicknessNm: number;
  bThicknessNm: number;
  spacerThicknessNm: number;
  leftPairs: number;
  rightPairs: number;
  withSpacer: boolean;
  reverse: boolean;
}
export function rebuildCavity(d: ExperimentDocument): ExperimentDocument {
  if (!d.model.cavity) return d;
  const next = structuredClone(d),
    p = next.model.cavity!;
  if (
    ![p.leftPairs, p.rightPairs].every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 24,
    )
  )
    throw new Error("Use 0–24 pairs per mirror.");
  const mirror = (count: number, side: string, reverse: boolean) =>
    Array.from({ length: count }, (_, i) => {
      const a = {
          id: `${side}-${i}-a`,
          name: `A · ${side} ${i + 1}`,
          materialId: p.aMaterialId,
          thicknessNm: p.aThicknessNm,
        },
        b = {
          id: `${side}-${i}-b`,
          name: `B · ${side} ${i + 1}`,
          materialId: p.bMaterialId,
          thicknessNm: p.bThicknessNm,
        };
      return reverse ? [b, a] : [a, b];
    }).flat();
  next.model.layers = [
    ...mirror(p.leftPairs, "left", p.reverse),
    ...(p.withSpacer
      ? [
          {
            id: "spacer",
            name: "Cavity spacer",
            materialId: p.spacerMaterialId,
            thicknessNm: p.spacerThicknessNm,
          },
        ]
      : []),
    ...mirror(p.rightPairs, "right", !p.reverse),
  ];
  return next;
}
export function cavityPreset(id = "defect"): ExperimentDocument {
  const d = braggPreset();
  d.id = "cavities";
  d.name =
    id === "fabry-perot"
      ? "Fabry–Pérot slab"
      : id === "asymmetric"
        ? "Asymmetric Bragg cavity"
        : "Symmetric Bragg cavity";
  d.selectedExample = { id, name: d.name };
  const p = d.model.repeat!;
  delete d.model.repeat;
  d.materials.push(
    constantMaterial(
      "spacer",
      "Spacer dielectric",
      id === "fabry-perot" ? 1.5 : 1,
    ),
  );
  d.materials = d.materials.map((m) =>
    m.id === "exit" ? constantMaterial("exit", "Exit dielectric", 1) : m,
  );
  d.model.cavity = {
    aMaterialId: p.aMaterialId,
    bMaterialId: p.bMaterialId,
    spacerMaterialId: "spacer",
    aThicknessNm: p.aThicknessNm,
    bThicknessNm: p.bThicknessNm,
    spacerThicknessNm: id === "fabry-perot" ? 550 / 3 : 275,
    leftPairs: id === "fabry-perot" ? 0 : 5,
    rightPairs: id === "fabry-perot" ? 0 : id === "asymmetric" ? 3 : 5,
    withSpacer: true,
    reverse: false,
  };
  d.study = {
    kind: "wavelength-sweep",
    startNm: 525,
    endNm: 575,
    samples: 501,
  };
  return rebuildCavity(d);
}
