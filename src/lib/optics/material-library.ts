import data from "../../data/optics-material-library.json";
import type {
  Material,
  SellmeierMaterial,
  TabulatedMaterial,
} from "./materials";
import { filmPreset } from "./presets";
export const materialLibrary = data as (
  | SellmeierMaterial
  | TabulatedMaterial
)[];
export function materialFilm(material: Material) {
  const d = filmPreset();
  d.name = material.name + " film";
  d.selectedExample = null;
  d.materials[2] = structuredClone(material);
  d.model.layers[0].materialId = material.id;
  d.model.layers[0].thicknessNm = 100;
  const lo = Math.max(400, material.validity.wavelengthMinNm),
    hi = Math.min(900, material.validity.wavelengthMaxNm);
  d.excitation.wavelengthNm = Math.max(lo, Math.min(550, hi));
  d.study = { kind: "wavelength-sweep", startNm: lo, endNm: hi, samples: 101 };
  return d;
}
