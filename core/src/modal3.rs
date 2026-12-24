//! Layer modes in three dimensions for any product basis in x and y.
//!
//! The unknowns are Ex, Ey and the integrals of Hx, Hy against the same functions. Written this way, three methods differ only in their basis:
//! harmonics of a stretched coordinate (adaptive resolution), finite elements (eigenmode expansion) and the modes of a window with absorbing
//! walls (aperiodic, for single objects). Permittivity follows Li's crossed rules: the inverse rule along the field, the plain rule across it.
use crate::{crossed::{crossed_orders, incident, reciprocal}, math::*, outcome::*, scene::*, solid::*, tensor::*};
use faer::prelude::*;
use std::{f64::consts::PI, rc::Rc};

enum Form { Line { line: Line, /** Coefficients of each basis function. */ v: CMat, w: CMat }, Stretch { knots: Vec<f64>, k: Vec<f64> } }
/// Basis along one axis: functions V (continuous) and W (line elements), with the derivative d from V to W, sampled at quadrature points.
struct Axis { form: Form, star: bool, x: Vec<f64>, /** Weights of V products, W products and plain integrals of W. */ mv: Vec<c64>, mw: Vec<c64>, plain: Vec<f64>, v: CMat, w: CMat, d: CMat, gv: CMat, gw: CMat, /** Modes of a uniform medium: coefficients and derivative eigenvalue. */ uv: CMat, uw: CMat, k: Vec<c64> }
/// Slope at the walls of the stretched coordinate, relative to an unstretched one.
const SLOPE: f64 = 0.06;
fn stretch(knots: &[f64], u: f64) -> (f64, f64) { let i = knots.partition_point(|k| *k <= u).clamp(1, knots.len() - 1); let (a, l) = (knots[i - 1], knots[i] - knots[i - 1]); let t = 2.0 * PI * (u - a) / l; (u - (1.0 - SLOPE) * l / (2.0 * PI) * t.sin(), 1.0 - (1.0 - SLOPE) * t.cos()) }
fn unstretch(knots: &[f64], x: f64) -> f64 { let (mut a, mut b) = (knots[0], knots[knots.len() - 1]); for _ in 0..60 { let m = (a + b) / 2.0; if stretch(knots, m).0 < x { a = m } else { b = m } } (a + b) / 2.0 }

