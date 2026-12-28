//! Method `slot`: a coil above a wide plate with one flaw, with cells only inside the flaw. It is made to check `tone`, and shares only the coil with it.
//!
//! The plate without the flaw is a formula: the coil's potential in it ([`Coil::inside`]), and the currents that a source in it drives everywhere ([`Waves`]).
//! The flaw is then a set of sources p that bring the current inside it to nothing: σE₀ + p + (what p drives) = 0.
//! What the coil notices follows from the field that it had made there itself: ΔZ = −∫ E₀ · p dV, for one ampere in the coil.
//!
//! Inside the flaw, p is −σ times the electric field. That field may jump only across itself, never along itself. So a source belongs to an edge of a cell: it is even along the edge, and fades to nothing across the cells around it.
//! A flaw is a block, so everything is even or odd about its middle in x and y. Each of these four cases is solved by itself, with cells in a quarter of the flaw.
use super::{coil::Coil, equation::Equation, fields::MU0, problem::*, record::*, shape::Shape, tone::{coil, places, turning}};
use faer::{linalg::solvers::Solve, Mat}; use num_complex::Complex64 as C;
use std::f64::consts::PI;

const O: C = C::new(0.0, 0.0);
/// Lengths of cells between two ends. They start with `first` at each end that is an edge of the flaw, and grow towards the other side up to `most`.
fn cells(length: f64, first: f64, growth: f64, most: f64, both: bool) -> Vec<f64> {
    let half = if both { length / 2.0 } else { length }; let mut out = vec![]; let (mut sum, mut h) = (0.0, first.min(half)); while sum < half * (1.0 - 1e-9) { out.push(h); sum += h; h = (h * growth).min(most); } let fit = half / sum; for h in &mut out { *h *= fit; }
    let turned: Vec<f64> = out.iter().rev().copied().collect(); if both { out.extend(turned); out } else { turned }
}
/// How a source changes along one axis within a cell: it stays the same, falls from 1 to 0, or rises from 0 to 1.
#[derive(Clone, Copy, PartialEq)] enum Form { Same, Falls, Rises }
use Form::*;
impl Form { fn at(self, t: f64) -> f64 { match self { Same => 1.0, Falls => 1.0 - t, Rises => t } } }
/// A source along one axis: the cells that it reaches, with its form in each. It is even along its own axis, and a peak on a plane across it.
type Part = Vec<(usize, Form)>;
fn even(k: usize) -> Part { vec![(k, Same)] }
fn peak(k: usize, cells: usize) -> Part { let mut p = vec![]; if k > 0 { p.push((k - 1, Rises)); } if k < cells { p.push((k, Falls)); } p }
/// All forms along one axis: first the even ones, then the peaks.
fn forms(cells: usize) -> Vec<Part> { (0..cells).map(even).chain((0..=cells).map(|k| peak(k, cells))).collect() }

/// The planes of the cells in the quarter of the flaw where x and y are positive. x and y count from its middle, and z is the depth below the upper face of the plate.
struct Cells { face: [Vec<f64>; 3], n: [usize; 3] }
/// A source: its direction and the numbers of its forms along x, y and z.
struct Source { along: usize, form: [usize; 3] }
/// Whether the sources along x, y and z are odd, first about x = 0 and then about y = 0. `case` says it for those along z.
fn odd(case: [bool; 2]) -> [[bool; 2]; 3] { [[!case[0], case[1]], [case[0], !case[1]], case] }
impl Cells {
    fn size(&self, a: usize, k: usize) -> f64 { self.face[a][k + 1] - self.face[a][k] }
    /// The sources of one case. A source that is the slope of a potential inside the flaw drives nothing at all, so one of the sources for each inner node can be left out: the upright one below it.
    fn sources(&self, case: [bool; 2]) -> Vec<Source> {
        let n = self.n; let open = self.face[2][0] == 0.0; let odd = odd(case); let mut out = vec![]; for along in 0..3 { let many: [usize; 3] = std::array::from_fn(|a| if a == along { n[a] } else { n[a] + 1 });
            for z in 0..many[2] { for y in 0..many[1] { for x in 0..many[0] { let q = [x, y, z]; if (0..2).any(|a| a != along && odd[along][a] && q[a] == 0) || (along == 2 && x < n[0] && y < n[1] && (open || z > 0)) { continue; } out.push(Source { along, form: std::array::from_fn(|a| if a == along { q[a] } else { n[a] + q[a] }) }); } } } } out
    }
}
fn threads() -> usize { std::thread::available_parallelism().map_or(1, |v| v.get()).min(4) }

