//! Fourier modal method for structures periodic in x and y, and the plane-wave band solver that shares its geometry.
//!
//! State e = (Ex, Ey), h = (Hx, Hy) with k0 = 1: ∂z e = iP h, ∂z h = iQ e.
use crate::{math::*, outcome::*, scene::*};
use faer::prelude::*;
use serde::Serialize;
use std::f64::consts::PI;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Rule { Laurent, Zigzag, Normal }

/// Tangential incident field and in-plane wave vector. ψ = 0 puts E in the plane of incidence.
pub fn incident(sc: &Scene) -> ([c64; 3], f64, f64) {
    let (st, ct) = sc.theta.sin_cos(); let (sf, cf) = sc.phi.sin_cos(); let n = sc.sup.sqrt().re; let half = 0.5f64.sqrt();
    let (p, s) = if sc.circular { (c64::new(0.0, half), c(half)) } else { (c(sc.psi.cos()), c(sc.psi.sin())) };
    ([p * (ct * cf) - s * sf, p * (ct * sf) + s * cf, -p * st], n * st * cf, n * st * sf)
}
/// Reciprocal vector m b1 + n b2.
pub fn reciprocal(sc: &Scene, m: i32, n: i32) -> (f64, f64) {
    let (s, co) = sc.lattice.sin_cos(); let (a, b) = (2.0 * PI / sc.px * m as f64, 2.0 * PI / sc.py * n as f64); (a, (b - a * co) / s)
}
/// h = Y e for a single plane wave travelling along +z.
pub fn admittance(e: c64, kx: f64, ky: f64) -> [c64; 4] {
    let mut g = wave_sqrt(e - kx * kx - ky * ky); if g.norm() < 1e-7 { g = c64::new(1e-7, 1e-7); }
    [c(-kx * ky) / g, (c(kx * kx) - e) / g, (e - ky * ky) / g, c(kx * ky) / g]
}
fn flux(y: &[c64; 4], ex: c64, ey: c64) -> f64 { let (hx, hy) = (y[0] * ex + y[1] * ey, y[2] * ex + y[3] * ey); (ex * hy.conj() - ey * hx.conj()).re }

/// Diffraction efficiencies from tangential amplitudes at the two interfaces.
pub fn crossed_orders(sc: &Scene, amps: &[(i32, i32, [c64; 2], [c64; 2])]) -> Outcome {
    let (e0, k0x, k0y) = incident(sc); let f0 = flux(&admittance(sc.sup, k0x, k0y), e0[0], e0[1]); let mut o = Outcome::default();
    for (m, n, r, t) in amps {
        let g = reciprocal(sc, *m, *n); let (kx, ky) = (k0x + g.0, k0y + g.1); let k2 = kx * kx + ky * ky;
        let ang = |e: c64| (e.im.abs() < 1e-9 && k2 < e.re).then(|| (k2 / e.re).sqrt().asin() * 180.0 / PI); let (ar, at) = (ang(sc.sup), ang(sc.sub));
        let pr = if ar.is_some() { flux(&admittance(sc.sup, kx, ky), r[0], r[1]) / f0 } else { 0.0 }; let pt = if at.is_some() || sc.sub.im > 1e-9 { flux(&admittance(sc.sub, kx, ky), t[0], t[1]) / f0 } else { 0.0 };
        if ar.is_some() || at.is_some() || pt > 1e-9 { o.orders.push(Order { m: *m, n: *n, r: pr, t: pt, angle_r: ar, angle_t: at }); }
    }
    let (r, t) = (o.orders.iter().map(|o| o.r).sum::<f64>(), o.orders.iter().map(|o| o.t).sum::<f64>()); o.reflected = Some(r); o.transmitted = Some(t); o.balance = Some(1.0 - r - t);
    if sc.sub.im > 1e-9 { o.notes.push("The substrate absorbs, so transmitted power is the power entering the substrate.".into()); } o
}