impl Axis {
    fn bar(&self, z: c64) -> c64 { if self.star { z.conj() } else { z } }
    fn dual(&self, m: &CMat) -> CMat { if self.star { m.adjoint().to_owned() } else { m.transpose().to_owned() } }
    fn finish(mut self, modes: bool) -> Result<Axis, String> {
        let gram = |s: &Axis, f: &CMat, w: &[c64]| &s.dual(f) * &row_scale(w, f); self.gv = gram(&self, &self.v, &self.mv); self.gw = gram(&self, &self.w, &self.mw); if !modes { return Ok(self); }
        let (nv, nw) = (self.v.ncols(), self.w.ncols()); let k = &(&self.dual(&self.d) * &self.gw) * &self.d; let (l, u) = eig(&(&inv(&self.gv) * &k))?; let l = settled(l); let mut uv: CMat = Mat::zeros(nv, nw); let mut uw: CMat = Mat::zeros(nw, nw); let du = &self.d * &u; let mut ks = vec![ZERO; nw];
        for j in 0..nv { let q = wave_sqrt(l[j]); for i in 0..nv { uv[(i, j)] = u[(i, j)]; } if q.norm() < 1e-5 { let one = to_vec(&crate::math::solve(&self.gw, &(&self.dual(&self.w) * &Mat::from_fn(self.x.len(), 1, |i, _| self.mw[i] * self.stretch_at(i))))); for i in 0..nw { uw[(i, j)] = one[i]; } } else { ks[j] = q; for i in 0..nw { uw[(i, j)] = du[(i, j)] / q; } } } self.uv = uv; self.uw = uw; self.k = ks; Ok(self)
    }
    fn stretch_at(&self, i: usize) -> c64 { (self.mv[i] / self.mw[i]).sqrt() }
    fn from_line(line: Line, v: CMat, w: CMat, star: bool, extra: usize) -> Axis {
        let p = line.el.p; let g = gauss(p + extra); let (mut x, mut mv, mut mw, mut plain) = (vec![], vec![], vec![], vec![]); let (nv, nw) = line.sizes(); let nq = g.len() * line.count(); let (mut bv, mut bw): (CMat, CMat) = (Mat::zeros(nq, nv), Mat::zeros(nq, nw));
        for e in 0..line.count() { let h = line.cuts[e + 1] - line.cuts[e]; for (t, wt) in &g { let r = x.len(); let s = line.stretch(e, *t); x.push(line.cuts[e] + h * (t + 1.0) / 2.0); mv.push(s * (wt * h / 2.0)); mw.push(s.inv() * (wt * h / 2.0)); plain.push(wt * h / 2.0); for (i, f) in line.el.v(*t).into_iter().enumerate() { bv[(r, e * p + i)] = c(f); } for (i, f) in line.el.w(*t).into_iter().enumerate() { bw[(r, e * p + i)] = c(f * 2.0 / h); } } }
        let z: CMat = Mat::zeros(0, 0); Axis { x, mv, mw, plain, v: &bv * &v, w: &bw * &w, d: z.clone(), gv: z.clone(), gw: z.clone(), uv: z.clone(), uw: z, k: vec![], star, form: Form::Line { line, v, w } }
    }
    /// All functions of a finite-element line that repeats with a Bloch phase.
    fn elements(cuts: Vec<f64>, p: usize, k: f64) -> Result<Axis, String> {
        let period = cuts[cuts.len() - 1] - cuts[0]; let line = Line::new(p, cuts, 0, 0.0, Some(k * period), false)?; let n = line.sizes().1; let ph = cis(k * period); let v = Mat::from_fn(n + 1, n, |i, j| if i == j { ONE } else if i == n && j == 0 { ph } else { ZERO }); let mut a = Axis::from_line(line, v, eye(n), true, 2 * p + 10); a.d = Mat::from_fn(n, n, |i, j| if i == j { -ONE } else if j == (i + 1) % n { if j == 0 { ph } else { ONE } } else { ZERO }); if n == 1 { a.d[(0, 0)] = ph - 1.0; } a.finish(true)
    }
    /// Polynomials on a few elements between absorbing ends. The elements meet at the walls of the shapes, where the field has its kinks.
    /// `weight` is the index inside the shapes: the orders come in whole steps, and a further element where the wave is shortest fills the gaps between them.
    fn window(mut cuts: Vec<f64>, thick: f64, count: usize, weight: &dyn Fn(f64) -> f64) -> Result<Axis, String> {
        let n = cuts.len() + 1; let (p, more) = (3..=8).flat_map(|p| (0..=2).map(move |m| (p, m))).filter(|(p, m)| *m == 2 || *p == 3).min_by_key(|(p, m)| ((p * (n + m)).abs_diff(count), *p)).unwrap();
        for _ in 0..more { let i = (0..cuts.len() - 1).max_by(|a, b| { let l = |i: usize| (cuts[i + 1] - cuts[i]) * weight((cuts[i] + cuts[i + 1]) / 2.0); l(*a).total_cmp(&l(*b)) }).unwrap(); cuts.insert(i + 1, (cuts[i] + cuts[i + 1]) / 2.0); } let line = Line::new(p, cuts, 1, thick, None, true)?; let o: Vec<usize> = (0..line.k.len()).collect(); let own: Vec<usize> = o.iter().copied().filter(|i| line.k[*i] != ZERO).collect();
        let (v, w) = (Mat::from_fn(line.tv.nrows(), own.len(), |i, j| line.tv[(i, own[j])]), line.tw.clone()); let k = line.k.clone(); let d = Mat::from_fn(o.len(), own.len(), |i, j| if i == own[j] { k[i] } else { ZERO });
        let uv = Mat::from_fn(own.len(), o.len(), |i, j| if own[i] == j { ONE } else { ZERO }); let uw = eye(o.len()); let mut a = Axis::from_line(line, v, w, false, 14); a.d = d; let mut a = a.finish(false)?; a.uv = uv; a.uw = uw; a.k = k; Ok(a)
    }
    fn stretched(period: f64, walls: Vec<f64>, k0: f64, m: usize) -> Result<Axis, String> {
        let mut knots = walls; knots.sort_by(f64::total_cmp); knots.dedup_by(|a, b| (*a - *b).abs() < 1e-6 * period); let a = knots.first().copied().unwrap_or(-period / 2.0); let knots: Vec<f64> = if knots.is_empty() { vec![a, a + period] } else { knots.retain(|k| *k < a + period * (1.0 - 1e-6)); knots.into_iter().chain([a + period]).collect() };
        let k: Vec<f64> = (0..2 * m + 1).map(|i| k0 + 2.0 * PI / period * (i as f64 - m as f64)).collect(); let (mut x, mut us, mut mv, mut mw, mut plain) = (vec![], vec![], vec![], vec![], vec![]); let g = gauss(10);
        for s in knots.windows(2) { let l = s[1] - s[0]; let n = 3 + (m as f64 * 1.5 * l / period).ceil() as usize; for i in 0..n { for (t, w) in &g { let u = s[0] + l * (i as f64 + (t + 1.0) / 2.0) / n as f64; let (p, d) = stretch(&knots, u); let w = w * l / n as f64 / 2.0; us.push(u); x.push(p); mv.push(c(w * d)); mw.push(c(w / d)); plain.push(w); } } }
        let f = Mat::from_fn(us.len(), k.len(), |i, j| cis(k[j] * us[i])); let z: CMat = Mat::zeros(0, 0); let d = diag(&k.iter().map(|k| I * *k).collect::<Vec<_>>()); Axis { form: Form::Stretch { knots, k }, star: true, x, mv, mw, plain, v: f.clone(), w: f, d, gv: z.clone(), gw: z.clone(), uv: z.clone(), uw: z, k: vec![] }.finish(true)
    }
    /// Physical values of V and W at x; none where the coordinate is absorbing or outside.
    fn at(&self, x: f64) -> Option<(Vec<c64>, Vec<c64>)> {
        match &self.form {
            Form::Stretch { knots, k } => { let p = knots[knots.len() - 1] - knots[0]; let n = ((x - knots[0]) / p).floor(); let u = unstretch(knots, x - n * p); let d = stretch(knots, u).1; let f: Vec<c64> = k.iter().map(|k| cis(k * (u + n * p))).collect(); let w = f.iter().map(|v| v / d).collect(); Some((f, w)) }
            Form::Line { line, v, w } => { let (a, b) = (line.cuts[0], line.cuts[line.count()]); let (x, ph) = match line.phase { Some(q) => { let n = ((x - a) / (b - a)).floor(); (x - n * (b - a), cis(q * n)) } None => (x, ONE) }; if x < a || x > b { return None; } let e = line.cuts.partition_point(|c| *c <= x).clamp(1, line.count()) - 1; if line.absorbing(e) { return None; }
                let h = line.cuts[e + 1] - line.cuts[e]; let t = 2.0 * (x - line.cuts[e]) / h - 1.0; let p = line.el.p; let run = |m: &CMat, f: Vec<f64>, s: f64| -> Vec<c64> { (0..m.ncols()).map(|j| f.iter().enumerate().map(|(i, f)| m[(e * p + i, j)] * (f * s)).sum::<c64>() * ph).collect() }; Some((run(v, line.el.v(t), 1.0), run(w, line.el.w(t), 2.0 / h))) }
        }
    }
    /// Plane-wave coefficients of V and W for the given wave numbers, averaged over the period.
    fn to_waves(&self, ks: &[f64], period: f64) -> (CMat, CMat) { let f = |w: &dyn Fn(usize) -> c64| Mat::from_fn(ks.len(), self.x.len(), |i, q| cis(-ks[i] * self.x[q]) * w(q) / period); (&f(&|q| self.mv[q]) * &self.v, &f(&|q| c(self.plain[q])) * &self.w) }
}

struct Slab { w: CMat, winv: CMat, v: CMat, g: Vec<c64>, z: Rc<CMat> }
/// Rows of points with the same media, for the inverse rule: the inverse matrix along the row and the points that share it.
struct Strip { inverse: CMat, rows: Vec<usize>, eps: Vec<c64> }
pub struct Modal { ax: [Axis; 2], dx: CMat, dy: CMat, ix: CMat, iy: CMat, curl: [CMat; 4], n: [usize; 4] }
fn kron(a: &CMat, b: &CMat) -> CMat { let (p, q) = (a.nrows(), a.ncols()); Mat::from_fn(p * b.nrows(), q * b.ncols(), |i, j| a[(i % p, j % q)] * b[(i / p, j / q)]) } // The first factor runs fastest.
fn stack(m: [&CMat; 4]) -> CMat { let (r, k) = (m[0].nrows(), m[0].ncols()); Mat::from_fn(r + m[2].nrows(), k + m[1].ncols(), |i, j| match (i < r, j < k) { (true, true) => m[0][(i, j)], (true, false) => m[1][(i, j - k)], (false, true) => m[2][(i - r, j)], _ => m[3][(i - r, j - k)] }) }
fn admit(e: c64, kx: c64, ky: c64) -> [c64; 4] { let g = root(e - kx * kx - ky * ky); [-kx * ky / g, (kx * kx - e) / g, (e - ky * ky) / g, kx * ky / g] }
fn root(z: c64) -> c64 { let g = wave_sqrt(z); if g.norm() < 1e-7 { c64::new(1e-7, 1e-7) } else { g } }