/// Integrals over one cell of length 1 with exp(−x·distance).
struct Fade { /** From the near side: ∫ e⁻ˣᵗ dt and ∫ t e⁻ˣᵗ dt. */ one: C, first: C, /** Between two points in the cell: both even, both rising, and a rising one that sees an even one on its far side less on its near side. */ same: C, rise: C, side: C }
impl Fade {
    fn new(x: C) -> Fade {
        if x.norm() > 1.0 { let e = (-x).exp(); let one = (1.0 - e) / x; let first = (one - e) / x; let back = one - first; return Fade { one, first, same: 2.0 * (1.0 - one) / x, rise: 2.0 / (3.0 * x) + first / (x * x) - (1.0 / x + 1.0 / (x * x)) * back, side: (first - back) / x }; }
        let mut f = Fade { one: O, first: O, same: O, rise: O, side: O }; let mut p = C::new(1.0, 0.0); for n in 0..18 { let m = n as f64; f.one += p / (m + 1.0); f.first += p / (m + 2.0); f.same += p * (2.0 / ((m + 1.0) * (m + 2.0))); f.rise += p * (4.0 / ((m + 1.0) * (m + 2.0) * (m + 3.0) * (m + 4.0)) + 2.0 / ((m + 2.0) * (m + 3.0) * (m + 4.0))); f.side -= p / ((m + 2.0) * (m + 3.0)); p *= -x / (m + 1.0); } f
    }
    /// A form against exp(−x · distance from the near side), and from the far side.
    fn near(&self, f: Form) -> C { match f { Same => self.one, Rises => self.first, Falls => self.one - self.first } }
    fn far(&self, f: Form) -> C { match f { Same => self.one, Falls => self.first, Rises => self.one - self.first } }
    fn both(&self, a: Form, b: Form) -> C { match (a, b) { (Same, Same) => self.same, (Same, _) | (_, Same) => self.same / 2.0, _ if a == b => self.rise, _ => self.same / 2.0 - self.rise } }
}
/// ∫ of the product of two forms over a cell of length 1.
fn overlap(a: Form, b: Form) -> f64 { match (a, b) { (Same, Same) => 1.0, (Same, _) | (_, Same) => 0.5, _ if a == b => 1.0 / 3.0, _ => 1.0 / 6.0 } }

