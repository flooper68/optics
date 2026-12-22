import { c, add, mul, div, sub, scale, abs2, type C } from "./complex";
import { solvePlanar } from "./planar-stack";
import type { ExperimentDocument } from "./document";
export type Matrix2 = [C, C, C, C];
export const identity2 = (): Matrix2 => [c(1), c(), c(), c(1)];
export function multiply2(a: Matrix2, b: Matrix2): Matrix2 {
  return [
    add(mul(a[0], b[0]), mul(a[1], b[2])),
    add(mul(a[0], b[1]), mul(a[1], b[3])),
    add(mul(a[2], b[0]), mul(a[3], b[2])),
    add(mul(a[2], b[1]), mul(a[3], b[3])),
  ];
}
export function inspectMatrices(d: ExperimentDocument) {
  const solved = solvePlanar(d),
    steps: {
      name: string;
      selection: string;
      transfer: Matrix2 | null;
      scattering: Matrix2;
    }[] = [];
  let product = identity2(),
    failure = "";
  for (let i = 0; i < solved.Y.length - 1; i++) {
    const ratio = div(solved.Y[i + 1], solved.Y[i]);
    const a = scale(add(c(1), ratio), 0.5),
      b = scale(sub(c(1), ratio), 0.5),
      r = div(b, a),
      t = div(c(1), a);
    const transfer: Matrix2 = [a, b, b, a];
    steps.push({
      name: `Interface ${i + 1}`,
      selection: i === 0 ? "incident" : `layer:${solved.layers[i - 1].id}`,
      transfer,
      scattering: [r, sub(c(1), r), t, scale(r, -1)],
    });
    product = multiply2(product, transfer);
    if (i < solved.layers.length) {
      const p = solved.p[i + 1];
      let prop: Matrix2 | null = null;
      try {
        prop = [div(c(1), p), c(), c(), p];
        product = multiply2(product, prop);
      } catch {
        failure =
          "Transfer propagation overflow: the backward exponential grows beyond floating-point range.";
      }
      steps.push({
        name: `Propagation through ${solved.layers[i].name}`,
        selection: `layer:${solved.layers[i].id}`,
        transfer: prop,
        scattering: [c(), p, p, c()],
      });
    }
  }
  const norm = Math.max(...product.map((v) => Math.sqrt(abs2(v))));
  // Large entries are a warning, not a failure: the direct result can still be accurate.
  let warning = "";
  if (!Number.isFinite(norm))
    failure = "Transfer product overflowed floating-point range.";
  else if (norm > 1e12)
    warning =
      "Transfer product entries exceed 10¹²; the direct result is shown, but its accuracy is not guaranteed.";
  let r: C | null = null,
    t: C | null = null;
  if (!failure) {
    try {
      r = div(product[2], product[0]);
      t = div(c(1), product[0]);
    } catch {
      failure = "Singular transfer product.";
    }
  }
  return { steps, product, r, t, failure, warning, norm, solved };
}
