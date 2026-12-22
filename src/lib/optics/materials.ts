/** Scalar, isotropic, nonmagnetic, linear materials. Convention: exp(-iωt). */
export interface ComplexPair {
  re: number;
  im: number;
}

export type Provenance =
  | { kind: "ideal"; description: string }
  | {
      kind: "source";
      title: string;
      authors: string[];
      url: string;
      revision: string;
      licence: string;
      notes: string;
    };

/** Ideal constant permittivity; dispersive variants use separate explicit evaluators below. */
export interface ConstantMaterial {
  id: string;
  name: string;
  model: { kind: "constant-permittivity"; epsilon: ComplexPair };
  validity: { wavelengthMinNm: number; wavelengthMaxNm: number };
  provenance: Provenance;
}

export interface OscillatorTerm {
  id: string;
  enabled: boolean;
  strength: number;
  omega0: number;
  gamma: number;
}
export interface OscillatorMaterial extends Omit<ConstantMaterial, "model"> {
  model: {
    kind: "oscillator";
    epsilonInfinity: number;
    terms: OscillatorTerm[];
  };
}
export interface TabulatedMaterial extends Omit<ConstantMaterial, "model"> {
  model: {
    kind: "tabulated-nk";
    samples: [number, number, number][];
    interpolation: "linear-nk";
  };
}
export interface SellmeierMaterial extends Omit<ConstantMaterial, "model"> {
  model: {
    kind: "sellmeier";
    coefficients: number[];
    assumeTransparent: boolean;
  };
}
export type Material =
  | ConstantMaterial
  | OscillatorMaterial
  | TabulatedMaterial
  | SellmeierMaterial;
export function libraryNK(
  material: TabulatedMaterial | SellmeierMaterial,
  wavelengthNm: number,
): { n: number; k: number | null } {
  if (
    wavelengthNm < material.validity.wavelengthMinNm ||
    wavelengthNm > material.validity.wavelengthMaxNm
  )
    throw new Error("Outside the source range; no extrapolation.");
  if (material.model.kind === "sellmeier") {
    const w = wavelengthNm / 1000,
      a = material.model.coefficients;
    let n2 = 1 + a[0];
    for (let i = 1; i < a.length; i += 2)
      n2 += (a[i] * w * w) / (w * w - a[i + 1] * a[i + 1]);
    if (n2 <= 0 || !Number.isFinite(n2))
      throw new Error("Unsupported Sellmeier region.");
    return { n: Math.sqrt(n2), k: material.model.assumeTransparent ? 0 : null };
  }
  const rows = material.model.samples;
  if (wavelengthNm < rows[0][0] || wavelengthNm > rows.at(-1)![0])
    throw new Error("Outside tabulated source knots; no extrapolation.");
  let lo = 0,
    hi = rows.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (rows[mid][0] > wavelengthNm) hi = mid;
    else lo = mid;
  }
  const a = rows[lo],
    b = rows[hi],
    t = (wavelengthNm - a[0]) / (b[0] - a[0]);
  return { n: a[1] + t * (b[1] - a[1]), k: a[2] + t * (b[2] - a[2]) };
}

export const LIGHT_SPEED = 299792458;
export const HBAR_EV_S = 6.582119569e-16;
export const wavelengthToOmega = (nm: number) =>
  (2 * Math.PI * LIGHT_SPEED) / (nm * 1e-9);
export const omegaToWavelength = (omega: number) =>
  ((2 * Math.PI * LIGHT_SPEED) / omega) * 1e9;
export function oscillatorEpsilon(
  model: OscillatorMaterial["model"],
  omega: number,
): ComplexPair {
  if (!Number.isFinite(omega) || omega <= 0)
    throw new Error(
      "Angular frequency must be positive; the zero-frequency Drude pole is excluded.",
    );
  let re = model.epsilonInfinity,
    im = 0;
  for (const t of model.terms.filter((t) => t.enabled)) {
    if (t.gamma <= 0 || t.strength < 0 || t.omega0 < 0)
      throw new Error(
        "Passive terms require positive damping and nonnegative strength/resonance.",
      );
    // Normalize by a common frequency before squaring to keep scales well behaved.
    const w = omega / 1e15,
      w0 = t.omega0 / 1e15,
      g = t.gamma / 1e15,
      s = t.strength / 1e30;
    const a = w0 * w0 - w * w,
      b = g * w,
      den = a * a + b * b;
    re += (s * a) / den;
    im += (s * b) / den;
  }
  if (![re, im].every(Number.isFinite))
    throw new Error("Singular material response.");
  return { re, im };
}
export function materialAtWavelength(
  material: Material,
  wavelengthNm: number,
): ComplexPair {
  if (
    !Number.isFinite(wavelengthNm) ||
    wavelengthNm < material.validity.wavelengthMinNm ||
    wavelengthNm > material.validity.wavelengthMaxNm
  )
    throw new Error(
      `${material.name}: wavelength is outside ${material.validity.wavelengthMinNm}–${material.validity.wavelengthMaxNm} nm.`,
    );
  if (material.model.kind === "constant-permittivity")
    return { ...material.model.epsilon };
  if (material.model.kind === "oscillator")
    return oscillatorEpsilon(material.model, wavelengthToOmega(wavelengthNm));
  const nk = libraryNK(
    material as TabulatedMaterial | SellmeierMaterial,
    wavelengthNm,
  );
  if (nk.k === null)
    throw new Error(
      "This source has no loss data. Explicitly choose the transparent-band model before simulation.",
    );
  return { re: nk.n * nk.n - nk.k * nk.k, im: 2 * nk.n * nk.k };
}