impl Modal {
    fn new(x: Axis, y: Axis) -> Modal {
        let (vx, wx, vy, wy) = (x.v.ncols(), x.w.ncols(), y.v.ncols(), y.w.ncols()); let (dx, dy) = (kron(&x.d, &eye(vy)), kron(&eye(vx), &y.d)); let (ix, iy) = (kron(&inv(&x.gw), &inv(&y.gv)), kron(&inv(&x.gv), &inv(&y.gw)));
        // Hz = −i (∂x Ey − ∂y Ex) on W ⊗ W.
        let mz = kron(&x.gw, &y.gw); let (cx, cy) = (kron(&x.d, &eye(wy)), kron(&eye(wx), &y.d)); let (sx, sy) = (&x.dual(&cx) * &mz, &x.dual(&cy) * &mz); let curl = [scale(&(&sx * &cy), -ONE), &sx * &cx, scale(&(&sy * &cy), -ONE), &sy * &cx]; Modal { ax: [x, y], dx, dy, ix, iy, curl, n: [vx, wx, vy, wy] }
    }
    /// Unknowns of Ex and Ey.
    fn sizes(&self) -> (usize, usize) { (self.n[1] * self.n[2], self.n[0] * self.n[3]) }
    /// Inverse rule along axis a for the media given at (point along a, point across).
    fn strips(&self, a: usize, eps: &dyn Fn(usize, usize) -> c64) -> Vec<Strip> {
        let (u, t) = (&self.ax[a], &self.ax[1 - a]); let mut o: Vec<Strip> = vec![]; for r in 0..t.x.len() { let row: Vec<c64> = (0..u.x.len()).map(|q| eps(q, r)).collect(); if let Some(s) = o.iter_mut().find(|s| s.eps == row) { s.rows.push(r); continue; } let w: Vec<c64> = row.iter().zip(&u.mw).map(|(e, w)| w / e).collect(); o.push(Strip { inverse: inv(&(&u.dual(&u.w) * &row_scale(&w, &u.w))), rows: vec![r], eps: row }); } o
    }
    /// Σ (matrix along a) ⊗ (V products across a), in the order of Ex or Ey.
    fn gather(&self, a: usize, list: &mut dyn Iterator<Item = (CMat, Vec<usize>)>) -> CMat {
        let t = &self.ax[1 - a]; let nt = t.v.ncols(); let mut o: Option<CMat> = None; for (m, rows) in list { let b = Mat::from_fn(nt, nt, |i, j| rows.iter().map(|r| t.bar(t.v[(*r, i)]) * t.v[(*r, j)] * t.mv[*r]).sum::<c64>()); let k = if a == 0 { kron(&m, &b) } else { kron(&b, &m) }; o = Some(match o { None => k, Some(o) => &o + &k }); } o.unwrap()
    }
    fn matrices(&self, sx: &[Strip], sy: &[Strip], eps: &dyn Fn(usize, usize) -> c64) -> (CMat, CMat, CMat) {
        let one = |a: usize, s: &[Strip]| { let g = &self.ax[a].gw; self.gather(a, &mut s.iter().map(|s| (&(g * &s.inverse) * g, s.rows.clone()))) }; let (ex, ey) = (one(0, sx), one(1, sy)); let x = &self.ax[0];
        let ez = self.gather(0, &mut sx.iter().map(|s| { let r = s.rows[0]; let w: Vec<c64> = (0..x.x.len()).map(|q| eps(q, r) * x.mv[q]).collect(); (&x.dual(&x.v) * &row_scale(&w, &x.v), s.rows.clone()) })); let z = inv(&ez); let (zx, zy) = (&z * &x.dual(&self.dx), &z * &x.dual(&self.dy));
        let p = stack([&(&self.dx * &zy), &(&self.ix - &(&self.dx * &zx)), &(&(&self.dy * &zy) - &self.iy), &scale(&(&self.dy * &zx), -ONE)]); let [a, b, c0, d] = &self.curl; (p, stack([a, &(b - &ey), &(&ex + c0), d]), z)
    }
    fn patterned(&self, p: &CMat, q: &CMat, z: CMat) -> Result<Slab, String> { let (l, w) = eig(&(p * q))?; let g: Vec<c64> = settled(l).iter().map(|v| root(*v)).collect(); let v = col_scale(&(q * &w), &g.iter().map(|g| g.inv()).collect::<Vec<_>>()); let winv = inv(&w); if !all_finite(&winv) { return Err("The layer modes are degenerate and could not be separated.".into()); } Ok(Slab { w, winv, v, g, z: Rc::new(z) }) }
    /// Modes of a uniform layer, known in closed form from the modes along each axis.
    fn uniform(&self, e: c64) -> Slab {
        let [x, y] = &self.ax; let (n1, n2) = self.sizes(); let n = n1 + n2; let (mx, my) = (x.k.len(), y.k.len()); let (ex, ey) = (kron(&x.uw, &y.uv), kron(&x.uv, &y.uw)); let mut w: CMat = Mat::zeros(n, n); let mut h: CMat = Mat::zeros(n, n); let mut g = vec![]; let mut at = 0; let full = |m: &CMat, j: usize| (0..m.nrows()).any(|i| m[(i, j)] != ZERO);
        for j in 0..my { for i in 0..mx { let m = j * mx + i; let (kx, ky) = (x.k[i], y.k[j]); let (a, b) = (full(&ex, m), full(&ey, m)); let t = admit(e, kx, ky); let q = root(e - kx * kx - ky * ky);
            for (own, col) in [(a, 0), (b, 1)] { if !own { continue; } for r in 0..n1 { if col == 0 { w[(r, at)] = ex[(r, m)]; } } for r in 0..n2 { if col == 1 { w[(n1 + r, at)] = ey[(r, m)]; } } // hx lives on the functions of Ey, hy on those of Ex.
                let (hx, hy) = (t[col], t[2 + col]); for r in 0..n2 { h[(r, at)] = hx * ey[(r, m)]; } for r in 0..n1 { h[(n2 + r, at)] = hy * ex[(r, m)]; } g.push(q); at += 1; } } }
        let mass = stack([&kron(&x.gv, &y.gw), &Mat::zeros(n2, n1), &Mat::zeros(n1, n2), &kron(&x.gw, &y.gv)]); let v = &mass * &h; let winv = inv(&w); let nz = self.n[0] * self.n[2]; let z = if nz > 0 { scale(&kron(&inv(&x.gv), &inv(&y.gv)), e.inv()) } else { Mat::zeros(0, 0) }; Slab { w, winv, v, g, z: Rc::new(z) }
    }
}

