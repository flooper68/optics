import type { ExperimentDocument } from "./document";
import { filmPreset, constantMaterial } from "./presets";
import { materialAtWavelength } from "./materials";
import { sqrt } from "./complex";
export interface RepeatDefinition {
  aMaterialId: string;
  bMaterialId: string;
  aThicknessNm: number;
  bThicknessNm: number;
  pairs: number;
  designWavelengthNm: number;
  quarterWave: boolean;
  reverse: boolean;
}
export function rebuildRepeat(d: ExperimentDocument): ExperimentDocument {
  if (!d.model.repeat) return d;
  const next = structuredClone(d),
    p = next.model.repeat!;
  if (!Number.isInteger(p.pairs) || p.pairs < 1 || p.pairs > 50)
    throw new Error("Use 1–50 AB pairs.");
  if (p.quarterWave)
    for (const [materialKey, thicknessKey] of [
      ["aMaterialId", "aThicknessNm"],
      ["bMaterialId", "bThicknessNm"],
    ] as const) {
      const m = next.materials.find((m) => m.id === p[materialKey])!;
      const eps = materialAtWavelength(m, p.designWavelengthNm);
      if (eps.im !== 0 || eps.re <= 0)
        throw new Error(
          "Quarter-wave design requires transparent positive-index materials at the design wavelength. Use manual thicknesses for absorbing materials.",
        );
      p[thicknessKey] = p.designWavelengthNm / (4 * sqrt(eps).re);
    }
  next.model.layers = Array.from({ length: p.pairs }, (_, i) => {
    const a = {
        id: `pair-${i}-a`,
        name: `A · pair ${i + 1}`,
        materialId: p.aMaterialId,
        thicknessNm: p.aThicknessNm,
      },
      b = {
        id: `pair-${i}-b`,
        name: `B · pair ${i + 1}`,
        materialId: p.bMaterialId,
        thicknessNm: p.bThicknessNm,
      };
    return p.reverse ? [b, a] : [a, b];
  }).flat();
  return next;
}
export function braggPreset(id = "high-contrast"): ExperimentDocument {
  const d = filmPreset();
  d.id = "bragg-mirrors";
  d.name =
    id === "low-contrast"
      ? "Low-contrast mirror"
      : id === "detuned"
        ? "Detuned AB pair"
        : "High-contrast mirror";
  d.selectedExample = { id, name: d.name };
  d.materials.push(
    constantMaterial(
      "high",
      "High-index dielectric",
      id === "low-contrast" ? 1.7 : 2.3,
    ),
  );
  d.model.repeat = {
    aMaterialId: "high",
    bMaterialId: "film",
    aThicknessNm: 60,
    bThicknessNm: 130,
    pairs: 6,
    designWavelengthNm: 550,
    quarterWave: id !== "detuned",
    reverse: false,
  };
  return rebuildRepeat(d);
}
export function independentStack(d: ExperimentDocument) {
  const copy = structuredClone(d);
  delete copy.model.repeat;
  delete copy.model.cavity;
  copy.selectedExample = null;
  return copy;
}