/// The current that sources drive in a plate, as a sum over waves along it. The waves do not mix, and each has a simple form in depth: a way straight on, and ways over the upper and the lower face.
/// Currents that circle in upright planes are turned back completely by both faces. Those that lie flat leak a part of their field into the air.
struct Waves<'a> { c: &'a Cells, thick: f64, /** iωμσ */ k2: C, /** The flaw repeats at this distance, so far that it hardly feels its neighbours: three times its largest size changes the result by less than 0.5 % between 100 Hz and 100 kHz. */ wide: f64, /** Finest waves along x and y, in radians per metre. */ sharp: [f64; 2] }
impl Waves<'_> {
    /// A wave seen by all forms of one axis: its slope, how much it counts, and its integrals over them, for even and odd sources.
    fn seen(&self, a: usize, k: usize) -> (f64, f64, [Vec<f64>; 2]) {
        let long = 2.0 * self.c.face[a][self.c.n[a]] + self.wide; let u = 2.0 * PI * k as f64 / long; let one: Vec<[C; 3]> = self.c.face[a].windows(2).map(|f| { let h = f[1] - f[0]; let w = Fade::new(C::new(0.0, -u * h)); let turn = C::from_polar(h, u * f[0]); [Same, Falls, Rises].map(|f| turn * w.near(f)) }).collect();
        let all: Vec<C> = forms(self.c.n[a]).iter().map(|p| p.iter().map(|(k, f)| one[*k][*f as usize]).sum()).collect(); (u, if k == 0 { 2.0 } else { 4.0 } / long, [all.iter().map(|v| v.re).collect(), all.iter().map(|v| v.im).collect()])
    }
    /// The equations of one case after the other: for each pair of sources, how much current the second one drives where the first one is.
    fn equations(&self, cases: &[(Vec<Source>, [[bool; 2]; 3])]) -> Vec<Vec<C>> {
        let (n, face, thick) = (self.c.n, &self.c.face[2], self.thick); let many: [usize; 2] = std::array::from_fn(|a| (self.sharp[a] * (2.0 * self.c.face[a][n[a]] + self.wide) / (2.0 * PI)).ceil() as usize); let h: Vec<f64> = (0..n[2]).map(|i| self.c.size(2, i)).collect();
        let ys: Vec<_> = (0..=many[1]).map(|k| self.seen(1, k)).collect(); let (deep, fy) = (forms(n[2]), forms(n[1]).len()); let nz = deep.len(); let ends: Vec<usize> = cases.iter().scan(0, |s, c| { *s += c.0.len() * c.0.len(); Some(*s) }).collect(); let size = *ends.last().unwrap_or(&0);
        // Pairs of directions that belong together: which forms they have in y and z. The other pairs follow by turning them around.
        let pairs = [(0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2)]; let of = |a: usize, along: usize| if a == along { 0..n[a] } else { n[a]..2 * n[a] + 1 };
        let work = |first: usize| -> Vec<C> { let mut out = vec![O; size]; let mut sum = vec![O; 12 * fy * fy * nz * nz]; let mut table: [Vec<C>; 6] = std::array::from_fn(|_| vec![O; nz * nz]);
            for p in (first..=many[0]).step_by(threads()) { let (u, wx, xs) = self.seen(0, p); sum.fill(O);
                for (k, (v, wy, ys)) in ys.iter().enumerate() { let kk = (u * u + v * v).max(1e-6 / (self.wide * self.wide)); let s = kk.sqrt(); let g = (kk + self.k2).sqrt(); let far = (-2.0 * g * thick).exp(); let leak = (g - s) / (g + s); let (closed, open) = (1.0 / (2.0 * g * (1.0 - far)), 1.0 / (2.0 * g * (1.0 - leak * leak * far))); // The wave without a direction stands for all long ones around it, in every direction.
                    let (cx, cy) = if k + p == 0 { (0.5, 0.5) } else { (u * u / kk, v * v / kk) };
                    // Each form against the way to the upper face and to the lower one.
                    let fade: Vec<Fade> = h.iter().map(|h| Fade::new(g * h)).collect(); let near: Vec<[C; 3]> = fade.iter().zip(&h).map(|(f, h)| [Same, Falls, Rises].map(|t| f.near(t) * h)).collect(); let back: Vec<[C; 3]> = fade.iter().zip(&h).map(|(f, h)| [Same, Falls, Rises].map(|t| f.far(t) * h)).collect();
                    let down: Vec<C> = face.iter().map(|d| (-g * d).exp()).collect(); let up: Vec<C> = face.iter().map(|d| (-g * (thick - d)).exp()).collect(); let step: Vec<C> = h.iter().map(|h| (-g * h).exp()).collect(); let through = (-g * thick).exp();
                    let top: Vec<C> = deep.iter().map(|p| p.iter().map(|(k, f)| down[*k] * near[*k][*f as usize]).sum()).collect(); let low: Vec<C> = deep.iter().map(|p| p.iter().map(|(k, f)| up[*k + 1] * back[*k][*f as usize]).sum()).collect();
                    // Sources further down, seen from the upper side of each cell. Straight on, only the way between the two cells counts.
                    let mut gaps = vec![C::new(1.0, 0.0); n[2] * n[2]]; for i in 0..n[2] { for j in i + 2..n[2] { gaps[i * n[2] + j] = gaps[i * n[2] + j - 1] * step[j - 1]; } }
                    // Two forms: even product, way straight on, way over both faces, and the same two when a source above counts negative.
                    let pair = |a: &Part, b: &Part| -> (f64, C, C, C, C) { let mut o = (0.0, O, O, O, O); for (i, f) in a { for (j, e) in b { let (x, y) = (*f as usize, *e as usize); match i.cmp(j) {
                        std::cmp::Ordering::Less => { let w = back[*i][x] * near[*j][y] * gaps[i * n[2] + j]; let t = down[*i] * near[*i][x] * up[*j + 1] * back[*j][y] * through; o.1 += w; o.2 += t; o.3 += w; o.4 += t; }
                        std::cmp::Ordering::Greater => { let w = back[*j][y] * near[*i][x] * gaps[j * n[2] + i]; let t = down[*j] * near[*j][y] * up[*i + 1] * back[*i][x] * through; o.1 += w; o.2 += t; o.3 -= w; o.4 -= t; }
                        std::cmp::Ordering::Equal => { let q = h[*i] * h[*i]; o.0 += h[*i] * overlap(*f, *e); o.1 += q * fade[*i].both(*f, *e); let turned = |v: C| if *e == Same { match f { Rises => v, Falls => -v, Same => O } } else { O }; o.3 += turned(q * fade[*i].side); let x = g * h[*i]; if x.re < 30.0 { let grow = Fade::new(-x); o.2 += q * far * grow.both(*f, *e); o.4 += turned(q * far * grow.side); } } } } } o };
                    for (t, (a, b)) in pairs.iter().enumerate() { if t == 1 { continue; } if t == 3 { continue; } for i in of(2, *a) { for j in of(2, *b) { if t < 3 && j < i { continue; } let (same, w, over, wt, ot) = pair(&deep[i], &deep[j]); let (up, lo) = (top[i] * top[j], low[i] * low[j]); let k = i * nz + j;
                        if t == 0 { let round = same - g * g * closed * (w + over + up + lo); let flat = same - self.k2 * open * (w + leak * leak * over + leak * (up + lo)); let (x, y, xy) = (round * cx + flat * cy, round * cy + flat * cx, (flat - round) / kk); for k in [k, j * nz + i] { table[0][k] = x; table[1][k] = y; table[3][k] = xy; } }
                        else if t == 2 { let v = kk * closed * (w + over - up - lo); table[2][k] = v; table[2][j * nz + i] = v; } else { table[t][k] = g * closed * (ot - wt + lo - up); } } } if t == 4 { let (x, y) = table.split_at_mut(5); y[0].copy_from_slice(&x[4]); } }
                    for (t, (a, b)) in pairs.iter().enumerate() { let turn = t == 3 || t == 5; for o in 0..2 { for y in of(1, *a) { for w in of(1, *b) { let c = wy * ys[o][w] * if turn { v * ys[1 - o][y] * if o == 0 { -1.0 } else { 1.0 } } else { ys[o][y] }; if c == 0.0 { continue; } let to = &mut sum[(((t * 2 + o) * fy + y) * fy + w) * nz * nz..][..nz * nz]; for i in of(2, *a) { for j in of(2, *b) { to[i * nz + j] += table[t][i * nz + j] * c; } } } } } }
                }
                for ((list, odd), end) in cases.iter().zip(&ends) { let many = list.len(); let out = &mut out[end - many * many..*end]; for (i, a) in list.iter().enumerate() { for (j, b) in list.iter().enumerate().skip(i) { let t = match (a.along, b.along) { (x, y) if x == y => x, (x, y) => x + y + 2 }; let o = odd[b.along].map(|v| v as usize);
                    let x = xs[o[0]][b.form[0]] * if t == 3 || t == 4 { u * xs[1 - o[0]][a.form[0]] * if o[0] == 0 { -1.0 } else { 1.0 } } else { xs[o[0]][a.form[0]] }; out[i * many + j] += sum[((((t * 2 + o[1]) * fy + a.form[1]) * fy + b.form[1]) * nz + a.form[2]) * nz + b.form[2]] * (wx * x); } } }
            } out };
        let mut all = { let work = &work; std::thread::scope(|s| { let others: Vec<_> = (1..threads()).map(|t| s.spawn(move || work(t))).collect(); let mut all = work(0); for o in others { for (a, b) in all.iter_mut().zip(o.join().unwrap()) { *a += b; } } all }) };
        // Sharp edges of the sources need waves of any length. Beyond the finest one, what is left of each source is only itself, unless the wave runs along it: so that part is added as a whole.
        let whole = |a: usize| -> Vec<f64> { let f = forms(n[a]); let mut out = vec![0.0; f.len() * f.len()]; for (i, p) in f.iter().enumerate() { for (j, q) in f.iter().enumerate() { out[i * f.len() + j] = p.iter().flat_map(|a| q.iter().map(move |b| (a, b))).filter(|(a, b)| a.0 == b.0).map(|(x, y)| self.c.size(a, x.0) * overlap(x.1, y.1)).sum(); } } out };
        let summed = |a: usize| -> [Vec<f64>; 2] { let m = forms(n[a]).len(); let mut out = [vec![0.0; m * m], vec![0.0; m * m]]; for k in 0..=many[a] { let (_, w, f) = self.seen(a, k); for (out, f) in out.iter_mut().zip(&f) { for i in 0..m { for j in 0..m { out[i * m + j] += w * f[i] * f[j]; } } } } out };
        let (full, sum) = ([whole(0), whole(1), whole(2)], [summed(0), summed(1)]); for ((list, odd), end) in cases.iter().zip(&ends) { let many = list.len(); let out = &mut all[end - many * many..*end]; for (i, a) in list.iter().enumerate() { for (j, b) in list.iter().enumerate().skip(i).filter(|(_, b)| b.along == a.along) {
            let at = |k: usize| a.form[k] * forms(n[k]).len() + b.form[k]; let (x, y) = (full[0][at(0)], full[1][at(1)]); let seen = |k: usize| sum[k][odd[a.along][k] as usize][at(k)]; out[i * many + j] += full[2][at(2)] * match a.along { 0 => x * (y - seen(1)), 1 => y * (x - seen(0)), _ => x * y - seen(0) * seen(1) }; } } }
        let mut out = vec![]; for (list, _) in cases.iter().rev() { let n = list.len(); let mut m = all.split_off(all.len() - n * n); for i in 0..n { for j in 0..i { m[i * n + j] = m[j * n + i]; } } out.push(m); } out.reverse(); out
    }
}