/// Part of a layer with constant media. `src` holds the particular solution driven by the undisturbed light: amplitudes of exp(±iκ(z − z0)).
struct Piece { z0: f64, h: f64, slab: Rc<Slab>, src: Option<Source>, strips: Option<Rc<(Vec<Strip>, Vec<Strip>)>>, base: c64, cut: usize }
struct Source { kappa: c64, e: [Vec<c64>; 2], h: [Vec<c64>; 2], cz: [Vec<c64>; 2] }
impl Source { fn at(&self, z: f64) -> (Vec<c64>, Vec<c64>, Vec<c64>) { let f = [(I * self.kappa * z).exp(), (-I * self.kappa * z).exp()]; let mix = |v: &[Vec<c64>; 2]| v[0].iter().zip(&v[1]).map(|(a, b)| a * f[0] + b * f[1]).collect(); (mix(&self.e), mix(&self.h), mix(&self.cz)) } }
/// Solution of the whole stack: amplitudes of both directions in every piece.
struct Waves { a: Vec<Vec<c64>>, b: Vec<Vec<c64>>, top: Vec<c64>, bottom: Vec<c64> }
fn plus(a: &[c64], b: &[c64], s: f64) -> Vec<c64> { a.iter().zip(b).map(|(a, b)| a + b * s).collect() }
/// `top` and `bottom` map E to the H of waves that leave the stack; `rhs` is twice the H of the arriving light.
fn cascade(pieces: &[Piece], top: &CMat, bottom: &CMat, rhs: &[c64]) -> Result<Waves, String> {
    let n = top.ncols(); let mut y = bottom.clone(); let mut g = vec![ZERO; n]; let mut keep = vec![];
    for p in pieces.iter().rev() {
        let s = &p.slab; let x: Vec<c64> = s.g.iter().map(|g| (I * g * p.h).exp()).collect(); let yw = &y * &s.w; let lu = (&s.v + &yw).partial_piv_lu(); let r = lu.solve(&s.v - &yw); let q = row_scale(&x, &col_scale(&r, &x)); let gi = inv(&(&eye(n) + &q)); let next = &(&(&s.v * &(&eye(n) - &q)) * &gi) * &s.winv;
        let (rb, a0) = match &p.src { None if g.iter().all(|v| *v == ZERO) => (vec![ZERO; n], vec![ZERO; n]), src => { let zero = || (vec![ZERO; n], vec![ZERO; n], vec![]); let (t, b) = src.as_ref().map_or((zero(), zero()), |s| (s.at(0.0), s.at(p.h))); let f = plus(&plus(&b.1, &mul_vec(&y, &b.0), -1.0), &g, -1.0); let rb = to_vec(&lu.solve(&col(&f))); let xr: Vec<c64> = rb.iter().zip(&x).map(|(a, b)| a * b).collect(); let a0 = mul_vec(&gi, &plus(&mul_vec(&s.winv, &t.0), &xr, 1.0).iter().map(|v| -v).collect::<Vec<_>>()); let qa = mul_vec(&q, &a0); g = plus(&mul_vec(&s.v, &plus(&plus(&a0, &qa, -1.0), &xr, -1.0)), &t.1, 1.0); (rb, a0) } };
        y = next; keep.push((x, r, gi, rb, a0));
    }
    if !all_finite(&y) { return Err("The calculation became numerically unstable.".into()); } keep.reverse(); let mut e = to_vec(&(top + &y).partial_piv_lu().solve(&col(&plus(rhs, &g, -1.0)))); let mut o = Waves { a: vec![], b: vec![], top: e.clone(), bottom: vec![] };
    for (p, (x, r, gi, rb, a0)) in pieces.iter().zip(&keep) { let s = &p.slab; let a = plus(&mul_vec(gi, &mul_vec(&s.winv, &e)), a0, 1.0); let xa: Vec<c64> = a.iter().zip(x).map(|(a, x)| a * x).collect(); let b = plus(&mul_vec(r, &xa), rb, 1.0); e = mul_vec(&s.w, &plus(&xa, &b, 1.0)); if let Some(q) = &p.src { e = plus(&e, &q.at(p.h).0, 1.0); } o.a.push(a); o.b.push(b); } o.bottom = e; Ok(o)
}
impl Piece {
    /// E and dual H at depth z inside the piece, and the source of Ez.
    fn state(&self, a: &[c64], b: &[c64], z: f64) -> (Vec<c64>, Vec<c64>, Vec<c64>) { let s = &self.slab; let t = z - self.z0; let u: Vec<c64> = a.iter().zip(&s.g).map(|(a, g)| a * (I * g * t).exp()).collect(); let d: Vec<c64> = b.iter().zip(&s.g).map(|(b, g)| b * (I * g * (self.h - t)).exp()).collect(); let (e, h) = (mul_vec(&s.w, &plus(&u, &d, 1.0)), mul_vec(&s.v, &plus(&u, &d, -1.0))); match &self.src { Some(q) => { let (x, y, c0) = q.at(t); (plus(&e, &x, 1.0), plus(&h, &y, 1.0), c0) } None => (e, h, vec![]) } }
}
impl Modal {
    /// All six components at points, from E and dual H (without the undisturbed light of single objects).
    fn show(&self, z: &CMat, (e, h, cz): (&[c64], &[c64], &[c64]), xs: &[Option<(Vec<c64>, Vec<c64>)>], ys: &[Option<(Vec<c64>, Vec<c64>)>], out: &mut Vec<[c64; 6]>) {
        let (n1, n2) = self.sizes(); let x = &self.ax[0]; let (ex, ey) = e.split_at(n1); let (hx, hy) = h.split_at(n2); let mut dz: Vec<c64> = plus(&mul_vec(&x.dual(&self.dy), hx), &mul_vec(&x.dual(&self.dx), hy), -1.0).iter().map(|v| I * v).collect(); if !cz.is_empty() { dz = plus(&dz, cz, -1.0); } let ez = mul_vec(z, &dz); let (hxc, hyc) = (mul_vec(&self.iy, hx), mul_vec(&self.ix, hy)); let [nvx, nwx, nvy, nwy] = self.n;
        let hz: Vec<c64> = plus(&mul_vec(&kron(&x.d, &eye(nwy)), ey), &mul_vec(&kron(&eye(nwx), &self.ax[1].d), ex), -1.0).iter().map(|v| -I * v).collect(); let sum = |f: &[c64], a: &[c64], n: usize, b: &[c64]| -> Vec<c64> { let _ = a; (0..n).map(|i| b.iter().enumerate().map(|(j, b)| f[j * n + i] * b).sum()).collect() }; let _ = (nvy, nvx);
        for y in ys { let Some((vy, wy)) = y else { out.extend(xs.iter().map(|_| [c(f64::NAN); 6])); continue }; let r = [sum(ex, &[], nwx, vy), sum(ey, &[], nvx, wy), sum(&ez, &[], nvx, vy), sum(&hxc, &[], nvx, wy), sum(&hyc, &[], nwx, vy), sum(&hz, &[], nwx, wy)]; for x in xs { let Some((vx, wx)) = x else { out.push([c(f64::NAN); 6]); continue }; let dot = |a: &[c64], b: &[c64]| a.iter().zip(b).map(|(a, b)| a * b).sum::<c64>(); out.push([dot(&r[0], wx), dot(&r[1], vx), dot(&r[2], vx), dot(&r[3], vx), dot(&r[4], wx), dot(&r[5], wx)]); } }
    }
}