/// Plan of one slice: shapes as (centre x, centre y, half width x, half width y).
#[derive(Clone)]
pub struct PlanCut { base: c64, shapes: Vec<(f64, f64, f64, f64, Plan, c64)>, px: f64, py: f64, lat: f64 }
impl PlanCut {
    pub fn new(sc: &Scene, l: &Layer, s: f64) -> Self {
        PlanCut { base: l.eps, px: sc.px, py: sc.py, lat: sc.lattice, shapes: l.shapes.iter().filter_map(|q| { let (x, w, d) = q.plan_at(s); (w > 1e-9 && d > 1e-9).then_some((x, q.y, w / 2.0, d / 2.0, q.plan, q.eps)) }).collect() }
    }
    fn inside(p: Plan, u: f64, v: f64) -> bool { match p { Plan::Rectangle => u.abs() < 1.0 && v.abs() < 1.0, Plan::Ellipse => u * u + v * v < 1.0, Plan::Diamond => u.abs() + v.abs() < 1.0 } }
    fn images(&self, x: f64, y: f64, s: &(f64, f64, f64, f64, Plan, c64)) -> [(f64, f64); 9] {
        let (sn, cs) = self.lat.sin_cos(); std::array::from_fn(|k| { let (i, j) = ((k % 3) as f64 - 1.0, (k / 3) as f64 - 1.0); ((x - s.0 + i * self.px + j * self.py * cs) / s.2, (y - s.1 + j * self.py * sn) / s.3) })
    }
    pub fn at(&self, x: f64, y: f64) -> c64 { self.shapes.iter().rev().find(|s| self.images(x, y, s).iter().any(|(u, v)| Self::inside(s.4, *u, *v))).map_or(self.base, |s| s.5) }
    /// Position in the cell for fractional lattice coordinates in [−½, ½).
    fn position(&self, a: f64, b: f64) -> (f64, f64) { let (s, co) = self.lat.sin_cos(); (a * self.px + b * self.py * co, b * self.py * s) }
    fn check(&self) -> Result<(), String> {
        for i in 0..41 { for j in 0..41 { let (x, y) = self.position((i as f64 + 0.5) / 41.0 - 0.5, (j as f64 + 0.5) / 41.0 - 0.5);
            if self.shapes.iter().map(|s| self.images(x, y, s).iter().filter(|(u, v)| Self::inside(s.4, *u, *v)).count()).sum::<usize>() > 1 { return Err("Shapes overlap in plan view, or a shape overlaps its own neighbour. Separate them for this method.".into()); } } } Ok(())
    }
    /// Fourier coefficient of a function that takes the value f(ε) in each medium.
    fn coefficient(&self, gx: f64, gy: f64, f: &dyn Fn(c64) -> c64) -> c64 {
        let cell = self.px * self.py * self.lat.sin(); let sinc = |x: f64| if x.abs() < 1e-9 { 1.0 } else { x.sin() / x }; let mut s = if gx == 0.0 && gy.abs() < 1e-12 { f(self.base) } else { ZERO };
        for (x, y, a, b, p, e) in &self.shapes {
            let form = match p { Plan::Rectangle => 4.0 * a * b * sinc(gx * a) * sinc(gy * b), Plan::Ellipse => { let q = ((gx * a).powi(2) + (gy * b).powi(2)).sqrt(); PI * a * b * if q < 1e-6 { 1.0 } else { 2.0 * bessel_j(1, c(q))[1].re / q } }
                Plan::Diamond => 2.0 * a * b * sinc((gx * a + gy * b) / 2.0) * sinc((gx * a - gy * b) / 2.0) };
            s += (f(*e) - f(self.base)) * cis(-gx * x - gy * y) * form / cell;
        } s
    }
    /// Direction normal to the nearest outline: (Nx², Nx Ny).
    fn normal(&self, x: f64, y: f64) -> (f64, f64) {
        let mut best = (f64::INFINITY, 1.0, 0.0);
        for s in &self.shapes { for (u, v) in self.images(x, y, s) { let (a, b) = (s.2, s.3);
            let (d, nx, ny) = match s.4 { Plan::Ellipse => { let r = u.hypot(v); ((r - 1.0).abs() * a.min(b), u / a, v / b) }
                Plan::Rectangle => { let (dx, dy) = ((u.abs() - 1.0) * a, (v.abs() - 1.0) * b); let d = if dx > 0.0 && dy > 0.0 { dx.hypot(dy) } else { dx.max(dy).abs() }; if dx > dy { (d, 1.0, 0.0) } else { (d, 0.0, 1.0) } }
                Plan::Diamond => { let h = 1.0 / (1.0 / (a * a) + 1.0 / (b * b)).sqrt(); ((u.abs() + v.abs() - 1.0).abs() * h, u.signum() / a, v.signum() / b) } };
            if d < best.0 { let n = nx.hypot(ny); best = if n > 1e-12 { (d, nx / n, ny / n) } else { (d, 1.0, 0.0) }; } } }
        (best.1 * best.1, best.1 * best.2)
    }
}
struct Basis { m: i32, kx: Vec<f64>, ky: Vec<f64> }
impl Basis {
    fn n(&self) -> usize { self.kx.len() } fn side(&self) -> usize { 2 * self.m as usize + 1 }
    fn index(&self, i: usize) -> (i32, i32) { let s = self.side(); ((i % s) as i32 - self.m, (i / s) as i32 - self.m) }
    /// Two-dimensional Toeplitz matrix from a coefficient function of order differences.
    fn toeplitz(&self, f: impl Fn(i32, i32) -> c64) -> CMat {
        let w = 4 * self.m + 1; let t: Vec<c64> = (0..w * w).map(|k| f(k % w - 2 * self.m, k / w - 2 * self.m)).collect();
        Mat::from_fn(self.n(), self.n(), |i, j| { let (a, b) = (self.index(i), self.index(j)); t[((a.0 - b.0 + 2 * self.m) + (a.1 - b.1 + 2 * self.m) * w) as usize] })
    }
}
struct Slab { w: CMat, winv: CMat, v: CMat, g: Vec<c64>, ez: CMat }
fn wave_p(b: &Basis, ei: &CMat) -> CMat { let n = b.n(); Mat::from_fn(2 * n, 2 * n, |i, j| { let (r, s) = (i % n, j % n); let (a, d) = (if i < n { b.kx[r] } else { b.ky[r] }, if j < n { b.ky[s] } else { -b.kx[s] }); let mut v = ei[(r, s)] * (a * d); if r == s { if i < n && j >= n { v += ONE; } if i >= n && j < n { v -= ONE; } } v }) }
fn wave_q(b: &Basis, e: [&CMat; 4]) -> CMat { let n = b.n(); Mat::from_fn(2 * n, 2 * n, |i, j| { let (r, s) = (i % n, j % n); let d = r == s; let (x, y) = (b.kx[r], b.ky[r]); match (i < n, j < n) { (true, true) => -e[2][(r, s)] - if d { x * y } else { 0.0 }, (true, false) => -e[3][(r, s)] + if d { x * x } else { 0.0 }, (false, true) => e[0][(r, s)] - if d { y * y } else { 0.0 }, _ => e[1][(r, s)] + if d { x * y } else { 0.0 } } }) }
fn uniform(b: &Basis, e: c64) -> Slab {
    let n = b.n(); let ys: Vec<[c64; 4]> = (0..n).map(|i| admittance(e, b.kx[i], b.ky[i])).collect();
    let g: Vec<c64> = (0..2 * n).map(|i| { let g = wave_sqrt(e - b.kx[i % n].powi(2) - b.ky[i % n].powi(2)); if g.norm() < 1e-7 { c64::new(1e-7, 1e-7) } else { g } }).collect();
    Slab { w: eye(2 * n), winv: eye(2 * n), v: Mat::from_fn(2 * n, 2 * n, |i, j| if i % n == j % n { ys[i % n][(i / n) * 2 + j / n] } else { ZERO }), g, ez: scale(&eye(n), e.inv()) }
}
fn patterned(b: &Basis, cut: &PlanCut, sc: &Scene, rule: Rule) -> Result<Slab, String> {
    cut.check()?; let n = b.n(); let id = |e: c64| e; let rec = |e: c64| e.inv();
    let t = |f: &dyn Fn(c64) -> c64| b.toeplitz(|m, k| { let g = reciprocal(sc, m, k); cut.coefficient(g.0, g.1, f) });
    let e = t(&id); let ei = inv(&e); let z: CMat = Mat::zeros(n, n);
    let q = match rule {
        Rule::Laurent => wave_q(b, [&e, &z, &z, &e]),
        Rule::Zigzag => { let (x, y) = zigzag(b, cut)?; wave_q(b, [&x, &z, &z, &y]) }
        Rule::Normal => {
            let d = &e - &inv(&t(&rec)); let ng = 96usize.max(12 * b.m as usize); let w = 4 * b.m + 1;
            // Coefficients of the direction field, one axis at a time.
            let nf: Vec<(f64, f64)> = (0..ng * ng).map(|k| { let p = cut.position(((k % ng) as f64 + 0.5) / ng as f64 - 0.5, ((k / ng) as f64 + 0.5) / ng as f64 - 0.5); cut.normal(p.0, p.1) }).collect();
            let ph: Vec<c64> = (0..w).flat_map(|m| (0..ng).map(move |i| cis(-2.0 * PI * (m - 2 * b.m) as f64 * ((i as f64 + 0.5) / ng as f64 - 0.5)) / ng as f64)).collect();
            let tr = |f: &dyn Fn(usize) -> f64| -> Vec<c64> { let mut a = vec![ZERO; w as usize * ng]; for j in 0..ng { for m in 0..w as usize { a[j * w as usize + m] = (0..ng).map(|i| ph[m * ng + i] * f(j * ng + i)).sum(); } } let mut o = vec![ZERO; (w * w) as usize]; for k in 0..w as usize { for m in 0..w as usize { o[k * w as usize + m] = (0..ng).map(|j| ph[k * ng + j] * a[j * w as usize + m]).sum(); } } o };
            let mat = |v: Vec<c64>| b.toeplitz(|m, k| v[((k + 2 * b.m) * w + m + 2 * b.m) as usize]);
            let (xx, xy) = (mat(tr(&|k| nf[k].0)), mat(tr(&|k| nf[k].1))); let yy = &eye(n) - &xx;
            // Symmetrized products keep a lossless structure lossless.
            let pr = |a: &CMat| scale(&(&(&d * a) + &(a * &d)), c(0.5)); let (x, y, o) = (&e - &pr(&xx), &e - &pr(&yy), scale(&pr(&xy), c(-1.0))); wave_q(b, [&x, &o, &o, &y])
        }
    };
    let p = wave_p(b, &ei); let (l, w) = eig(&(&p * &q))?; let g: Vec<c64> = l.iter().map(|v| { let g = wave_sqrt(*v); if g.norm() < 1e-7 { c64::new(1e-7, 1e-7) } else { g } }).collect();
    let v = col_scale(&(&q * &w), &g.iter().map(|g| g.inv()).collect::<Vec<_>>()); let winv = inv(&w); if !all_finite(&winv) { return Err("The layer modes are degenerate and could not be separated.".into()); } Ok(Slab { w, winv, v, g, ez: ei })
}
/// Li's crossed rules: the inverse rule along the field component, Laurent's rule along the other axis.
fn zigzag(b: &Basis, cut: &PlanCut) -> Result<(CMat, CMat), String> {
    if (cut.lat - PI / 2.0).abs() > 1e-9 { return Err("Li’s crossed rules are written for a rectangular lattice. Use the normal-vector rule for an oblique one.".into()); }
    let run = |px: f64, py: f64, swap: bool| -> CMat {
        let s = b.side(); let shapes: Vec<_> = cut.shapes.iter().map(|q| if swap { (q.1, q.0, q.3, q.2, q.4, q.5) } else { *q }).collect();
        let mut ys = vec![-py / 2.0, py / 2.0];
        for q in &shapes { let parts = if q.4 == Plan::Rectangle { 1 } else { 10 * s }; for i in 0..=parts { let t = i as f64 / parts as f64; let u = if q.4 == Plan::Ellipse { -(PI * t).cos() } else { 2.0 * t - 1.0 }; for k in -1..=1 { let y = q.1 + q.3 * u + k as f64 * py; if y > -py / 2.0 && y < py / 2.0 { ys.push(y); } } } }
        ys.sort_by(f64::total_cmp); ys.dedup_by(|a, b| (*a - *b).abs() < 1e-10 * py); let mut acc: Vec<c64> = vec![ZERO; s * s * (2 * s - 1)];
        for w in ys.windows(2) { let ym = (w[0] + w[1]) / 2.0;
            // Media along this line, as half widths of each shape.
            let spans: Vec<(f64, f64, c64)> = shapes.iter().flat_map(|q| (-1..=1).filter_map(move |k| { let v = (ym - q.1 + k as f64 * py) / q.3; if v.abs() >= 1.0 { return None; } let h = q.2 * match q.4 { Plan::Rectangle => 1.0, Plan::Ellipse => (1.0 - v * v).sqrt(), Plan::Diamond => 1.0 - v.abs() }; Some((q.0, h, q.5)) })).collect();
            let co = |m: i32| { let g = 2.0 * PI / px * m as f64; let mut t = if m == 0 { cut.base.inv() } else { ZERO }; for (x, h, e) in &spans { t += (e.inv() - cut.base.inv()) * cis(-g * x) * if m == 0 { 2.0 * h } else { 2.0 * (g * h).sin() / g } / px; } t };
            let row: Vec<c64> = (0..2 * s).map(|i| co(i as i32 - s as i32)).collect(); let a = inv(&Mat::from_fn(s, s, |i, j| row[i + s - j]));
            for d in 0..2 * s - 1 { let g = 2.0 * PI / py * (d as f64 - s as f64 + 1.0); let f = if g == 0.0 { c((w[1] - w[0]) / py) } else { (cis(-g * w[1]) - cis(-g * w[0])) / (c64::new(0.0, -g) * py) }; for i in 0..s { for j in 0..s { acc[(d * s + i) * s + j] += f * a[(i, j)]; } } }
        }
        Mat::from_fn(b.n(), b.n(), |i, j| { let (mut p, mut q) = ((i % s, i / s), (j % s, j / s)); if swap { p = (p.1, p.0); q = (q.1, q.0); } acc[((p.1 + s - 1 - q.1) * s + p.0) * s + q.0] })
    };
    Ok((run(cut.px, cut.py, false), run(cut.py, cut.px, true)))
}

