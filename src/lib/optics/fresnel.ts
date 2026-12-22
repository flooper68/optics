import { abs2, add, c, div, mul, scale, sqrt, sub, phase } from "./complex";

/** Tangential E amplitudes (Ey for TE, Ex for TM), exp(-iωt), +z into the sample. */
export function fresnel(
  n1: number,
  n2: number,
  angleRad: number,
  polarization: "TE" | "TM",
) {
  if (
    ![n1, n2, angleRad].every(Number.isFinite) ||
    n1 <= 0 ||
    n2 <= 0 ||
    angleRad < 0 ||
    angleRad >= Math.PI / 2
  )
    throw new Error(
      "Use positive real indices and an incidence angle from 0 to below 90°.",
    );
  const kx = n1 * Math.sin(angleRad),
    q1 = c(n1 * Math.cos(angleRad)),
    q2 = sqrt(c(n2 * n2 - kx * kx));
  const a = polarization === "TE" ? q1 : scale(q2, n1 * n1);
  const b = polarization === "TE" ? q2 : scale(q1, n2 * n2);
  const r = div(sub(a, b), add(a, b)),
    t = add(c(1), r);
  const propagating = q2.re > 1e-12;
  const R = abs2(r);
  const T = propagating
    ? abs2(t) *
      (polarization === "TE"
        ? q2.re / q1.re
        : (n2 * n2 * q1.re) / (n1 * n1 * q2.re))
    : 0;
  return {
    r,
    t,
    R,
    T,
    q1,
    q2,
    kx,
    propagating,
    transmittedAngleRad: propagating ? Math.asin(kx / n2) : null,
  };
}

export function interfaceField(
  n1: number,
  n2: number,
  angleRad: number,
  polarization: "TE" | "TM",
  wavelength: number,
  z: number,
) {
  const f = fresnel(n1, n2, angleRad, polarization),
    exit = z >= 0,
    q = exit ? f.q2 : f.q1;
  const forward = mul(
    exit ? f.t : c(1),
    phase(q, (2 * Math.PI * z) / wavelength),
  );
  const backward = exit
    ? c()
    : mul(f.r, phase(q, (-2 * Math.PI * z) / wavelength));
  const sum = add(forward, backward),
    diff = sub(forward, backward),
    eps = exit ? n2 * n2 : n1 * n1;
  if (polarization === "TE")
    return {
      e: [c(), sum, c()],
      h: [scale(mul(q, diff), -1), c(), scale(sum, f.kx)],
      epsilon: c(eps),
      energyCoefficient: eps,
    };
  // Evaluate Y*t without division by q2 at the critical-angle limit.
  const hy = exit
    ? mul(
        div(
          c(2 * n1 * n1 * n2 * n2),
          add(scale(f.q2, n1 * n1), scale(f.q1, n2 * n2)),
        ),
        phase(q, (2 * Math.PI * z) / wavelength),
      )
    : scale(diff, (n1 * n1) / f.q1.re);
  return {
    e: [sum, c(), scale(hy, -f.kx / eps)],
    h: [c(), hy, c()],
    epsilon: c(eps),
    energyCoefficient: eps,
  };
}