#[derive(Clone, Copy, PartialEq)]
pub enum Style { Stretched, Elements }
/// Extents of all shapes along one axis over all depths. `few` takes only the widest one of each shape, which keeps the number of elements small.
fn walls(sc: &Scene, a: usize, few: bool) -> Vec<f64> { let mut o = vec![]; for b in &sc.objects { let q = &b.shape; for t in if (q.wt - q.wb).abs() + q.skew.abs() + (q.dt - q.db).abs() < 1e-9 && q.profile == Profile::Trapezoid || few && q.profile == Profile::Ellipse { vec![0.5] } else if few { vec![if q.wt > q.wb && q.profile == Profile::Trapezoid { 0.0 } else { 1.0 }] } else { vec![0.0, 0.5, 1.0] } { let (x, w, d) = q.plan_at(t); if w <= 1e-9 || d <= 1e-9 { continue; } let r = q.reach(w, d); let (m, r) = if a == 0 { (x, r.0) } else { (q.y, r.1) }; o.extend([m - r, m + r]); } } o }
fn slices(sc: &Scene, set: &Settings) -> Vec<(f64, f64, usize, Option<f64>)> { let mut o = vec![]; for (i, l) in sc.layers.iter().enumerate() { if l.shapes.is_empty() { o.push((l.z0, l.h, i, None)); continue; } let s = l.slices(if l.vertical() { 1 } else { set.slices.max(1) }); for w in s.windows(2) { o.push((l.z0 + l.h * w[0], l.h * (w[1] - w[0]), i, Some(l.middle(w[0], w[1])))); } } o }

/// Media at the quadrature points of a layer. Points sample a slanted or round outline coarsely, so each outline is moved until the points inside it carry its true area.
/// With a cell, shapes that leave it on one side come back on the other.
fn sampled(l: &Layer, q: &Modal, s: f64, cell: Option<(f64, f64)>) -> Vec<c64> {
    let copies: Vec<(f64, f64)> = match cell { Some((a, b)) => (0..9).map(|k| ((k % 3) as f64 * a - a, (k / 3) as f64 * b - b)).collect(), None => vec![(0.0, 0.0)] };
    let (x, y) = (&q.ax[0], &q.ax[1]); let mut map = vec![l.eps; x.x.len() * y.x.len()];
    for o in &l.shapes { let (_, w, d) = o.plan_at(s); if w <= 1e-12 || d <= 1e-12 { continue; } let area = w * d * o.plan.share(); let mut near: Vec<(f64, f64, usize)> = vec![]; let mut twice = false; for (j, yj) in y.x.iter().enumerate() { for (i, xi) in x.x.iter().enumerate() { let all = copies.iter().map(|c| o.gauge(xi + c.0, yj + c.1, s)); let (g, n) = all.fold((f64::MAX, 0), |m, g| (m.0.min(g), m.1 + usize::from(g < 1.0))); twice |= n > 1; if g < 1.6 { near.push((g, x.plain[i] * y.plain[j], j * x.x.len() + i)); } } }
        near.sort_by(|a, b| a.0.total_cmp(&b.0)); let own: f64 = near.iter().filter(|n| n.0 < 1.0).map(|n| n.1).sum(); if twice || (own - area).abs() < 1e-9 * area { for n in near.iter().filter(|n| n.0 < 1.0) { map[n.2] = o.eps; } continue; }
        // Points at the same distance enter together, which keeps the symmetry. The last ones count in part, so the area is exact.
        let (mut sum, mut i) = (0.0, 0); while i < near.len() { let mut k = i; let mut add = 0.0; while k < near.len() && near[k].0 - near[i].0 < 1e-9 { add += near[k].1; k += 1; } let part = ((area - sum) / add).clamp(0.0, 1.0); for n in &near[i..k] { let was = map[n.2]; map[n.2] = was + (o.eps - was) * part; } if part < 1.0 { break; } sum += add; i = k; } }
    map
}

