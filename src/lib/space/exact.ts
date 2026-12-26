/** Mean force, torque and heat for a ball of metal at rest beside a small magnet that turns, without a grid.
 * The magnet is a dipole. Its field around the ball is a sum over l, and in each part the metal answers with a known ratio. The tests of the solver core hold the same formula. */
type C = [re: number, im: number]; type V = [number, number, number];
const M0 = 1.25663706212e-6, ORDERS = 60, by = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], under = (a: C): C => { const s = a[0] ** 2 + a[1] ** 2; return [a[0] / s, -a[1] / s]; }, plus = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], times = (a: C, s: number): C => [a[0] * s, a[1] * s];
/** A number with three small parts whose squares are 0. It gives exact mixed derivatives. */
type Dual = Float64Array; const dual = (v: number): Dual => { const o = new Float64Array(8); o[0] = v; return o; };
const sum = (a: Dual, b: Dual, s = 1, t = 1): Dual => a.map((v, i) => s * v + t * b[i]), mul = (a: Dual, b: Dual): Dual => { const o = new Float64Array(8); for (let i = 0; i < 8; i++) if (a[i]) for (let j = 0; j < 8; j++) if (!(i & j)) o[i | j] += a[i] * b[j]; return o; };
const pow = (x: Dual, p: number): Dual => { const a = x[0], n = x.slice(); n[0] = 0; const n2 = mul(n, n), n3 = mul(n2, n), o = new Float64Array(8); for (let i = 0; i < 8; i++) o[i] = p * a ** (p - 1) * n[i] + p * (p - 1) / 2 * a ** (p - 2) * n2[i] + p * (p - 1) * (p - 2) / 6 * a ** (p - 3) * n3[i]; o[0] = a ** p; return o; };
const dot = (a: Dual[], b: Dual[]) => sum(sum(mul(a[0], b[0]), mul(a[1], b[1])), mul(a[2], b[2]));
/** Derivatives of the parts of the field that comes back from the ball: by places r (false) and d (true) of the magnet. */
function part(at: V, list: [ofD: boolean, axis: number][]): number[] {
  const place = (d: boolean) => at.map((v, a) => { const o = dual(v); list.forEach(([of, axis], n) => { if (of === d && axis === a) o[1 << n] = 1; }); return o; }), x = place(false), y = place(true);
  const d2 = pow(dot(y, y), -1), back = mul(pow(dot(x, x), -1), d2), turn = mul(dot(x, y), back), bit = (1 << list.length) - 1; let p = pow(back, .5), q = mul(turn, p); const out = [p[bit], q[bit]];
  for (let l = 2; l < ORDERS; l++) { const n = sum(mul(turn, q), mul(back, p), (2 * l - 1) / l, -(l - 1) / l); p = q; q = n; out.push(q[bit]); } return out;
}
export interface Push { force: V; /** About the middle of the ball. */ torque: V; heat: number }
/** The ball stands in the origin, and the magnet at `at` turns about z, from x towards y. SI units. */
export function pushOnBall({ radius, sigma, turns, moment, at }: { radius: number; sigma: number; turns: number; moment: number; at: V }): Push {
  // Fields go as exp(−iωt), so k = √(iωμσ) = (1 + i)/δ. The ratios jₗ/jₗ₋₁ come from above.
  const omega = 2 * Math.PI * turns, z = Math.sqrt(omega * M0 * sigma / 2) * radius, k: C = [z, z], top = ORDERS + 80 + 2 * Math.ceil(z * Math.SQRT2), ratio: C[] = []; let r: C = [0, 0]; for (let l = top; l > 0; l--) { r = under(plus(times(under(k), 2 * l + 1), times(r, -1))); ratio[l] = r; }
  const answer = Array.from({ length: ORDERS }, (_, l): C => l ? times(by(ratio[l], ratio[l + 1]), -l / (l + 1) * radius ** (2 * l + 1)) : [0, 0]), g = (list: [boolean, number][]) => times(part(at, list).reduce<C>((s, v, l) => plus(s, times(answer[l], v)), [0, 0]), -M0 / (4 * Math.PI)), m: C[] = [[moment, 0], [0, moment], [0, 0]], bar = (a: C): C => [a[0], -a[1]];
  const axes = [0, 1, 2], b = axes.map(a => [0, 1].reduce<C>((s, q) => plus(s, by(m[q], g([[false, a], [true, q]]))), [0, 0])), f = axes.map(i => [0, 1].reduce((s, a) => s + [0, 1].reduce((t, q) => t + by(by(bar(m[a]), m[q]), g([[false, i], [false, a], [true, q]]))[0], 0), 0) / 2);
  const own = axes.map(i => { const u = (i + 1) % 3, v = (i + 2) % 3; return (by(bar(m[u]), b[v])[0] - by(bar(m[v]), b[u])[0]) / 2; }), arm = axes.map(i => { const u = (i + 1) % 3, v = (i + 2) % 3; return at[u] * f[v] - at[v] * f[u]; });
  // What pushes the magnet pushes the ball the other way. The work that turns the magnet becomes heat.
  return { force: f.map(v => -v) as V, torque: own.map((v, i) => -(v + arm[i])) as V, heat: -own[2] * omega };
}
