import type { ExperimentDocument } from "./document";
import { materialAtWavelength } from "./materials";
import { multiply2, type Matrix2 } from "./matrix-inspection";
import { c } from "./complex";
/** Lossless, scalar AB cell at normal incidence; folded first Brillouin zone. */
export function blochAt(d: ExperimentDocument, wavelength: number) {
  const p = d.model.repeat;
  if (!p) throw new Error("A repeated AB cell is required.");
  const ma = d.materials.find((m) => m.id === p.aMaterialId)!,
    mb = d.materials.find((m) => m.id === p.bMaterialId)!;
  const ea = materialAtWavelength(ma, wavelength),
    eb = materialAtWavelength(mb, wavelength);
  if (ea.im !== 0 || eb.im !== 0 || ea.re <= 0 || eb.re <= 0)
    throw new Error(
      "This Bloch classification requires lossless positive-index materials throughout the sampled range. Finite-stack results remain available.",
    );
  const na = Math.sqrt(ea.re),
    nb = Math.sqrt(eb.re),
    a = p.aThicknessNm + p.bThicknessNm;
  if (a <= 0) throw new Error("The unit cell must have positive thickness.");
  const matrix = (n: number, t: number): Matrix2 => {
    const phase = (2 * Math.PI * n * t) / wavelength;
    return [
      c(Math.cos(phase)),
      c(0, Math.sin(phase) / n),
      c(0, n * Math.sin(phase)),
      c(Math.cos(phase)),
    ];
  };
  const pa = matrix(na, p.aThicknessNm),
    pb = matrix(nb, p.bThicknessNm),
    period = multiply2(p.reverse ? pb : pa, p.reverse ? pa : pb),
    trace = (period[0].re + period[3].re) / 2;
  const stop = Math.abs(trace) > 1,
    ka = stop
      ? trace < 0
        ? Math.PI
        : 0
      : Math.acos(Math.max(-1, Math.min(1, trace))),
    attenuation = stop ? Math.acosh(Math.abs(trace)) : 0;
  return {
    trace,
    ka,
    attenuation,
    stop,
    periodNm: a,
    normalizedFrequency: a / wavelength,
    ReK: ka / a,
    ImK: attenuation / a,
  };
}
export function blochCurve(
  d: ExperimentDocument,
  start: number,
  end: number,
  samples = 301,
) {
  return Array.from({ length: samples }, (_, i) => {
    const wavelength = end - ((end - start) * i) / (samples - 1);
    return { wavelength, ...blochAt(d, wavelength) };
  });
}
export function blochEdges(
  d: ExperimentDocument,
  start: number,
  end: number,
  samples = 301,
) {
  const rows = blochCurve(d, start, end, samples),
    edges: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].stop === rows[i - 1].stop) continue;
    let a = rows[i - 1].wavelength,
      b = rows[i].wavelength;
    const stop = rows[i - 1].stop;
    for (let j = 0; j < 40; j++) {
      const mid = (a + b) / 2;
      if (blochAt(d, mid).stop === stop) a = mid;
      else b = mid;
    }
    edges.push((a + b) / 2);
  }
  return edges;
}