/// Periodic patterns with either basis.
pub fn periodic(sc: &Scene, style: Style, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    if (sc.lattice - PI / 2.0).abs() > 1e-9 { return Err("This method separates x and y, so the lattice angle must be 90°.".into()); } let (e0, k0x, k0y) = incident(sc); let mut m = set.harmonics.clamp(1, 10); let mut notes = vec![]; // Sloping walls sit at many places, and each needs a function of its own.
    if style == Style::Stretched && m < 5 && (0..2).any(|a| walls(sc, a, false).len() > 2 * sc.objects.len()) { m = 5; notes.push("Sloping walls need at least 5 harmonics here, so 5 were used.".into()); }
    let axis = |a: usize, p: f64, k: f64| -> Result<Axis, String> { let w = walls(sc, a, false); match style { Style::Stretched => { if w.iter().filter(|v| v.abs() < p).count() > 2 * m + 4 { return Err("There are too many different wall positions for a stretched coordinate at this number of harmonics.".into()); } Axis::stretched(p, w, k, m) }
        Style::Elements => { let mut f = vec![-p / 2.0, p / 2.0]; f.extend(w.into_iter().map(|v| if v.abs() > p / 2.0 { v - (v / p + 0.5).floor() * p } else { v }).filter(|v| v.abs() < p / 2.0 * (1.0 - 1e-9))); let cuts = ruler(f, &|_| p * 0.55); let (count, goal) = (cuts.len() - 1, 2 * m + 3); let order = ((goal as f64 / count as f64).round() as usize).clamp(2, 10); if count * order > 21 { return Err("There are too many wall positions for the elements of this method.".into()); } Axis::elements(cuts, order, k) } } };
    let q = Modal::new(axis(0, sc.px, k0x)?, axis(1, sc.py, k0y)?); let (n1, n2) = q.sizes(); let mut pieces = vec![]; let mut cache: Vec<(c64, Rc<Slab>)> = vec![];
    for (z0, h, i, s) in slices(sc, set) { let l = &sc.layers[i]; let slab = match s { None => match cache.iter().find(|c| c.0 == l.eps) { Some(c) => c.1.clone(), None => { let u = Rc::new(q.uniform(l.eps)); cache.push((l.eps, u.clone())); u } },
        Some(s) => { let z = l.z0 + l.h * s; let (x, y) = (&q.ax[0].x, &q.ax[1].x); let map: Vec<c64> = if style == Style::Elements { sampled(l, &q, s, Some((sc.px, sc.py))) } else { y.iter().flat_map(|y| x.iter().map(move |x| (x, y))).map(|(x, y)| { let wrap = |v: f64, p: f64| v - (v / p + 0.5).floor() * p; sc.eps_in(wrap(*x, sc.px), wrap(*y, sc.py), z) }).collect() }; let nx = x.len(); let eps = |a: usize, b: usize| map[b * nx + a]; let (sx, sy) = (q.strips(0, &eps), q.strips(1, &|a, b| eps(b, a))); let (p, r, ez) = q.matrices(&sx, &sy, &eps); Rc::new(q.patterned(&p, &r, ez)?) } }; pieces.push(Piece { z0, h, slab, src: None, strips: None, base: l.eps, cut: 0 }); }
    // Outside, the exact plane waves are projected onto the basis.
    let mm = if style == Style::Stretched { m as i32 + 3 } else { (n1 + n2) as i32 }; let mm = if style == Style::Stretched { mm } else { (((mm / 2) as f64).sqrt() * 1.3) as i32 }; let mn = mm; let (kx, ky): (Vec<f64>, Vec<f64>) = ((-mm..=mm).map(|i| k0x + reciprocal(sc, i, 0).0).collect(), (-mn..=mn).map(|i| k0y + reciprocal(sc, 0, i).1).collect()); let (vx, wx) = q.ax[0].to_waves(&kx, sc.px); let (vy, wy) = q.ax[1].to_waves(&ky, sc.py); let (tx, ty) = (kron(&wx, &vy), kron(&vx, &wy)); let nk = kx.len() * ky.len(); let at = |i: usize| (kx[i % kx.len()], ky[i / kx.len()]); let area = sc.px * sc.py;
    let half = |e: c64| -> CMat { let y: Vec<[c64; 4]> = (0..nk).map(|i| { let k = at(i); admit(e, c(k.0), c(k.1)) }).collect(); let d = |j: usize| y.iter().map(|v| v[j] * area).collect::<Vec<_>>(); let (hx, hy) = (ty.adjoint().to_owned(), tx.adjoint().to_owned()); stack([&(&hx * &row_scale(&d(0), &tx)), &(&hx * &row_scale(&d(1), &ty)), &(&hy * &row_scale(&d(2), &tx)), &(&hy * &row_scale(&d(3), &ty))]) };
    let mid = nk / 2; let y0 = admit(sc.sup, c(k0x), c(k0y)); let (h0x, h0y) = (y0[0] * e0[0] + y0[1] * e0[1], y0[2] * e0[0] + y0[3] * e0[1]); let rhs: Vec<c64> = (0..n2).map(|i| ty[(mid, i)].conj() * h0x * (2.0 * area)).chain((0..n1).map(|i| tx[(mid, i)].conj() * h0y * (2.0 * area))).collect();
    let s = cascade(&pieces, &half(sc.sup), &half(sc.sub), &rhs)?; let out = |e: &[c64]| (mul_vec(&tx, &e[..n1]), mul_vec(&ty, &e[n1..])); let (r, t) = (out(&s.top), out(&s.bottom)); let amps: Vec<_> = (0..nk).map(|i| { let d = if i == mid { [e0[0], e0[1]] } else { [ZERO; 2] }; ((i % kx.len()) as i32 - mm, (i / kx.len()) as i32 - mn, [r.0[i] - d[0], r.1[i] - d[1]], [t.0[i], t.1[i]]) }).collect();
    let mut o = crossed_orders(sc, &amps); o.unknowns = n1 + n2; if o.balance.unwrap().abs() > 0.02 && sc.absorbs_nothing() { notes.push("Power is not balanced yet: use more functions.".to_string()); } o.notes.extend(notes);
    let fill = |tp: &mut Tap| { let (xs, ys): (Vec<_>, Vec<_>) = (tp.x.iter().map(|x| q.ax[0].at(*x)).collect(), tp.y.iter().map(|y| q.ax[1].at(*y)).collect()); for z in &tp.z {
        if *z >= 0.0 && *z < sc.height && !pieces.is_empty() { let i = pieces.partition_point(|p| p.z0 <= *z).max(1) - 1; let st = pieces[i].state(&s.a[i], &s.b[i], *z); q.show(&pieces[i].slab.z, (&st.0, &st.1, &[]), &xs, &ys, &mut tp.out); continue; }
        let up = *z < 0.0; let (e, d) = if up { (sc.sup, -*z) } else { (sc.sub, *z - sc.height) }; let co: Vec<[c64; 6]> = (0..nk).map(|i| { let (a, b) = at(i); let g = root(e - a * a - b * b); let f = (I * g * d).exp(); let v = if up { amps[i].2 } else { amps[i].3 }; let (x, y) = (v[0] * f, v[1] * f); let w = admit(e, c(a), c(b)); let sg = if up { -1.0 } else { 1.0 }; let (hx, hy) = ((w[0] * x + w[1] * y) * sg, (w[2] * x + w[3] * y) * sg); let mut o = [x, y, (hx * b - hy * a) / e, hx, hy, y * a - x * b]; if up && i == mid { let f = (I * g * *z).exp(); for (o, v) in o.iter_mut().zip([e0[0], e0[1], (h0x * b - h0y * a) / e, h0x, h0y, e0[1] * a - e0[0] * b]) { *o += v * f; } } o }).collect();
        for y in &tp.y { for x in &tp.x { let mut v = [ZERO; 6]; for (i, q) in co.iter().enumerate() { let (a, b) = at(i); let f = cis(a * x + b * y); for d in 0..6 { v[d] += q[d] * f; } } tp.out.push(v); } } } };
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, fill)); } if let Some(t) = tap { fill(t); } Ok(o)
}

