import {
  finishVolume,
  makeVolume,
  moments,
  writeMoments,
  type ModeArrow,
} from "../rcwa-derived-volume";
import type { C } from "./complex";
export interface PlanarField {
  e: C[];
  h: C[];
  epsilon: C;
  energyCoefficient: number | null;
}
/** Quadratic monochromatic observables are invariant in x and y for a planar wave. */
export function planarVolume(
  field: (z: number) => PlanarField,
  wavelength: number,
  thickness: number,
  n0: number,
  eRef: number,
  modes: ModeArrow[],
  size = 32,
) {
  const v = makeVolume(size, {
    xMin: -wavelength / 2,
    xMax: wavelength / 2,
    yMin: -wavelength / 2,
    yMax: wavelength / 2,
    zMin: -wavelength / 2,
    zMax: thickness + wavelength / 2,
  });
  for (let iz = 0; iz < size; iz++) {
    const z =
        v.bounds.zMin + (iz / (size - 1)) * (v.bounds.zMax - v.bounds.zMin),
      f = field(z),
      m = moments(f.e, f.h);
    for (let iy = 0; iy < size; iy++)
      for (let ix = 0; ix < size; ix++)
        writeMoments(
          v,
          ix + size * (iz + size * iy),
          m,
          n0,
          eRef,
          wavelength,
          f.epsilon.im,
          f.energyCoefficient,
        );
  }
  v.modes = modes;
  v.notes = [
    "Plane-wave observables are uniform along both lateral directions. Field sampling is separate from the analytic optical solution.",
  ];
  return finishVolume(v);
}
