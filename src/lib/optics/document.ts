import type { CavityDefinition } from "./cavity";
import type { RepeatDefinition } from "./repeated-stack";
import type { Material, Provenance } from "./materials";

export const DOCUMENT_UNITS = {
  length: "nm",
  wavelength: "nm",
  angularFrequency: "rad/s",
  angle: "rad",
} as const;

export type Study =
  | {
      kind: "parameter-sweep";
      axis: "angle" | "thickness";
      start: number;
      end: number;
      samples: number;
    }
  | { kind: "single-point" }
  | {
      kind: "wavelength-sweep";
      startNm: number;
      endNm: number;
      samples: number;
    };

/** A JSON value, without view state, history, results or executable expressions. */
export interface ExperimentDocument {
  schemaVersion: 1;
  id: string;
  name: string;
  units: typeof DOCUMENT_UNITS;
  provenance: Provenance;
  selectedExample: { id: string; name: string } | null;
  materials: Material[];
  model: {
    kind: "uniform-stack";
    repeat?: RepeatDefinition;
    cavity?: CavityDefinition;
    incidentMaterialId: string;
    exitMaterialId: string;
    layers: {
      id: string;
      name: string;
      materialId: string;
      thicknessNm: number;
    }[];
  };
  excitation: {
    wavelengthNm: number;
    incidenceAngleRad: number;
    polarization: "TE" | "TM";
  };
  study: Study;
}

export const degreesToRadians = (degrees: number) => (degrees * Math.PI) / 180;
export const radiansToDegrees = (radians: number) => (radians * 180) / Math.PI;
