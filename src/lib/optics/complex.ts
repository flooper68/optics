import type { ComplexPair } from "./materials";
export type C = ComplexPair;
export const c = (re = 0, im = 0): C => ({ re, im });
export const add = (a: C, b: C): C => c(a.re + b.re, a.im + b.im);
export const sub = (a: C, b: C): C => c(a.re - b.re, a.im - b.im);
export const mul = (a: C, b: C): C =>
  c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const scale = (a: C, b: number): C => c(a.re * b, a.im * b);
export const abs2 = (a: C) => a.re * a.re + a.im * a.im;
export const conj = (a: C) => c(a.re, -a.im);
export function div(a: C, b: C): C {
  const s = Math.max(Math.abs(b.re), Math.abs(b.im));
  if (!s || !Number.isFinite(s)) throw new Error("Singular complex division.");
  const x = b.re / s,
    y = b.im / s,
    d = x * x + y * y;
  return c(
    ((a.re / s) * x + (a.im / s) * y) / d,
    ((a.im / s) * x - (a.re / s) * y) / d,
  );
}
/** Passive square root: nonnegative imaginary part, nonnegative real part for real media. */
export function sqrt(a: C): C {
  const r = Math.hypot(a.re, a.im);
  return c(
    Math.sqrt(Math.max(0, (r + a.re) / 2)),
    (a.im < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (r - a.re) / 2)),
  );
}
export const phase = (q: C, distance: number): C =>
  scale(
    c(Math.cos(q.re * distance), Math.sin(q.re * distance)),
    Math.exp(-q.im * distance),
  );
export const formatComplex = (a: C) =>
  `${a.re.toPrecision(4)} ${a.im < 0 ? "−" : "+"} ${Math.abs(a.im).toPrecision(3)}i`;
/** TeX for a displayed number string, e.g. "1.2e-5" → "1.2\times10^{-5}". */
export const texNumber = (value: string) =>
  value
    .replace(
      /^(-?[\d.]+)e([+-]?)(\d+)$/,
      (_, m, s, e) => `${m}\\times10^{${s === "-" ? "-" : ""}${e}}`,
    )
    .replace(/^-/, "-");
/** TeX for formatComplex's value, with the same precision. */
export const texComplex = (a: C) =>
  `${texNumber(a.re.toPrecision(4))} ${a.im < 0 ? "-" : "+"} ${texNumber(Math.abs(a.im).toPrecision(3))}\\,i`;