/// Single objects between absorbing walls. Only the scattered field is expanded; the undisturbed light enters as a source inside the shapes.
pub fn aperiodic(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let hull = sc.hull().ok_or("Add at least one shape.")?; let hw = [sc.px / 2.0, sc.py / 2.0]; if (0..2).any(|d| hull[d].0 < -hw[d] * 0.97 || hull[d].1 > hw[d] * 0.97) { return Err("The shapes reach the edge of the window. Widen the window.".into()); }
    /* Every slice of a sloped wall needs modes of its own, so there the basis grows one setting later. */ let sloped = sc.objects.iter().any(|o| !o.shape.vertical()); let count = (2 * set.harmonics + 1).clamp(5, 21) - if sloped && set.harmonics > 2 { 2 } else { 0 }; let thick = set.pml.clamp(0.3, 0.38) * 2.0 * PI; let pad = set.padding.clamp(0.1, 0.22) * 2.0 * PI; let mut notes = vec![]; if sc.objects.iter().any(|o| o.shape.eps.re < 0.0) { notes.push("Metals need more functions than fit here, so expect large errors. Finite elements or boundary elements are the better choice.".to_string()); } let axis = |a: usize| -> Result<Axis, String> { let (lo, hi) = ((hull[a].0 - pad).max(-hw[a]), (hull[a].1 + pad).min(hw[a])); let mut f = vec![lo, hi]; f.extend(walls(sc, a, true)); let index = |v: f64| sc.objects.iter().filter(|o| { let q = &o.shape; let (x, w, d) = q.plan_at(0.5); let r = q.reach(w, d); let (m, r) = if a == 0 { (x, r.0) } else { (q.y, r.1) }; (v - m).abs() < r }).map(|o| o.shape.eps.norm().sqrt()).fold(1.0, f64::max); Axis::window(ruler(f, &|_| 4.0), thick, count, &index) };
    let q = Modal::new(axis(0)?, axis(1)?); let (n1, n2) = q.sizes(); let bg = flat(sc); let inc = Wave::incident(sc, &bg); let mut pieces: Vec<Piece> = vec![]; let kt2 = inc.kx * inc.kx + inc.ky * inc.ky; let mut maps: Vec<Vec<c64>> = vec![]; let nx = q.ax[0].x.len(); let x0 = &q.ax[0];
    for (z0, h, i, s) in slices(sc, set) { let l = &sc.layers[i]; let Some(s) = s else { pieces.push(Piece { z0, h, slab: Rc::new(q.uniform(l.eps)), src: None, strips: None, base: l.eps, cut: 0 }); continue }; let map = sampled(l, &q, s, None); let eps = |a: usize, b: usize| map[b * nx + a];
        let (sx, sy) = (q.strips(0, &eps), q.strips(1, &|a, b| eps(b, a))); let (p, r, ez) = q.matrices(&sx, &sy, &eps); let slab = q.patterned(&p, &r, ez)?;
        // Light inside this layer without shapes: one wave down and one up.
        let kappa = root(l.eps - kt2); let d = 0.3f64.min(h); let (a, b) = (inc.level(z0, l.eps), inc.level(z0 + d, l.eps)); let (f, g) = ((I * kappa * d).exp(), (-I * kappa * d).exp()); let two: [Vec<c64>; 2] = [(0..3).map(|c0| (b[c0] - a[c0] * g) / (f - g)).collect(), (0..3).map(|c0| (a[c0] * f - b[c0]) / (f - g)).collect()];
        let drive = |a: usize, st: &[Strip]| -> Vec<c64> { let (u, t) = (&q.ax[a], &q.ax[1 - a]); let (ku, kt) = if a == 0 { (inc.kx, inc.ky) } else { (inc.ky, inc.kx) }; let (nu, nt) = (u.w.ncols(), t.v.ncols()); let mut o = vec![ZERO; nu * nt]; for s in st { if s.eps.iter().all(|e| *e == l.eps) { continue; } let f: Vec<c64> = (0..nu).map(|i| (0..u.x.len()).map(|p| u.w[(p, i)] * (s.eps[p] - l.eps) / s.eps[p] * cis(ku * u.x[p]) * u.plain[p]).sum()).collect(); let f = mul_vec(&u.gw, &mul_vec(&s.inverse, &f)); let g: Vec<c64> = (0..nt).map(|j| s.rows.iter().map(|r| t.v[(*r, j)] * t.mv[*r] * cis(kt * t.x[*r])).sum()).collect(); for j in 0..nt { for i in 0..nu { o[if a == 0 { j * nu + i } else { i * nt + j }] += f[i] * g[j]; } } } o };
        let (cx, cy) = (drive(0, &sx), drive(1, &sy)); let (nvx, nvy) = (q.n[0], q.n[2]); let mut cz = vec![ZERO; nvx * nvy]; for s in &sx { if s.eps.iter().all(|e| *e == l.eps) { continue; } let f: Vec<c64> = (0..nvx).map(|i| (0..nx).map(|p| x0.v[(p, i)] * (s.eps[p] - l.eps) * cis(inc.kx * x0.x[p]) * x0.mv[p]).sum()).collect(); let t = &q.ax[1]; for j in 0..nvy { let g: c64 = s.rows.iter().map(|r| t.v[(*r, j)] * t.mv[*r] * cis(inc.ky * t.x[*r])).sum(); for i in 0..nvx { cz[j * nvx + i] += f[i] * g; } } }
        let zc = mul_vec(&slab.z, &cz); let (gx, gy) = (mul_vec(&q.dx, &zc), mul_vec(&q.dy, &zc)); let mut src = Source { kappa, e: [vec![], vec![]], h: [vec![], vec![]], cz: [vec![], vec![]] };
        for (k, v) in two.iter().enumerate() { let sg = I * kappa * if k == 0 { 1.0 } else { -1.0 }; let s1: Vec<c64> = gx.iter().chain(&gy).map(|g| -g * v[2]).collect(); let s2: Vec<c64> = cy.iter().map(|c0| -I * c0 * v[1]).chain(cx.iter().map(|c0| I * c0 * v[0])).collect(); let f = plus(&mul_vec(&p, &s2).iter().map(|v| I * v).collect::<Vec<_>>(), &s1.iter().map(|v| v * sg).collect::<Vec<_>>(), 1.0);
            let e = mul_vec(&slab.w, &mul_vec(&slab.winv, &f).iter().zip(&slab.g).map(|(v, g)| { let d = g * g - kappa * kappa; v / if d.norm() < 1e-7 { c(1e-7) } else { d } }).collect::<Vec<_>>()); src.h[k] = plus(&mul_vec(&r, &e).iter().map(|v| I * v).collect::<Vec<_>>(), &s2, 1.0).iter().map(|v| v / sg).collect(); src.e[k] = e; src.cz[k] = cz.iter().map(|c0| c0 * v[2]).collect(); }
        maps.push(map); pieces.push(Piece { z0, h, slab: Rc::new(slab), src: Some(src), strips: Some(Rc::new((sx, sy))), base: l.eps, cut: maps.len() - 1 }); }
    let out = |e: c64| -> (Slab, CMat) { let s = q.uniform(e); let y = &s.v * &s.winv; (s, y) }; let ((ts, ty), (bs, by)) = (out(sc.sup), out(sc.sub)); let s = cascade(&pieces, &ty, &by, &vec![ZERO; n1 + n2])?;
    // Polarization inside the shapes. Along the field the displacement is smooth, so E is recovered from it.
    let mut cur = Currents::default(); let (qx, qy) = (&q.ax[0], &q.ax[1]);
    for (i, p) in pieces.iter().enumerate() { let Some(st) = &p.strips else { continue }; let map = &maps[p.cut]; let nz = ((p.h * sc.max_index().min(4.0) / 1.2).ceil() as usize).max(1); let vals = |a: &Axis| -> Vec<usize> { (0..a.x.len()).collect() }; let hits: Vec<bool> = map.iter().map(|e| (*e - p.base).norm() > 1e-12).collect(); let _ = vals;
        for m in 0..nz { for (t, wt) in gauss(4) { let z = p.z0 + p.h * (m as f64 + (t + 1.0) / 2.0) / nz as f64; let dz = wt * p.h / nz as f64 / 2.0; let (e, h, cz) = p.state(&s.a[i], &s.b[i], z); let lv = inc.level(z, p.base); let (ex, ey) = e.split_at(n1); let (hx, hy) = h.split_at(n2); let mut dd: Vec<c64> = plus(&mul_vec(&qx.dual(&q.dy), hx), &mul_vec(&qx.dual(&q.dx), hy), -1.0).iter().map(|v| I * v).collect(); dd = plus(&dd, &cz, -1.0); let ez = mul_vec(&p.slab.z, &dd);
            let mut f = vec![[ZERO; 3]; map.len()]; for (a, s, co) in [(0, &st.0, ex), (1, &st.1, ey)] { let (u, t) = (&q.ax[a], &q.ax[1 - a]); let (ku, kt) = if a == 0 { (inc.kx, inc.ky) } else { (inc.ky, inc.kx) }; let (nu, nt) = (u.w.ncols(), t.v.ncols());
                for s in s.iter() { if s.eps.iter().all(|e| *e == p.base) { continue; } let own: Vec<c64> = (0..nu).map(|i| (0..u.x.len()).map(|q| u.w[(q, i)] * (s.eps[q] - p.base) / s.eps[q] * cis(ku * u.x[q]) * u.plain[q]).sum::<c64>() * lv[a]).collect(); for r in &s.rows { let ph = cis(kt * t.x[*r]); let c0: Vec<c64> = (0..nu).map(|i| (0..nt).map(|j| co[if a == 0 { j * nu + i } else { i * nt + j }] * t.v[(*r, j)]).sum()).collect(); let d = mul_vec(&s.inverse, &plus(&mul_vec(&u.gw, &c0), &own.iter().map(|v| v * ph).collect::<Vec<_>>(), 1.0)); for k in 0..u.x.len() { if s.eps[k] == p.base { continue; } let v = ((0..nu).map(|i| u.w[(k, i)] * d[i]).sum::<c64>() + p.base * lv[a] * cis(ku * u.x[k]) * ph) / s.eps[k]; f[if a == 0 { r * nx + k } else { k * nx + r }][a] = v; } } } }
            let (nvx, nvy) = (q.n[0], q.n[2]); for r in 0..qy.x.len() { if !(0..nx).any(|k| hits[r * nx + k]) { continue; } let c0: Vec<c64> = (0..nvx).map(|i| (0..nvy).map(|j| ez[j * nvx + i] * qy.v[(r, j)]).sum()).collect(); for k in 0..nx { let at = r * nx + k; if !hits[at] { continue; } let ph = inc.phase(qx.x[k], qy.x[r]); let v = &mut f[at]; v[2] = (0..nvx).map(|i| c0[i] * qx.v[(k, i)]).sum::<c64>() + lv[2] * ph; let w = dz * qx.plain[k] * qy.plain[r]; let de = map[at] - p.base; let m = v.map(|v| v * de * w); for d in 0..3 { cur.absorption += (v[d].conj() * m[d]).im; cur.extinction += ((lv[d] * ph).conj() * m[d]).im; } cur.add([qx.x[k], qy.x[r], z], p.base, m); } } } } }
    let mut o = finish(sc, &cur, n1 + n2); if count < 2 * set.harmonics + 1 { notes.push("At most 19 functions per axis are used: memory grows with the fourth power.".to_string()); } o.notes.extend(notes);
    let fill = |tp: &mut Tap| { let (xs, ys): (Vec<_>, Vec<_>) = (tp.x.iter().map(|x| q.ax[0].at(*x)).collect(), tp.y.iter().map(|y| q.ax[1].at(*y)).collect()); for z in &tp.z { let start = tp.out.len();
        if *z >= 0.0 && *z < sc.height { let i = pieces.partition_point(|p| p.z0 <= *z).max(1) - 1; let st = pieces[i].state(&s.a[i], &s.b[i], *z); q.show(&pieces[i].slab.z, (&st.0, &st.1, &st.2), &xs, &ys, &mut tp.out); }
        else { let (sl, d, e, sg) = if *z < 0.0 { (&ts, -*z, &s.top, -1.0) } else { (&bs, *z - sc.height, &s.bottom, 1.0) }; let a: Vec<c64> = mul_vec(&sl.winv, e).iter().zip(&sl.g).map(|(a, g)| a * (I * g * d).exp()).collect(); let h: Vec<c64> = mul_vec(&sl.v, &a).iter().map(|v| v * sg).collect(); q.show(&sl.z, (&mul_vec(&sl.w, &a), &h, &[]), &xs, &ys, &mut tp.out); }
        let lv = inc.level(*z, sc.eps_background(*z)); let mut i = start; for y in &tp.y { for x in &tp.x { let ph = inc.phase(*x, *y); for d in 0..6 { tp.out[i][d] += lv[d] * ph; } i += 1; } } } };
    if rq.is_some() || tap.is_some() { o.notes.push("This method knows the field only close to the objects, so the rest of the picture stays empty.".into()); }
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, fill)); } if let Some(t) = tap { fill(t); } Ok(o)
}
