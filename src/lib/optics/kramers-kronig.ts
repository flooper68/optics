/** Frequencies here are in units of 10^15 rad/s; the integral is scale invariant. */
export interface KKSettings {
  start: number;
  end: number;
  samples: number;
  tail: "zero" | "model";
  tailScale: number;
}
export const lorentzTruth = (w: number) => ({
  re: (9 * (9 - w * w)) / ((9 - w * w) ** 2 + (0.3 * w) ** 2),
  im: (9 * 0.3 * w) / ((9 - w * w) ** 2 + (0.3 * w) ** 2),
});
function simpson(fn: (x: number) => number, a: number, b: number, n: number) {
  if (b <= a) return 0;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * fn(a + i * h);
  return (sum * h) / 3;
}
/** Subtract f(w) analytically so the principal-value pole is removable. */
export function reconstructKK(w: number, s: KKSettings) {
  if (
    !(s.start >= 0 && s.end > s.start && w > s.start && w < s.end) ||
    !Number.isInteger(s.samples) ||
    s.samples < 32 ||
    s.samples > 8192
  )
    throw new Error(
      "Use an interior frequency, increasing nonnegative window and 32–8192 quadrature intervals.",
    );
  const n = s.samples + (s.samples % 2),
    f = (v: number) => v * lorentzTruth(v).im,
    fw = f(w);
  const integrand = (v: number) =>
    Math.abs(v - w) < 1e-7
      ? (f(w + 1e-5) - f(w - 1e-5)) / 2e-5 / (2 * w)
      : (f(v) - fw) / (v * v - w * w);
  let integral =
    simpson(integrand, s.start, s.end, n) +
    (fw / (2 * w)) *
      Math.log(
        Math.abs((((s.end - w) / (s.end + w)) * (s.start + w)) / (s.start - w)),
      );
  if (s.tail === "model") {
    integral +=
      s.tailScale *
      (simpson((v) => f(v) / (v * v - w * w), 0, s.start, n) +
        simpson((v) => f(v) / (v * v - w * w), s.end, 100, Math.max(n, 4096)));
  }
  return (2 / Math.PI) * integral;
}
export function kkCurve(s: KKSettings) {
  const width = s.end - s.start;
  return Array.from({ length: 101 }, (_, i) => {
    const w = s.start + width * (0.05 + (0.9 * i) / 100);
    return {
      x: w,
      reference: lorentzTruth(w).re,
      estimate: reconstructKK(w, s),
    };
  });
}