/// The plate and the flaw in it: conductivity, upper face, thickness, and the two corners of the flaw.
fn parts(p: &Problem) -> Result<(f64, f64, f64, [f64; 3], [f64; 3]), String> {
    let [plate, flaw] = &p.fill[..] else { return Err("The method “slot” needs one plate and one flaw.".into()) }; let (Shape::Block { .. }, Shape::Block { .. }) = (&plate.shape, &flaw.shape) else { return Err("The method “slot” takes only blocks.".into()) }; if !flaw.flaw { return Err("The method “slot” needs a plate that conducts, and then a flaw in it.".into()); }
    let (a, b) = (plate.shape.bounds(), flaw.shape.bounds()); if (0..3).any(|i| b.1[i] <= b.0[i]) { return Err("The flaw is empty.".into()); } if b.0[2] <= a.0[2] { return Err("The method “slot” needs metal below the flaw.".into()); } Ok((plate.hold, a.1[2], a.1[2] - a.0[2], b.0, b.1))
}
pub fn solve(p: &Problem, eq: &Equation) -> Result<Report, String> {
    if !eq.quiet() { return Err("The method “slot” needs the equation for currents.".into()); } p.only(&["fill", "magnets", "scan"])?; if p.frames.is_some() || p.probes.iter().any(|q| !matches!(q, Probe::Resistance { .. } | Probe::Inductance { .. })) { return Err("The method “slot” gives only resistance and inductance.".into()); }
    p.flaws()?; let coil = coil(p)?; let omega = turning(coil)?; let (sigma, top, thick, lo, hi) = parts(p)?; let at = places(p, coil)?; if at.iter().any(|a| a[2] != at[0][2]) { return Err("The coil must keep its height during a scan.".into()); }
    // The formula knows no edges of the plate. After four depths, hardly anything is left of the currents.
    let reach = coil.outer + 4.0 * (2.0 / (omega * super::fields::MU0 * sigma)).sqrt(); let plate = p.fill[0].shape.bounds(); if at.iter().any(|a| (0..2).any(|i| a[i] - reach < plate.0[i] || a[i] + reach > plate.1[i])) { return Err(format!("The method “slot” is for a wide plate. It must reach at least {:.1} mm beyond the middle of the coil.", reach * 1e3)); }
    // Along each axis, the first cell at an edge is as small as the smallest range of `fine` asks for.
    let first = |a: usize| p.space.fine.iter().filter(|f| f.0 == a).map(|f| f.3).fold(p.space.cell, f64::min); if !(p.space.growth >= 1.0) || (0..3).any(|a| !(first(a) > 0.0)) { return Err("The cells of the flaw are empty.".into()); }
    let c = { let grid = |a: usize, length: f64, both: bool| -> Vec<f64> { let mut s = 0.0; std::iter::once(0.0).chain(cells(length, first(a), p.space.growth, p.space.cell, both).into_iter().map(|h| { s += h; s })).collect() }; let deep = top - hi[2]; let face = [grid(0, (hi[0] - lo[0]) / 2.0, false), grid(1, (hi[1] - lo[1]) / 2.0, false), grid(2, hi[2] - lo[2], true).into_iter().map(|z| z + deep).collect()]; let n = std::array::from_fn(|a| face[a].len() - 1); Cells { face, n } };
    if c.n.iter().product::<usize>() > 1000 { return Err("There are too many cells for this method. Use larger ones.".into()); } let middle: [f64; 2] = std::array::from_fn(|a| (lo[a] + hi[a]) / 2.0);
    // The potential of the coil depends only on depth and distance from its axis. It is worked out on fine steps and read by cubic pieces in between.
    let rule = crate::math::gauss(4); let points: [Vec<(usize, f64, f64, f64)>; 3] = std::array::from_fn(|a| (0..c.n[a]).flat_map(|k| { let (from, h) = (c.face[a][k], c.size(a, k)); rule.iter().map(move |(x, w)| { let t = 0.5 + 0.5 * x; (k, t, from + t * h, w * h / 2.0) }) }).collect()); let depths: Vec<f64> = points[2].iter().map(|p| p.2).collect();
    let step = coil.outer / 100.0; let far = at.iter().map(|a| ((a[0] - middle[0]).abs() + (hi[0] - lo[0]) / 2.0).hypot((a[1] - middle[1]).abs() + (hi[1] - lo[1]) / 2.0)).fold(0.0, f64::max); let rows: Vec<f64> = (0..(far / step) as usize + 4).map(|i| i as f64 * step).collect(); let around = Coil { center: at[0], ..coil.clone() }.inside(omega, sigma, top, thick, &depths, &rows)?;
    let read = |r: f64, i: usize| { let k = (r / step) as usize; let u = r / step - k as f64; let v = |j: usize| if k + j == 0 { -around[1][i] } else { around[k + j - 1][i] }; -v(0) * (u * (u - 1.0) * (u - 2.0) / 6.0) + v(1) * ((u * u - 1.0) * (u - 2.0) / 2.0) - v(2) * (u * (u + 1.0) * (u - 2.0) / 2.0) + v(3) * (u * (u * u - 1.0) / 6.0) };
    // What drives the sources, for each case and each place: the potential along each of them.
    let cases: Vec<_> = [[false, false], [true, false], [false, true], [true, true]].into_iter().map(|case| (c.sources(case), odd(case))).collect(); let all = [forms(c.n[0]), forms(c.n[1]), forms(c.n[2])]; let mut drive: Vec<Vec<Vec<C>>> = cases.iter().map(|_| vec![]).collect();
    for at in &at {
        // The potential along x and y in all points, split into the four cases.
        let many = points.each_ref().map(|p| p.len()); let mut fields = vec![[[O; 2]; 4]; many.iter().product()];
        for (j, y) in points[1].iter().enumerate() { for (i, x) in points[0].iter().enumerate() { for m in 0..4 { let d = [if m & 1 == 1 { -x.2 } else { x.2 } + middle[0] - at[0], if m & 2 == 2 { -y.2 } else { y.2 } + middle[1] - at[1]]; let r = d[0].hypot(d[1]); if r == 0.0 { continue; }
            for z in 0..many[2] { let a = read(r, z) / r * (x.3 * y.3 * points[2][z].3 / 4.0); for (f, (_, odd)) in fields[(z * many[1] + j) * many[0] + i].iter_mut().zip(&cases) { for (k, v) in [(0, -a * d[1]), (1, a * d[0])] { f[k] += if (m & 1 == 1 && odd[k][0]) != (m & 2 == 2 && odd[k][1]) { -v } else { v }; } } } } } }
        for (n, (list, _)) in cases.iter().enumerate() { drive[n].push(list.iter().map(|s| { if s.along == 2 { return O; } let part: [&Part; 3] = std::array::from_fn(|a| &all[a][s.form[a]]); let inside = |a: usize| part[a].iter().flat_map(move |(k, f)| (4 * k..4 * k + 4).map(move |i| (i, *f))); let mut sum = O;
            for (l, fz) in inside(2) { for (j, fy) in inside(1) { for (i, fx) in inside(0) { sum += fields[(l * many[1] + j) * many[0] + i][n][s.along] * (fx.at(points[0][i].1) * fy.at(points[1][j].1) * fz.at(points[2][l].1)); } } } sum }).collect()); }
    }
    let strong = |k: usize| drive[k].iter().flatten().map(|v| v.norm()).fold(0.0, f64::max); let most = (0..4).map(strong).fold(0.0, f64::max); let (cases, drive): (Vec<_>, Vec<_>) = cases.into_iter().zip(&drive).enumerate().filter(|(k, _)| strong(*k) > 1e-10 * most).map(|(_, v)| v).unzip();
    let k2 = C::new(0.0, omega * MU0 * sigma); let slim = |a: usize| c.face[a].windows(2).map(|f| f[1] - f[0]).fold(f64::INFINITY, f64::min); let waves = Waves { c: &c, thick, k2, wide: 3.0 * (0..3).map(|a| hi[a] - lo[a]).fold(0.0, f64::max), sharp: [0, 1].map(|a| 2.0 * PI * 2.0 / slim(a)) }; let mut change = vec![O; at.len()];
    for ((list, m), drive) in cases.iter().map(|c| &c.0).zip(waves.equations(&cases)).zip(drive) { let n = list.len(); let x = Mat::<C>::from_fn(n, n, |i, j| m[i * n + j]).partial_piv_lu().solve(Mat::<C>::from_fn(n, at.len(), |i, j| drive[j][i])); for (j, z) in change.iter_mut().enumerate() { *z -= 4.0 * omega * omega * sigma * (0..n).map(|i| x[(i, j)] * drive[j][i]).sum::<C>(); } }
    if change.iter().any(|z| !z.is_finite()) { return Err("The equations of the flaw have no solution.".into()); } let clean = Coil { center: at[0], ..coil.clone() }.plate(omega, sigma, top, thick)?;
    Ok(Report { method: p.method.clone(), cells: 4 * c.n.iter().product::<usize>(), nodes: [2 * c.n[0] + 1, 2 * c.n[1] + 1, c.n[2] + 1], dt: 1.0, steps: at.len(), times: (0..at.len()).map(|k| (k + 1) as f64).collect(), places: p.scan.clone(),
        probes: p.probes.iter().map(|q| Series { probe: q.clone(), values: change.iter().map(|z| { let of = |flaw: bool| if flaw { *z } else { clean + z }; match *q { Probe::Resistance { flaw } => of(flaw).re, Probe::Inductance { flaw } => of(flaw).im / omega, _ => f64::NAN } }).collect() }).collect(), ..Default::default() })
}