pub fn solve_crossed(sc: &Scene, rule: Rule, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> { solve_tapped(sc, rule, set, rq, None) }
pub fn solve_tapped(sc: &Scene, rule: Rule, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    if sc.kind != Kind::Crossed { return Err("This method needs a structure that is periodic in x and y.".into()); }
    let m = set.harmonics as i32; if m > 9 { return Err("Use at most 9 harmonics per axis: memory grows with the fourth power.".into()); }
    let (e0, k0x, k0y) = incident(sc); let s = 2 * m + 1; let (kx, ky): (Vec<f64>, Vec<f64>) = (0..s * s).map(|i| { let g = reciprocal(sc, i % s - m, i / s - m); (k0x + g.0, k0y + g.1) }).unzip(); let b = Basis { m, kx, ky }; let n = b.n(); let n2 = 2 * n;
    let mut pieces: Vec<(f64, f64, std::rc::Rc<Slab>)> = vec![];
    for l in &sc.layers {
        if l.shapes.is_empty() { pieces.push((l.z0, l.h, std::rc::Rc::new(uniform(&b, l.eps)))); continue; }
        if l.shapes.iter().any(|q| q.wb.max(q.wt) > sc.px * (1.0 + 1e-9)) { return Err("A shape is wider than the period.".into()); }
        let sl = l.slices(if l.vertical() { 1 } else { set.slices.max(1) });
        for w in sl.windows(2) { pieces.push((l.z0 + l.h * w[0], l.h * (w[1] - w[0]), std::rc::Rc::new(patterned(&b, &PlanCut::new(sc, l, l.middle(w[0], w[1])), sc, rule)?))); }
    }
    let (top, bottom) = (uniform(&b, sc.sup), uniform(&b, sc.sub)); let mut y = bottom.v.clone(); let mut ups = vec![];
    for (_, h, p) in pieces.iter().rev() {
        let x: Vec<c64> = p.g.iter().map(|g| (I * g * *h).exp()).collect(); let yw = &y * &p.w; let r = solve(&(&p.v + &yw), &(&p.v - &yw)); let q = row_scale(&x, &col_scale(&r, &x)); let g = inv(&(&eye(n2) + &q));
        y = &(&(&p.v * &(&eye(n2) - &q)) * &g) * &p.winv; ups.push((r, g));
    }
    ups.reverse(); if !all_finite(&y) { return Err("The calculation became numerically unstable.".into()); }
    let i0 = (n - 1) / 2; let mut inc = vec![ZERO; n2]; inc[i0] = e0[0]; inc[i0 + n] = e0[1]; let r = to_vec(&(&top.v + &y).partial_piv_lu().solve(&col(&mul_vec(&(&top.v - &y), &inc))));
    let mut e: Vec<c64> = inc.iter().zip(&r).map(|(a, b)| a + b).collect(); let mut waves = vec![];
    for ((_, h, p), (r, g)) in pieces.iter().zip(&ups) {
        let a = mul_vec(g, &mul_vec(&p.winv, &e)); let xa: Vec<c64> = a.iter().zip(&p.g).map(|(a, g)| a * (I * g * *h).exp()).collect(); let bb = mul_vec(r, &xa); e = mul_vec(&p.w, &xa.iter().zip(&bb).map(|(a, b)| a + b).collect::<Vec<_>>()); waves.push((a, bb));
    }
    let amps: Vec<_> = (0..n).map(|i| { let (a, d) = b.index(i); (a, d, [r[i], r[i + n]], [e[i], e[i + n]]) }).collect();
    let mut o = crossed_orders(sc, &amps); o.unknowns = n2; if o.balance.unwrap() < -0.02 { o.notes.push("R + T exceeds 1: the harmonics are not converged.".into()); }
    // Coefficients of E and of the tangential H at depth z.
    let at = |z: f64| -> [Vec<c64>; 3] {
            let (slab, up, down): (&Slab, Vec<c64>, Vec<c64>) = if z < 0.0 { (&top, (0..n2).map(|i| inc[i] * (I * top.g[i] * z).exp()).collect(), (0..n2).map(|i| r[i] * (-I * top.g[i] * z).exp()).collect()) }
                else if z >= sc.height { (&bottom, (0..n2).map(|i| e[i] * (I * bottom.g[i] * (z - sc.height)).exp()).collect(), vec![ZERO; n2]) }
                else { let k = pieces.partition_point(|p| p.0 <= z).max(1) - 1; let (z0, h, p) = &pieces[k]; let (a, bb) = &waves[k]; (&**p, (0..n2).map(|i| a[i] * (I * p.g[i] * (z - z0)).exp()).collect(), (0..n2).map(|i| bb[i] * (I * p.g[i] * (z0 + h - z)).exp()).collect()) };
            let et = mul_vec(&slab.w, &up.iter().zip(&down).map(|(a, b)| a + b).collect::<Vec<_>>()); let ht = mul_vec(&slab.v, &up.iter().zip(&down).map(|(a, b)| a - b).collect::<Vec<_>>());
            let ez = mul_vec(&slab.ez, &(0..n).map(|i| ht[i] * b.ky[i] - ht[i + n] * b.kx[i]).collect::<Vec<_>>());
            [et, ez, ht]
    };
    if let Some(rq) = rq { let comp = rq.component;
        let window = match rq.plan { Some(_) => { let half = sc.py * sc.lattice.sin() / 2.0; FieldRequest { above: half / sc.k0, below: (half - sc.height) / sc.k0, ..*rq } }, None => *rq }; let level = rq.plan.map(|z| at(z * sc.k0));
        o.field = Some(field_map(sc, &window, sc.px, |z, xs, buf| { let own; let ([et, ez, _], y0) = match &level { Some(l) => (l, z), None => { own = at(z); (&own, rq.y * sc.k0) } };
            for (o, x) in buf.iter_mut().zip(xs) { let mut v = [ZERO; 3]; for i in 0..n { let p = cis(b.kx[i] * x + b.ky[i] * y0); v[0] += et[i] * p; v[1] += et[i + n] * p; v[2] += ez[i] * p; } *o = if comp < 3 { v[comp] } else { c(v.iter().map(|v| v.norm_sqr()).sum::<f64>().sqrt()) }; }
        })); }
    if let Some(tap) = tap {
        let ph = |k: &[f64], v: &[f64]| -> Vec<Vec<c64>> { v.iter().map(|v| k.iter().map(|k| cis(k * v)).collect()).collect() }; let (px, py) = (ph(&b.kx, &tap.x), ph(&b.ky, &tap.y));
        for z in &tap.z {
            let [et, ez, ht] = at(*z); let co: Vec<[c64; 6]> = (0..n).map(|i| [et[i], et[i + n], ez[i], ht[i], ht[i + n], et[i + n] * b.kx[i] - et[i] * b.ky[i]]).collect();
            for y in &py { let row: Vec<[c64; 6]> = co.iter().zip(y).map(|(v, p)| v.map(|v| v * p)).collect(); for x in &px { let mut s = [ZERO; 6]; for (v, p) in row.iter().zip(x) { for k in 0..6 { s[k] += v[k] * p; } } tap.out.push(s); } }
        }
    }
    Ok(o)
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Bands { pub distance: Vec<f64>, pub ticks: Vec<(f64, String)>, pub tm: Vec<Vec<f64>>, pub te: Vec<Vec<f64>>, pub unknowns: usize }
/// Plane-wave expansion for infinitely tall rods with the plan of the first patterned layer. Frequencies are a/λ.
pub fn bands(sc: &Scene, set: &Settings, count: usize, steps: usize) -> Result<Bands, String> {
    if sc.kind != Kind::Crossed { return Err("Band structures need a structure that is periodic in x and y.".into()); }
    let l = sc.layers.iter().find(|l| !l.shapes.is_empty()).ok_or("Add at least one shape.")?; let cut = PlanCut::new(sc, l, 0.5); cut.check()?;
    if cut.shapes.iter().map(|s| s.5).chain([cut.base]).any(|e| e.im.abs() > 1e-6 || e.re <= 0.0) { return Err("Band structures need lossless dielectrics here: absorbing or metallic media give complex bands.".into()); }
    let m = (set.harmonics as i32).min(9); let b = Basis { m, kx: vec![0.0; ((2 * m + 1) * (2 * m + 1)) as usize], ky: vec![] }; let n = b.n(); let g: Vec<(f64, f64)> = (0..n).map(|i| { let q = b.index(i); reciprocal(sc, q.0, q.1) }).collect();
    let eta = inv(&b.toeplitz(|a, d| { let q = reciprocal(sc, a, d); cut.coefficient(q.0, q.1, &|e| e) })); let u = 2.0 * PI / sc.px; let deg = sc.lattice * 180.0 / PI; let square = (sc.px - sc.py).abs() < 1e-9 * sc.px;
    let at = |a: f64, d: f64| { let (p, q) = (reciprocal(sc, 1, 0), reciprocal(sc, 0, 1)); (a * p.0 + d * q.0, a * p.1 + d * q.1) };
    let path: Vec<(&str, (f64, f64))> = if square && (deg - 60.0).abs() < 1e-6 { vec![("Γ", (0.0, 0.0)), ("M", at(0.0, 0.5)), ("K", at(1.0 / 3.0, 2.0 / 3.0)), ("Γ", (0.0, 0.0))] } else if square && (deg - 120.0).abs() < 1e-6 { vec![("Γ", (0.0, 0.0)), ("M", at(0.0, 0.5)), ("K", at(1.0 / 3.0, 1.0 / 3.0)), ("Γ", (0.0, 0.0))] }
        else if (deg - 90.0).abs() < 1e-6 && square { vec![("Γ", (0.0, 0.0)), ("X", at(0.5, 0.0)), ("M", at(0.5, 0.5)), ("Γ", (0.0, 0.0))] } else if (deg - 90.0).abs() < 1e-6 { vec![("Γ", (0.0, 0.0)), ("X", at(0.5, 0.0)), ("S", at(0.5, 0.5)), ("Y", at(0.0, 0.5)), ("Γ", (0.0, 0.0))] } else { return Err("Band paths are defined for rectangular lattices and for the triangular lattice (equal periods at 60° or 120°).".into()) };
    let mut o = Bands { distance: vec![], ticks: vec![(0.0, path[0].0.into())], tm: vec![], te: vec![], unknowns: n }; let mut d0 = 0.0;
    for (s, w) in path.windows(2).enumerate() { let (a, z) = (w[0].1, w[1].1); let len = (z.0 - a.0).hypot(z.1 - a.1) / u;
        for i in if s == 0 { 0 } else { 1 }..=steps { let t = i as f64 / steps as f64; let k: Vec<(f64, f64)> = g.iter().map(|g| (a.0 + (z.0 - a.0) * t + g.0, a.1 + (z.1 - a.1) * t + g.1)).collect(); o.distance.push(d0 + len * t);
            let run = |te: bool| -> Result<Vec<f64>, String> { let h = Mat::from_fn(n, n, |i, j| eta[(i, j)] * if te { k[i].0 * k[j].0 + k[i].1 * k[j].1 } else { k[i].0.hypot(k[i].1) * k[j].0.hypot(k[j].1) }); let mut v = eigvals_hermitian(&h)?; v.sort_by(f64::total_cmp); Ok(v.iter().take(count).map(|v| v.max(0.0).sqrt() / u).collect()) };
            o.tm.push(run(false)?); o.te.push(run(true)?); }
        d0 += len; o.ticks.push((d0, w[1].0.into())); }
    Ok(o)
}
