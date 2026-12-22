import type { ExperimentDocument } from "./document";
import { materialAtWavelength } from "./materials";
import {
  abs2,
  add,
  c,
  div,
  mul,
  phase,
  scale,
  sqrt,
  sub,
  type C,
} from "./complex";
import type { PlanarField } from "./field-volume";
/** Stable reflection recursion, equivalent to scalar scattering composition.
 * Forward amplitudes live at layer entrance; backward amplitudes at layer exit.
 * No growing exponential is evaluated in a finite passive layer. */
export function solvePlanar(d: ExperimentDocument) {
  const wavelength = d.excitation.wavelengthNm,
    angle = d.excitation.incidenceAngleRad,
    pol = d.excitation.polarization;
  const layers = d.model.layers.filter((l) => l.thicknessNm > 0);
  if (layers.length > 100)
    throw new Error("At most 100 finite layers are supported.");
  const ids = [
    d.model.incidentMaterialId,
    ...layers.map((l) => l.materialId),
    d.model.exitMaterialId,
  ];
  const materials = ids.map((id) => {
    const m = d.materials.find((m) => m.id === id);
    if (!m) throw new Error(`Missing material ${id}.`);
    return m;
  });
  const eps = materials.map((m) => materialAtWavelength(m, wavelength));
  if ([eps[0], eps.at(-1)!].some((e) => e.im !== 0 || e.re <= 0))
    throw new Error("Exterior media must be transparent with positive index.");
  const n0 = Math.sqrt(eps[0].re),
    kx = n0 * Math.sin(angle),
    k0 = (2 * Math.PI) / wavelength;
  const q = eps.map((e) => sqrt(sub(e, c(kx * kx))));
  if (q.some((v) => abs2(v) < 1e-24))
    throw new Error(
      "An exact grazing layer mode is singular in this amplitude basis. Move the angle slightly off its critical value.",
    );
  const Y = q.map((v, i) => (pol === "TE" ? v : div(eps[i], v)));
  const r = Y.slice(0, -1).map((v, i) =>
    div(sub(v, Y[i + 1]), add(v, Y[i + 1])),
  );
  const t = r.map((v) => add(c(1), v));
  const p = [
    c(1),
    ...layers.map((l, i) => phase(q[i + 1], k0 * l.thicknessNm)),
    c(1),
  ];
  const N = eps.length,
    rho: C[] = Array.from({ length: N }, () => c()),
    load: C[] = Array.from({ length: N - 1 }, () => c());
  for (let i = N - 2; i >= 0; i--) {
    load[i] = mul(rho[i + 1], mul(p[i + 1], p[i + 1]));
    rho[i] = div(add(r[i], load[i]), add(c(1), mul(r[i], load[i])));
  }
  const forward: C[] = [c(1)],
    backwardExit: C[] = [rho[0]];
  for (let i = 0; i < N - 1; i++) {
    forward[i + 1] = div(
      mul(mul(forward[i], p[i]), t[i]),
      add(c(1), mul(r[i], load[i])),
    );
    backwardExit[i + 1] = mul(mul(forward[i + 1], p[i + 1]), rho[i + 1]);
  }
  const R = abs2(rho[0]),
    T = (abs2(forward[N - 1]) * Y[N - 1].re) / Y[0].re,
    A = 1 - R - T;
  if (![R, T, A].every(Number.isFinite) || Math.min(R, T, A) < -1e-7)
    throw new Error(
      "Nonfinite or significantly negative power: calculation unsupported.",
    );
  const starts = [0];
  for (const l of layers) starts.push(starts.at(-1)! + l.thicknessNm);
  const thickness = starts.at(-1)!;
  function field(z: number): PlanarField {
    const j =
      z < 0
        ? 0
        : z >= thickness
          ? N - 1
          : layers.findIndex((_, i) => z < starts[i + 1]) + 1;
    const local = j === 0 ? z : j === N - 1 ? z - thickness : z - starts[j - 1];
    const f = mul(forward[j], phase(q[j], k0 * local));
    const b =
      j === 0
        ? mul(rho[0], phase(q[0], -k0 * z))
        : j === N - 1
          ? c()
          : mul(
              backwardExit[j],
              phase(q[j], k0 * (layers[j - 1].thicknessNm - local)),
            );
    const sum = add(f, b),
      diff = sub(f, b),
      h = mul(Y[j], diff);
    const e =
      pol === "TE" ? [c(), sum, c()] : [sum, c(), scale(div(h, eps[j]), -kx)];
    const hv =
      pol === "TE" ? [scale(h, -1), c(), scale(sum, kx)] : [c(), h, c()];
    return {
      e,
      h: hv,
      epsilon: eps[j],
      energyCoefficient:
        materials[j].model.kind === "constant-permittivity" && eps[j].im === 0
          ? eps[j].re
          : null,
    };
  }
  return {
    r: rho[0],
    t: forward[N - 1],
    R,
    T,
    A,
    field,
    q,
    Y,
    eps,
    p,
    rho,
    forward,
    backwardExit,
    starts,
    layers,
    thickness,
    n0,
    kx,
    k0,
    eRef: pol === "TE" ? 1 : 1 / Math.cos(angle) ** 2,
  };
}
export function planarSweep(
  d: ExperimentDocument,
  axis: "wavelength" | "angle" | "thickness",
  start: number,
  end: number,
  samples: number,
) {
  if (
    !Number.isInteger(samples) ||
    samples < 2 ||
    samples > 1001 ||
    !(end > start)
  )
    throw new Error("Use 2–1001 samples and an increasing interval.");
  if (samples * Math.max(1, d.model.layers.length) > 100100)
    throw new Error("The requested sweep exceeds the workload limit.");
  return Array.from({ length: samples }, (_, i) => {
    const x = start + ((end - start) * i) / (samples - 1);
    const doc = structuredClone(d);
    if (axis === "wavelength") doc.excitation.wavelengthNm = x;
    else if (axis === "angle")
      doc.excitation.incidenceAngleRad = (x * Math.PI) / 180;
    else {
      if (!doc.model.layers.length)
        throw new Error("A thickness sweep needs a layer.");
      doc.model.layers[0].thicknessNm = x;
    }
    if (
      doc.excitation.incidenceAngleRad < 0 ||
      doc.excitation.incidenceAngleRad >= Math.PI / 2
    )
      throw new Error("Use angles from 0 to below 90°.");
    const r = solvePlanar(doc);
    return { x, R: r.R, T: r.T, A: r.A };
  });
}
