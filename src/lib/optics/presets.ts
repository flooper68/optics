import { DOCUMENT_UNITS, type ExperimentDocument } from "./document";
import type { ConstantMaterial } from "./materials";
export function constantMaterial(
  id: string,
  name: string,
  n: number,
  k = 0,
): ConstantMaterial {
  return {
    id,
    name,
    model: {
      kind: "constant-permittivity",
      epsilon: { re: n * n - k * k, im: 2 * n * k },
    },
    validity: { wavelengthMinNm: 1, wavelengthMaxNm: 1e7 },
    provenance: {
      kind: "ideal",
      description: "Ideal constant optical index; not a measured material.",
    },
  };
}
/** Page default: an oblique angle for examples defined at normal incidence.
 * Presets with a defining angle (Brewster, total internal reflection) keep it. */
export function atDefaultAngle(
  document: ExperimentDocument,
  degrees: number,
): ExperimentDocument {
  if (document.excitation.incidenceAngleRad !== 0) return document;
  return {
    ...document,
    excitation: {
      ...document.excitation,
      incidenceAngleRad: (degrees * Math.PI) / 180,
    },
  };
}
export function interfacePreset(id = "air-glass"): ExperimentDocument {
  const tir = id === "tir",
    brewster = id === "brewster";
  const name = tir
    ? "Total internal reflection"
    : brewster
      ? "Brewster angle"
      : "Air / ideal glass";
  return {
    schemaVersion: 1,
    id: "interface",
    name,
    units: DOCUMENT_UNITS,
    provenance: {
      kind: "ideal",
      description: "Lossless two-medium Fresnel example.",
    },
    selectedExample: { id, name },
    materials: [
      constantMaterial("incident", "Incident dielectric", tir ? 1.5 : 1),
      constantMaterial("exit", "Exit dielectric", tir ? 1 : 1.5),
    ],
    model: {
      kind: "uniform-stack",
      incidentMaterialId: "incident",
      exitMaterialId: "exit",
      layers: [],
    },
    excitation: {
      wavelengthNm: 550,
      incidenceAngleRad: tir ? Math.PI / 3 : brewster ? Math.atan(1.5) : 0,
      polarization: brewster ? "TM" : "TE",
    },
    study: { kind: "single-point" },
  };
}

export function filmPreset(id = "glass-film"): ExperimentDocument {
  const d = interfacePreset();
  d.id = "thin-film";
  const ar = id === "ar-coating",
    fp = id === "fabry-perot";
  d.name = ar
    ? "Quarter-wave antireflection"
    : fp
      ? "Symmetric Fabry–Pérot slab"
      : "Ideal glass film";
  d.selectedExample = { id, name: d.name };
  d.materials.push(
    constantMaterial("film", "Film dielectric", ar ? Math.sqrt(1.5) : 1.5),
  );
  if (fp) d.materials[1] = constantMaterial("exit", "Exit dielectric", 1);
  d.model.layers = [
    {
      id: "film",
      name: "Film",
      materialId: "film",
      thicknessNm: ar ? 550 / (4 * Math.sqrt(1.5)) : 250,
    },
  ];
  d.study = {
    kind: "wavelength-sweep",
    startNm: 400,
    endNm: 900,
    samples: 501,
  };
  return d;
}
export function matrixPreset(id = "glass-film"): ExperimentDocument {
  const d = filmPreset(id);
  d.id = "matrix-methods";
  if (id === "ill-conditioned") {
    d.name = "Ill-conditioned transfer product";
    d.selectedExample = { id, name: d.name };
    d.materials[2] = constantMaterial("film", "Passive absorbing film", 0.3, 6);
    d.model.layers[0].thicknessNm = 20000;
  }
  return d;
}
export function materialPreset(id = "lorentz"): ExperimentDocument {
  const d = filmPreset();
  d.id = "material-models";
  d.name = id === "drude" ? "Drude free carriers" : "Lorentz bound oscillator";
  d.selectedExample = { id, name: d.name };
  d.materials[2] = {
    ...constantMaterial("film", "Model material", 1),
    model: {
      kind: "oscillator",
      epsilonInfinity: 1,
      terms: [
        {
          id: "oscillator-1",
          enabled: true,
          strength: 9e30,
          omega0: id === "drude" ? 0 : 3e15,
          gamma: 3e14,
        },
      ],
    },
  };
  return d;
}
