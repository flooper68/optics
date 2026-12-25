//! Modal and differential methods for x–z cross-sections: ∂z u = P⁻¹ v, ∂z v = −A u, with v = p ∂z u.
//!
//! All variants share one recursion. The admittance Y (v = Y u + y) is carried from the substrate
//! upward, so only decaying exponentials appear, and the fields are then recovered downward.
use crate::{math::*, outcome::*, planar::Planar, scene::*};
use std::f64::consts::PI;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Variant { Laurent, Li, Adaptive, Aperiodic, Exponential, Differential, FiniteDifference }

/// How the unknown vector represents a function of x.
enum Map { Identity, Stretch { x: Vec<f64>, u: Vec<f64>, g: f64 }, Pml { half: f64, d: f64, s: c64 } }
struct Basis { n: usize, width: f64, q0: f64, map: Map, nodes: bool }
impl Basis {
    fn alpha(&self, j: usize) -> f64 { self.q0 + 2.0 * PI / self.width * (j as f64 - (self.n / 2) as f64) }
    /// Physical x and stretch dx/du at u.
    fn at(&self, u: f64) -> (f64, c64) {
        match &self.map {
            Map::Identity => (u, ONE),
            Map::Pml { half, d, s } => { let t = ((u.abs() - half) / d).max(0.0); (u, ONE + *s * t * t) }
            Map::Stretch { x, u: us, g } => {
                let i = (us.partition_point(|v| *v <= u).max(1) - 1).min(us.len() - 2);
                let (du, dx) = (us[i + 1] - us[i], x[i + 1] - x[i]); let t = (u - us[i]) / du; let a3 = g * du - dx;
                (x[i] + dx * t + a3 / (2.0 * PI) * (2.0 * PI * t).sin(), c(dx / du + a3 / du * (2.0 * PI * t).cos()))
            }
        }
    }
    fn u_of(&self, x: f64) -> f64 {
        let Map::Stretch { x: xs, u: us, .. } = &self.map else { return x };
        let i = (xs.partition_point(|v| *v <= x).max(1) - 1).min(xs.len() - 2);
        let (mut a, mut b) = (us[i], us[i + 1]);
        for _ in 0..50 { let m = (a + b) / 2.0; if self.at(m).0 < x { a = m } else { b = m } }
        (a + b) / 2.0
    }
    /// Row vectors that evaluate u and ∂x u at x.
    fn rows(&self, x: f64) -> (Vec<c64>, Vec<c64>) {
        if self.nodes {
            let h = self.width / self.n as f64; let t = (x + self.width / 2.0) / h - 0.5; let i = t.floor(); let f = t - i;
            let (mut a, mut b) = (vec![ZERO; self.n], vec![ZERO; self.n]);
            // Cubic through four neighbours.
            let w = [-f * (f - 1.0) * (f - 2.0) / 6.0, (f + 1.0) * (f - 1.0) * (f - 2.0) / 2.0, -(f + 1.0) * f * (f - 2.0) / 2.0, (f + 1.0) * f * (f - 1.0) / 6.0];
            let d = [-(3.0 * f * f - 6.0 * f + 2.0) / 6.0, (3.0 * f * f - 4.0 * f - 1.0) / 2.0, -(3.0 * f * f - 2.0 * f - 2.0) / 2.0, (3.0 * f * f - 1.0) / 6.0];
            for k in 0..4 { let j = i as i64 + k as i64 - 1; let m = j.rem_euclid(self.n as i64); let ph = cis(self.q0 * self.width * ((j - m) / self.n as i64) as f64);
                a[m as usize] += ph * w[k]; b[m as usize] += ph * (d[k] / h); }
            return (a, b);
        }
        let u = self.u_of(x); let s = self.at(u).1;
        let a: Vec<c64> = (0..self.n).map(|j| cis(self.alpha(j) * u)).collect();
        let b = a.iter().enumerate().map(|(j, v)| I * self.alpha(j) / s * v).collect();
        (a, b)
    }
    /// Toeplitz matrix of a function given on segments of u.
    fn conv(&self, breaks: &[f64], f: &dyn Fn(usize, f64) -> c64, constant: bool) -> CMat {
        let m = self.n as i32 - 1; let g = 2.0 * PI / self.width;
        let mut co = vec![ZERO; (2 * m + 1) as usize];
        for (i, w) in breaks.windows(2).enumerate() {
            if constant {
                let v = f(i, (w[0] + w[1]) / 2.0) / self.width; let (h, mid) = ((w[1] - w[0]) / 2.0, (w[0] + w[1]) / 2.0);
                for k in -m..=m { let t = g * k as f64; co[(k + m) as usize] += v * cis(-t * mid) * if k == 0 { 2.0 * h } else { 2.0 * (t * h).sin() / t }; }
            } else {
                let panels = ((w[1] - w[0]) / self.width * m.max(8) as f64).ceil().max(2.0) as usize; let h = (w[1] - w[0]) / panels as f64;
                for p in 0..panels { for (t, wt) in GAUSS8.iter() {
                    let u = w[0] + h * (p as f64 + 0.5 + t / 2.0); let v = f(i, u) * (wt * h / 2.0 / self.width);
                    let step = cis(-g * u); let mut e = cis(g * u * m as f64) * v;
                    for z in co.iter_mut() { *z += e; e *= step; }
                } }
            }
        }
        Mat::from_fn(self.n, self.n, |i, j| co[(i as i32 - j as i32 + m) as usize])
    }
    /// Coefficients of a smooth function of x.
    fn project(&self, breaks: &[f64], f: &dyn Fn(f64) -> c64) -> Vec<c64> {
        let mut out = vec![ZERO; self.n];
        for w in breaks.windows(2) {
            let panels = ((w[1] - w[0]) / self.width * self.n as f64).ceil().max(2.0) as usize; let h = (w[1] - w[0]) / panels as f64;
            for p in 0..panels { for (t, wt) in GAUSS8.iter() {
                let u = w[0] + h * (p as f64 + 0.5 + t / 2.0); let v = f(u) * (wt * h / 2.0 / self.width);
                for (j, o) in out.iter_mut().enumerate() { *o += v * cis(-self.alpha(j) * u); }
            } }
        }
        out
    }
}
const GAUSS8: [(f64, f64); 8] = [(-0.9602898564975363, 0.1012285362903763), (-0.7966664774136267, 0.2223810344533745), (-0.5255324099163290, 0.3137066458778873), (-0.1834346424956498, 0.3626837833783620),
    (0.1834346424956498, 0.3626837833783620), (0.5255324099163290, 0.3137066458778873), (0.7966664774136267, 0.2223810344533745), (0.9602898564975363, 0.1012285362903763)];

struct Op { p: CMat, pinv: CMat, a: CMat, diagonal: Option<(Vec<c64>, c64)> }
struct Modes { w: CMat, winv: CMat, v: CMat, g: Vec<c64> }
/// Particular solution driven by the background: Σ (U, V) exp(iσ z), z from the layer top.
type Source = Vec<(c64, Vec<c64>, Vec<c64>)>;
enum Body { Modal(Modes), Step { t: [CMat; 4], m: Option<[CMat; 4]>, m1: Option<[CMat; 4]> }, Block(Block) }
/// One stiff step, joined from equal parts by doubling. `ends` gives v at the top and the bottom from u at the top and the bottom.
/// The rest is kept only for pictures of the field: u in the middle of ever smaller parts, `ends` of the smallest one, and the equations at the top and the bottom.
struct Block { ends: [CMat; 4], middle: Vec<[CMat; 2]>, part: Option<[CMat; 4]>, law: Option<[[CMat; 4]; 2]> }
impl Block {
    fn new(t: &[CMat; 4], doublings: usize, law: Option<[[CMat; 4]; 2]>) -> Self {
        let b = inv(&t[1]); let d = &t[3] * &b; let mut p = [scale(&(&b * &t[0]), c(-1.0)), b, &t[2] - &(&d * &t[0]), d]; let (mut middle, mut part) = (vec![], None);
        for k in 0..doublings {
            // Both halves need the same v where they meet, which gives u there.
            let x = inv(&(&p[3] - &p[0])); let (from_top, from_bottom) = (scale(&(&x * &p[2]), c(-1.0)), &x * &p[1]);
            let next = [&p[0] + &(&p[1] * &from_top), &p[1] * &from_bottom, &p[2] * &from_top, &p[3] + &(&p[2] * &from_bottom)];
            if law.is_some() && doublings - k <= 3 { if part.is_none() { part = Some(p); } middle.push([from_top, from_bottom]); }
            p = next;
        }
        middle.reverse(); Block { ends: p, middle, part, law }
    }
    /// u, v and their derivatives at the borders of the parts, from u at both ends.
    fn inside(&self, top: &[c64], bottom: &[c64]) -> Vec<(Vec<c64>, Vec<c64>)> {
        let Some(law) = &self.law else { return vec![(top.to_vec(), vec![]), (bottom.to_vec(), vec![])] };
        let sum = |a: &CMat, u: &[c64], b: &CMat, v: &[c64]| { let mut o = mul_vec(a, u); axpy(&mut o, ONE, &mul_vec(b, v)); o };
        let mut us = vec![top.to_vec(), bottom.to_vec()];
        for [a, b] in &self.middle { let mut next = vec![us[0].clone()]; for w in us.windows(2) { next.push(sum(a, &w[0], b, &w[1])); next.push(w[1].clone()); } us = next; }
        let (p, last) = (self.part.as_ref().unwrap_or(&self.ends), us.len() - 1);
        (0..=last).map(|i| { let v = if i < last { sum(&p[0], &us[i], &p[1], &us[i + 1]) } else { sum(&p[2], &us[i - 1], &p[3], &us[i]) }; let t = i as f64 / last as f64;
            let (a, b) = (sum(&law[0][0], &us[i], &law[0][1], &v), sum(&law[1][0], &us[i], &law[1][1], &v)); (us[i].clone(), a.iter().zip(&b).map(|(a, b)| a * (1.0 - t) + b * t).collect()) }).collect()
    }
}
struct Piece { z0: f64, h: f64, body: std::rc::Rc<Body>, src: Source }
/// Solved piece.
struct Solved { z0: f64, h: f64, body: std::rc::Rc<Body>, src: Source, a: Vec<c64>, b: Vec<c64>, da: Vec<c64>, db: Vec<c64> }

struct Problem<'a> { sc: &'a Scene, basis: Basis, variant: Variant, slices: usize }

fn norm_max(m: &CMat) -> f64 { (0..m.ncols()).flat_map(|j| (0..m.nrows()).map(move |i| (i, j))).map(|k| m[k].norm()).fold(0.0, f64::max) }
fn modes(op: &Op) -> Result<Modes, String> {
    let n = op.a.nrows();
    if let Some((g, p)) = &op.diagonal {
        let g: Vec<c64> = g.iter().map(|g| if g.norm() < 1e-9 { c64::new(1e-9, 1e-9) } else { *g }).collect();
        return Ok(Modes { w: eye(n), winv: eye(n), v: diag(&g.iter().map(|x| I * x * *p).collect::<Vec<_>>()), g });
    }
    let (l, w) = eig(&(&op.pinv * &op.a))?;
    let g: Vec<c64> = settled(l).iter().map(|x| { let g = wave_sqrt(*x); if g.norm() < 1e-9 { c64::new(1e-9, 1e-9) } else { g } }).collect();
    let v = &op.p * &col_scale(&w, &g.iter().map(|x| I * x).collect::<Vec<_>>());
    let winv = inv(&w);
    if !all_finite(&winv) || norm_max(&winv) * norm_max(&w) > 1e9 { return Err("The layer eigenmodes are numerically dependent. Change the number of harmonics slightly.".into()); }
    Ok(Modes { w, winv, v, g })
}

impl Problem<'_> {
    fn op(&self, cut: &Cut) -> Op {
        let b = &self.basis; let n = b.n; let sc = self.sc; let te = sc.pol == Pol::TE;
        let uniform = cut.eps.len() == 1;
        if b.nodes { return self.nodes_op(cut); }
        if uniform && matches!(b.map, Map::Identity) {
            let e = cut.eps[0]; let p = sc.p(e);
            let d: Vec<c64> = (0..n).map(|j| wave_sqrt(e - b.alpha(j).powi(2))).collect();
            return Op { p: scale(&eye(n), p), pinv: scale(&eye(n), p.inv()), a: diag(&d.iter().map(|g| p * g * g).collect::<Vec<_>>()), diagonal: Some((d, p)) };
        }
        let (br, seg) = self.breaks(cut); let constant = matches!(b.map, Map::Identity);
        let cv = |f: &dyn Fn(c64, c64) -> c64| b.conv(&br, &|i, u| f(cut.eps[seg[i]], b.at(u).1), constant);
        let (p, pinv, q, bm);
        if te { p = cv(&|_, s| s); pinv = inv(&p); q = cv(&|e, s| s * e); bm = pinv.clone(); }
        else {
            if self.variant == Variant::Laurent { pinv = cv(&|e, _| e); p = inv(&pinv); } else { p = cv(&|e, s| s / e); pinv = inv(&p); }
            q = cv(&|_, s| s); bm = inv(&cv(&|e, s| s * e));
        }
        let d: Vec<c64> = (0..n).map(|j| I * b.alpha(j)).collect();
        Op { a: &q + &row_scale(&d, &col_scale(&bm, &d)), p, pinv, diagonal: None }
    }
    /// Modes of a uniform layer. Opposite orders are degenerate at normal and Littrow incidence, so
    /// these come from a Hermitian problem (or are written down) instead of the general eigensolver.
    fn uniform_modes(&self, e: c64, cut: &Cut) -> Result<Modes, String> {
        let b = &self.basis; let n = b.n; let p = self.sc.p(e);
        let finish = |w: CMat, winv: CMat, mu: Vec<f64>, pw: CMat| {
            let g: Vec<c64> = mu.iter().map(|m| { let g = wave_sqrt(e + *m); if g.norm() < 1e-9 { c64::new(1e-9, 1e-9) } else { g } }).collect();
            let v = col_scale(&pw, &g.iter().map(|x| I * x * p).collect::<Vec<_>>()); Ok(Modes { w, winv, v, g })
        };
        if b.nodes {
            let h = b.width / n as f64; let s = 1.0 / (n as f64).sqrt();
            let w = Mat::from_fn(n, n, |i, j| cis(b.alpha(j) * ((i as f64 + 0.5) * h - b.width / 2.0)) * s);
            let mu = (0..n).map(|j| (2.0 * (b.alpha(j) * h).cos() - 2.0) / (h * h)).collect();
            return finish(w.clone(), w.adjoint().to_owned(), mu, w);
        }
        if !matches!(b.map, Map::Stretch { .. }) { return modes(&self.op(cut)); }
        let (br, _) = self.breaks(cut); let st = b.conv(&br, &|_, u| b.at(u).1, false);
        let herm = |m: &CMat| m.self_adjoint_eigen(faer::Side::Lower).map_err(|e| format!("Eigenvalue solver: {e:?}"));
        let es = herm(&st)?; let (u, l) = (es.U().to_owned(), es.S().column_vector().to_owned());
        let pow = |k: f64| &col_scale(&u, &(0..n).map(|i| c(l[i].re.powf(k))).collect::<Vec<_>>()) * &u.adjoint().to_owned();
        let (half, ihalf, si) = (pow(0.5), pow(-0.5), pow(-1.0)); let d: Vec<c64> = (0..n).map(|j| c(b.alpha(j))).collect();
        let h = &(&ihalf * &row_scale(&d, &col_scale(&si, &d))) * &ihalf; let eh = herm(&scale(&h, c(-1.0)))?;
        let x = eh.U().to_owned(); let mu = (0..n).map(|i| eh.S().column_vector()[i].re).collect();
        finish(&ihalf * &x, &x.adjoint().to_owned() * &half, mu, &half * &x)
    }
    /// Breakpoints in u and the cut segment each one belongs to.
    fn breaks(&self, cut: &Cut) -> (Vec<f64>, Vec<usize>) {
        let mut v: Vec<f64> = cut.x.clone();
        match &self.basis.map {
            Map::Identity => {}
            Map::Pml { half, .. } => { v.push(-half); v.push(*half); }
            Map::Stretch { x, u, .. } => {
                let id = |i: usize| cut.eps_index((x[i] + x[i + 1]) / 2.0);
                return (u.clone(), (0..x.len() - 1).map(id).collect());
            }
        }
        v.sort_by(f64::total_cmp); v.dedup_by(|a, b| (*a - *b).abs() < 1e-12);
        let s = v.windows(2).map(|w| cut.eps_index((w[0] + w[1]) / 2.0)).collect();
        (v, s)
    }
    /// Second-order finite differences in x (eigenmode expansion on a grid).
    fn nodes_op(&self, cut: &Cut) -> Op {
        let b = &self.basis; let n = b.n; let h = b.width / n as f64; let sc = self.sc;
        let avg = |x0: f64, f: &dyn Fn(c64) -> c64| { let mut s = ZERO; for (i, w) in cut.x.windows(2).enumerate() { for k in [-1.0, 0.0, 1.0] { let o = (x0 + h).min(w[1] + k * b.width) - x0.max(w[0] + k * b.width); if o > 0.0 { s += f(cut.eps[i]) * (o / h); } } } s };
        let left = |i: usize| -b.width / 2.0 + i as f64 * h;
        let te = sc.pol == Pol::TE; let ph = cis(b.q0 * b.width);
        let p: Vec<c64> = (0..n).map(|i| if te { ONE } else { avg(left(i), &|e| e.inv()) }).collect();
        // Edge i lies between nodes i-1 and i; the harmonic mean of ε⁻¹ keeps the normal flux continuous.
        let pe: Vec<c64> = (0..n).map(|i| if te { ONE } else { avg(left(i) - h / 2.0, &|e| e).inv() }).collect();
        let mut a = Mat::zeros(n, n);
        for i in 0..n {
            let r = (i + 1) % n;
            a[(i, i)] += if te { avg(left(i), &|e| e) } else { ONE } - (pe[i] + pe[r]) / (h * h);
            a[(i, r)] += pe[r] / (h * h) * if r == 0 { ph } else { ONE };
            a[(r, i)] += pe[r] / (h * h) * if r == 0 { ph.conj() } else { ONE };
        }
        let pinv: Vec<c64> = p.iter().map(|v| v.inv()).collect();
        Op { p: diag(&p), pinv: diag(&pinv), a, diagonal: None }
    }
    /// Generator of the first-order system at one depth, with vector factorization for sloped walls (TM).
    fn generator(&self, l: &Layer, s: f64) -> [CMat; 4] {
        let sc = self.sc; let b = &self.basis; let n = b.n; let cut = l.cut(s, sc.px, true);
        if sc.pol == Pol::TE || cut.eps.len() == 1 || cut.slope.iter().all(|v| v.abs() < 1e-9) {
            let o = self.op(&cut); return [Mat::zeros(n, n), o.pinv, scale(&o.a, c(-1.0)), Mat::zeros(n, n)];
        }
        let (br, seg) = self.breaks(&cut);
        let cv = |f: &dyn Fn(usize, f64) -> c64, k: bool| b.conv(&br, f, k);
        let e = cv(&|i, _| cut.eps[seg[i]], true); let ei = inv(&cv(&|i, _| cut.eps[seg[i]].inv(), true));
        let (qxx, qxz, qzx, qzz) = if cut.eps.iter().any(|e| e.re < 0.0) {
            // Direction of the wall normal (cos t, sin t) ∝ (1, −dx/dz), turned evenly from wall to wall. A normal and its opposite describe the same wall,
            // so every turn is the shorter one. After a full period the direction must return to itself and not to its opposite.
            let (at, first): (Vec<f64>, Vec<f64>) = cut.x[1..cut.x.len() - 1].iter().zip(&cut.slope).map(|(x, d)| (*x, (-d).atan())).unzip(); let m = at.len();
            let mut turn: Vec<f64> = (0..m).map(|k| { let d = first[(k + 1) % m] - first[k]; d - PI * (d / PI).round() }).collect();
            if (turn.iter().sum::<f64>() / PI).round() as i64 % 2 != 0 { let k = (0..m).max_by(|a, b| turn[*a].abs().total_cmp(&turn[*b].abs())).unwrap(); turn[k] -= PI * if turn[k] > 0.0 { 1.0 } else { -1.0 }; }
            let mut angle = vec![first[0]]; for d in &turn { angle.push(angle[angle.len() - 1] + d); }
            let normal = |x: f64| { let k = at.partition_point(|w| *w <= x); let (k, x) = if k == 0 { (m - 1, x + b.width) } else { (k - 1, x) }; let end = if k + 1 < m { at[k + 1] } else { at[0] + b.width }; let t = angle[k] + turn[k] * (x - at[k]) / (end - at[k]); (t.cos(), t.sin()) };
            let (nx, nz) = (cv(&|_, x| c(normal(x).0), false), cv(&|_, x| c(normal(x).1), false));
            // Laurent's rule acts between two projections on the wall, the inverse rule between two projections on its normal. A material that absorbs then stays one after the sums are cut off,
            // whatever the wall looks like. Products such as [[ε]][[N²]] can create energy, and with metals they do.
            let (ex, ez, ix, iz) = (&e * &nx, &e * &nz, &ei * &nx, &ei * &nz);
            let (qxx, qzz) = (&(&nz * &ez) + &(&nx * &ix), &(&nx * &ex) + &(&nz * &iz)); let (qxz, qzx) = (&(&nx * &iz) - &(&nz * &ex), &(&nz * &ix) - &(&nx * &ez));
            (qxx, qxz, qzx, qzz)
        } else {
            // Wall normal N ∝ (1, −dx/dz): twice its angle is interpolated between neighbouring walls.
            let walls: Vec<(f64, f64)> = cut.x[1..cut.x.len() - 1].iter().zip(&cut.slope).map(|(x, d)| (*x, 2.0 * (-d).atan())).collect();
            let normal = |x: f64| {
                let k = walls.partition_point(|w| w.0 <= x); let m = walls.len();
                let (a, z) = if k == 0 { let w = walls[m - 1]; ((w.0 - b.width, w.1), walls[0]) } else if k == m { (walls[m - 1], (walls[0].0 + b.width, walls[0].1)) } else { (walls[k - 1], walls[k]) };
                let mut d = z.1 - a.1; while d > PI { d -= 2.0 * PI; } while d < -PI { d += 2.0 * PI; }
                let t = a.1 + d * (x - a.0) / (z.0 - a.0); (t.cos(), t.sin())
            };
            let nn = cv(&|_, x| c((1.0 + normal(x).0) / 2.0), false); let xz = cv(&|_, x| c(normal(x).1 / 2.0), false);
            let zz = &eye(n) - &nn; let dl = &e - &ei;
            let (qxx, qzz) = (&(&e * &zz) + &(&ei * &nn), &(&e * &nn) + &(&ei * &zz)); let qxz = scale(&(&dl * &xz), c(-1.0));
            (qxx, qxz.clone(), qxz, qzz)
        };
        let qi = inv(&qzz); let d: Vec<c64> = (0..n).map(|j| I * b.alpha(j)).collect();
        let qid = col_scale(&qi, &d); let qiz = &qi * &qzx;
        [scale(&(&qxz * &qid), c(-1.0)), &qxx - &(&qxz * &qiz), scale(&(&eye(n) + &row_scale(&d, &qid)), c(-1.0)), scale(&row_scale(&d, &qiz), c(-1.0))]
    }
}
impl Cut { fn eps_index(&self, x: f64) -> usize { (self.x.partition_point(|b| *b <= x).max(1) - 1).min(self.eps.len() - 1) } }

fn join(m: &[CMat; 4]) -> CMat { let n = m[0].nrows(); Mat::from_fn(2 * n, 2 * n, |i, j| m[(i / n) * 2 + j / n][(i % n, j % n)]) }
fn split(m: &CMat) -> [CMat; 4] { let n = m.nrows() / 2; std::array::from_fn(|k| Mat::from_fn(n, n, |i, j| m[(i + (k / 2) * n, j + (k % 2) * n)])) }
fn axpy(a: &mut [c64], s: c64, b: &[c64]) { for (x, y) in a.iter_mut().zip(b) { *x += s * y; } }
fn sub(a: &[c64], b: &[c64]) -> Vec<c64> { a.iter().zip(b).map(|(x, y)| x - y).collect() }
fn source_at(s: &Source, z: f64, n: usize) -> (Vec<c64>, Vec<c64>) {
    let (mut u, mut v) = (vec![ZERO; n], vec![ZERO; n]);
    for (k, a, b) in s { let e = (I * k * z).exp(); axpy(&mut u, e, a); axpy(&mut v, e, b); }
    (u, v)
}

pub fn solve_scene(sc: &Scene, variant: Variant, set: &Settings, field: Option<&FieldRequest>) -> Result<Outcome, String> { solve_tapped(sc, variant, set, field, None) }
pub fn solve_tapped(sc: &Scene, variant: Variant, set: &Settings, field: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let finite = variant == Variant::Aperiodic;
    if finite != (sc.kind == Kind::Finite) { return Err(if finite { "The aperiodic method needs a finite structure." } else { "This method needs a periodic structure." }.into()); }
    let n = 2 * set.harmonics + 1; let mut notes = vec![];
    let nodes = variant == Variant::FiniteDifference;
    let basis = if finite {
        let b = sc.bounds().ok_or("Add at least one shape: a uniform stack does not scatter.")?;
        if b.0 <= -sc.px / 2.0 + 0.3 || b.1 >= sc.px / 2.0 - 0.3 { return Err("The shapes reach the edge of the window. Widen the window so that they stay clear of the absorbing layers.".into()); }
        let d = set.pml * 2.0 * PI;
        // Attenuation exp(-∫ Im s) with a quadratic profile; 45° stretch damps grazing and evanescent waves too.
        Basis { n, width: sc.px + 2.0 * d, q0: 0.0, map: Map::Pml { half: sc.px / 2.0, d, s: c64::new(4.0, 4.0) * (14.0 / (4.0 * d)).max(0.3) }, nodes: false }
    } else if variant == Variant::Adaptive {
        if sc.layers.iter().any(|l| !l.vertical()) { return Err("Adaptive resolution needs vertical walls: the wall positions must be the same at every depth.".into()); }
        let mut x: Vec<f64> = sc.layers.iter().flat_map(|l| { let q = l.cut(0.5, sc.px, true); q.x[1..q.x.len() - 1].to_vec() }).collect();
        x.push(-sc.px / 2.0); x.push(sc.px / 2.0); x.sort_by(f64::total_cmp); x.dedup_by(|a, b| (*a - *b).abs() < 1e-9 * sc.px);
        if x.windows(2).any(|w| w[1] - w[0] < sc.px / 60.0) { return Err("Two walls are too close together for adaptive resolution.".into()); }
        Basis { n, width: sc.px, q0: sc.alpha(), map: Map::Stretch { u: x.clone(), x, g: 0.05 }, nodes: false }
    } else { Basis { n: if nodes { ((sc.px / (2.0 * PI) * set.resolution).ceil() as usize).max(8) } else { n }, width: sc.px, q0: sc.alpha(), map: Map::Identity, nodes } };
    let n = basis.n;
    let pb = Problem { sc, basis, variant, slices: set.slices.max(1) };
    let uniform = |e: c64| Cut { x: vec![-pb.basis.width / 2.0, pb.basis.width / 2.0], eps: vec![e], slope: vec![] };
    let mut cache: Vec<(c64, std::rc::Rc<Body>)> = vec![];
    let mut homogeneous = |e: c64| -> Result<std::rc::Rc<Body>, String> {
        if let Some(h) = cache.iter().find(|h| h.0 == e) { return Ok(h.1.clone()); }
        let m = std::rc::Rc::new(Body::Modal(pb.uniform_modes(e, &uniform(e))?)); cache.push((e, m.clone())); Ok(m)
    };
    let (top, bottom) = (homogeneous(sc.sup)?, homogeneous(sc.sub)?);
    let bg = finite.then(|| Planar::new(sc, sc.alpha(), true));

    let pictured = field.is_some() || tap.is_some();
    let mut pieces: Vec<Piece> = vec![];
    for (li, l) in sc.layers.iter().enumerate() {
        if l.shapes.is_empty() { pieces.push(Piece { z0: l.z0, h: l.h, body: homogeneous(l.eps)?, src: vec![] }); continue; }
        if variant == Variant::Differential {
            let ns = if l.vertical() { ((l.h * 2.0).ceil() as usize).max(4) } else { pb.slices }; let sl = l.slices(ns);
            let g = 3f64.sqrt() / 6.0; let mut m0 = pb.generator(l, 1e-6);
            for i in 0..ns {
                let (zi, h) = (l.z0 + l.h * sl[i], l.h * (sl[i + 1] - sl[i]));
                let s = |t: f64| (sl[i] + t * (sl[i + 1] - sl[i])).clamp(1e-6, 1.0 - 1e-6);
                let (a, b) = (join(&pb.generator(l, s(0.5 - g))), join(&pb.generator(l, s(0.5 + g))));
                // Fourth-order Magnus step.
                let om = &scale(&(&a + &b), c(h / 2.0)) + &scale(&(&(&b * &a) - &(&a * &b)), c(3f64.sqrt() * h * h / 12.0));
                let m1 = pb.generator(l, s(1.0));
                // A step must not amplify round-off, so stiff steps are halved.
                // How fast fields grow follows from the matrix itself: in a metal it can be far more than in the waves outside.
                let size = |m: &CMat| { let (mut r, mut c0) = (vec![0.0; n], vec![0.0; n]); for j in 0..n { for i in 0..n { let v = m[(i, j)].norm(); r[i] += v; c0[j] += v; } } let top = |v: &[f64]| v.iter().cloned().fold(0.0, f64::max); (top(&r) * top(&c0)).sqrt() };
                let q = split(&om); let growth = (size(&q[1]) * size(&q[2])).sqrt() + size(&q[0]).max(size(&q[3]));
                let halve = (growth.log2().ceil() - 2.0).clamp(0.0, 9.0) as i32; let parts = 1usize << halve;
                let t = split(&expm(&scale(&om, c(1.0 / parts as f64))));
                let body = if halve == 0 { Body::Step { t, m: Some(m0), m1: Some(m1.clone()) } } else { Body::Block(Block::new(&t, halve as usize, pictured.then(|| [m0, m1.clone()]))) };
                pieces.push(Piece { z0: zi, h, src: vec![], body: std::rc::Rc::new(body) });
                m0 = m1;
            }
            continue;
        }
        let sl = l.slices(if l.vertical() { 1 } else { pb.slices });
        for w in sl.windows(2) {
            let (z0, h) = (l.z0 + l.h * w[0], l.h * (w[1] - w[0]));
            let cut = l.cut(l.middle(w[0], w[1]), if finite { pb.basis.width } else { sc.px }, !finite);
            if cut.eps.len() == 1 { pieces.push(Piece { z0, h, body: homogeneous(cut.eps[0])?, src: vec![] }); continue; }
            let op = pb.op(&cut);
            if variant == Variant::Exponential {
                let g = [Mat::zeros(n, n), op.pinv, scale(&op.a, c(-1.0)), Mat::zeros(n, n)];
                let ns = (h * (n as f64 * PI / pb.basis.width).max(sc.max_index())).ceil().max(1.0) as usize;
                let body = std::rc::Rc::new(Body::Step { t: split(&expm(&scale(&join(&g), c(h / ns as f64)))), m: Some(g), m1: None });
                for k in 0..ns { pieces.push(Piece { z0: z0 + h * k as f64 / ns as f64, h: h / ns as f64, body: body.clone(), src: vec![] }); }
                continue;
            }
            let mut src: Source = vec![];
            if let Some(bg) = &bg { src = contrast(&pb, &cut, l.eps, &op, bg.layer(li), z0 - l.z0, l.h); }
            pieces.push(Piece { z0, h, body: std::rc::Rc::new(Body::Modal(modes(&op)?)), src });
        }
    }

    // Upward pass.
    let half = |b: &Body| -> CMat { let Body::Modal(m) = b else { unreachable!() }; &m.v * &m.winv };
    let mut y = half(&bottom); let mut y0 = vec![ZERO; n];
    enum Up { Modal { r: CMat, r0: Vec<c64>, g: CMat }, Step(CMat), /** u at the bottom from u at the top. */ Block(CMat) }
    let mut ups = Vec::with_capacity(pieces.len());
    for p in pieces.iter().rev() {
        match &*p.body {
            Body::Modal(m) => {
                let x: Vec<c64> = m.g.iter().map(|g| (I * g * p.h).exp()).collect();
                let yw = &y * &m.w; let lu = (&m.v + &yw).partial_piv_lu();
                use faer::prelude::*;
                let r = lu.solve(&(&m.v - &yw));
                let (ut, vt) = source_at(&p.src, 0.0, n); let (ub, vb) = source_at(&p.src, p.h, n);
                let mut rhs = mul_vec(&y, &ub); for i in 0..n { rhs[i] = vb[i] - rhs[i] - y0[i]; }
                let r0 = to_vec(&lu.solve(&col(&rhs)));
                let q = row_scale(&x, &col_scale(&r, &x)); let g = inv(&(&eye(n) + &q));
                let t = &(&m.v * &(&eye(n) - &q)) * &g;
                y = &t * &m.winv;
                let xr: Vec<c64> = (0..n).map(|i| x[i] * r0[i]).collect();
                let (a, b, d) = (mul_vec(&y, &ut), mul_vec(&t, &xr), mul_vec(&m.v, &xr));
                y0 = (0..n).map(|i| vt[i] - a[i] - b[i] - d[i]).collect();
                ups.push(Up::Modal { r, r0, g });
            }
            Body::Block(b) => { let down = solve(&(&y - &b.ends[3]), &b.ends[2]); y = &b.ends[0] + &(&b.ends[1] * &down); ups.push(Up::Block(down)); }
            Body::Step { t, .. } => { y = solve(&(&t[3] - &(&y * &t[1])), &(&(&y * &t[0]) - &t[2])); ups.push(Up::Step(y.clone())); }
        }
    }
    if !all_finite(&y) { return Err("The calculation became numerically unstable. Reduce the harmonics or increase the slices.".into()); }
    ups.reverse();
    let Body::Modal(tm) = &*top else { unreachable!() }; let Body::Modal(bm) = &*bottom else { unreachable!() };
    let yt = half(&top); let a0 = sc.alpha(); let b0 = wave_sqrt(sc.sup - a0 * a0);
    let inc: Vec<c64> = if finite { vec![ZERO; n] } else if nodes { (0..n).map(|i| cis(a0 * ((i as f64 + 0.5) / n as f64 - 0.5) * sc.px)).collect() }
        else { let (br, _) = pb.breaks(&uniform(sc.sup)); pb.basis.project(&br, &|u| cis(a0 * pb.basis.at(u).0)) };
    let mut rhs = mul_vec(&yt, &inc); for i in 0..n { rhs[i] = rhs[i] * 2.0 - y0[i]; }
    let u_top = to_vec(&solve(&(&y + &yt), &col(&rhs)));
    // Downward pass.
    let mut u = u_top.clone(); let mut solved = Vec::with_capacity(pieces.len());
    for (p, up) in pieces.into_iter().zip(ups) {
        let s = match (&*p.body, up) {
            (Body::Modal(m), Up::Modal { r, r0, g }) => {
                let x: Vec<c64> = m.g.iter().map(|g| (I * g * p.h).exp()).collect();
                let mut w = mul_vec(&m.winv, &sub(&u, &source_at(&p.src, 0.0, n).0)); for i in 0..n { w[i] -= x[i] * r0[i]; }
                let a = mul_vec(&g, &w); let xa: Vec<c64> = (0..n).map(|i| x[i] * a[i]).collect();
                let mut b = mul_vec(&r, &xa); axpy(&mut b, ONE, &r0);
                let sum: Vec<c64> = (0..n).map(|i| xa[i] + b[i]).collect(); u = mul_vec(&m.w, &sum); axpy(&mut u, ONE, &source_at(&p.src, p.h, n).0);
                Solved { z0: p.z0, h: p.h, body: p.body.clone(), src: p.src, a, b, da: vec![], db: vec![] }
            }
            (Body::Step { t, m, m1 }, Up::Step(y)) => {
                let v = mul_vec(&y, &u); let (mut u1, mut v1) = (mul_vec(&t[0], &u), mul_vec(&t[2], &u)); axpy(&mut u1, ONE, &mul_vec(&t[1], &v)); axpy(&mut v1, ONE, &mul_vec(&t[3], &v));
                let g = m.as_ref().unwrap(); let g1 = m1.as_ref().unwrap_or(g);
                let d = |g: &[CMat; 4], u: &[c64], v: &[c64]| { let mut o = mul_vec(&g[0], u); axpy(&mut o, ONE, &mul_vec(&g[1], v)); o };
                let (da, db) = (d(g, &u, &v), d(g1, &u1, &v1)); let a = std::mem::replace(&mut u, u1);
                Solved { z0: p.z0, h: p.h, body: p.body.clone(), src: vec![], a, b: u.clone(), da, db }
            }
            (Body::Block(b), Up::Block(down)) => {
                let below = mul_vec(&down, &u); let points = b.inside(&u, &below); let parts = points.len() - 1; u = below;
                for (k, w) in points.windows(2).enumerate() { let h = p.h / parts as f64; solved.push(Solved { z0: p.z0 + h * k as f64, h, body: p.body.clone(), src: vec![], a: w[0].0.clone(), b: w[1].0.clone(), da: w[0].1.clone(), db: w[1].1.clone() }); }
                continue;
            }
            _ => unreachable!(),
        };
        solved.push(s);
    }
    let up = mul_vec(&tm.winv, &sub(&u_top, &inc)); let down = mul_vec(&bm.winv, &u);
    // Coefficients of u and ∂z u at depth z (without the background for finite structures).
    let coef = |z: f64| -> (Vec<c64>, Vec<c64>) {
        let modal = |m: &Modes, f: &dyn Fn(usize) -> (c64, c64)| { let (mut a, mut b) = (vec![ZERO; n], vec![ZERO; n]); for i in 0..n { let (p, q) = f(i); a[i] = p + q; b[i] = I * m.g[i] * (p - q); } (mul_vec(&m.w, &a), mul_vec(&m.w, &b)) };
        if z < 0.0 {
            let (mut a, mut b) = modal(tm, &|i| (ZERO, up[i] * (-I * tm.g[i] * z).exp())); let e = (I * b0 * z).exp();
            axpy(&mut a, e, &inc); axpy(&mut b, I * b0 * e, &inc); return (a, b);
        }
        let i = solved.partition_point(|s| s.z0 + s.h <= z);
        let Some(s) = solved.get(i) else { return modal(bm, &|i| (down[i] * (I * bm.g[i] * (z - sc.height)).exp(), ZERO)) };
        let t = z - s.z0;
        match &*s.body {
            Body::Modal(m) => { let (mut a, mut b) = modal(m, &|i| (s.a[i] * (I * m.g[i] * t).exp(), s.b[i] * (I * m.g[i] * (s.h - t)).exp()));
                for (k, us, _) in &s.src { let e = (I * k * t).exp(); axpy(&mut a, e, us); axpy(&mut b, I * k * e, us); } (a, b) }
            Body::Step { .. } | Body::Block(_) => { let (h, x) = (s.h, t / s.h); let (x2, x3) = (x * x, x * x * x);
                let w = [2.0 * x3 - 3.0 * x2 + 1.0, -2.0 * x3 + 3.0 * x2, h * (x3 - 2.0 * x2 + x), h * (x3 - x2)]; let d = [(6.0 * x2 - 6.0 * x) / h, (6.0 * x - 6.0 * x2) / h, 3.0 * x2 - 4.0 * x + 1.0, 3.0 * x2 - 2.0 * x];
                let f = |w: [f64; 4]| (0..n).map(|i| s.a[i] * w[0] + s.b[i] * w[1] + s.da[i] * w[2] + s.db[i] * w[3]).collect::<Vec<_>>(); (f(w), f(d)) }
        }
    };

    let mut out = if finite {
        let bg = bg.as_ref().unwrap(); let mut o = Outcome::default();
        let clear = { let b = sc.bounds().unwrap(); (b.0 + sc.px / 2.0).min(sc.px / 2.0 - b.1) };
        let memo = std::cell::RefCell::new((f64::NAN, vec![], vec![]));
        o.scattering = Some(scattering(sc, bg, (clear * 0.5).min(1.0), &|x, z| {
            if memo.borrow().0 != z { let (a, b) = coef(z); *memo.borrow_mut() = (z, a, b); }
            let m = memo.borrow(); let (r, d) = pb.basis.rows(x); let dot = |a: &[c64], b: &[c64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<c64>();
            (dot(&r, &m.1), dot(&d, &m.1), dot(&r, &m.2))
        })?);
        o
    } else {
        let g = 2.0 * PI / sc.px; let mx = ((sc.sup.sqrt().re.max(sc.sub.sqrt().re) + a0.abs()) / g).ceil() as i32 + 1; let listed = if nodes { mx } else { mx.min(set.harmonics as i32) };
        // Every order carries power into an absorbing substrate, also those that are not listed.
        let mx = if sc.sub.im > 1e-9 && !nodes { set.harmonics as i32 } else { listed };
        let ru = sub(&u_top, &inc);
        let pr = |v: &[c64], m: i32| -> c64 {
            if nodes { let h = sc.px / n as f64; return v.iter().enumerate().map(|(i, x)| x * cis(-(a0 + g * m as f64) * ((i as f64 + 0.5) * h - sc.px / 2.0))).sum::<c64>() / n as f64; }
            if matches!(pb.basis.map, Map::Identity) { return v[(m + (n / 2) as i32) as usize]; }
            let (br, _) = pb.breaks(&uniform(ONE)); let am = a0 + g * m as f64;
            pb.basis.project(&br, &|u| { let (x, s) = pb.basis.at(u); cis(am * x) * s.conj() }).iter().zip(v).map(|(a, b)| a.conj() * b).sum()
        };
        let (r, t): (Vec<c64>, Vec<c64>) = (-mx..=mx).map(|m| (pr(&ru, m), pr(&u, m))).unzip();
        let mut o = grating_orders(sc, &r, &t, -mx); o.orders.retain(|v| v.m.abs() <= listed); o
    };
    out.unknowns = n;
    if let Some(rq) = field {
        let mut rows: Vec<Vec<c64>> = vec![];
        out.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| {
            if rows.is_empty() { rows = xs.iter().map(|x| pb.basis.rows(*x).0).collect(); }
            let a = coef(z).0; let b = bg.as_ref().map(|b| b.depth(z).0);
            for (i, r) in rows.iter().enumerate() { buf[i] = r.iter().zip(&a).map(|(x, y)| x * y).sum::<c64>() + b.map_or(ZERO, |b| b * cis(a0 * xs[i])); }
        }));
    }
    if let Some(tap) = tap {
        // E = i/ε ∇×H and H = −i ∇×E. Ex jumps at a wall and is divided there; Ez does not, so its coefficients are, which keeps it free of ringing.
        let rows: Vec<_> = tap.x.iter().map(|x| pb.basis.rows(*x)).collect(); let smooth = matches!(pb.basis.map, Map::Identity) && !nodes; let mut last: Option<(usize, usize, CMat)> = None;
        let dot = |a: &[c64], b: &[c64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<c64>();
        for z in &tap.z {
            let (a, d) = coef(*z); let layer = sc.layers.iter().position(|l| *z >= l.z0 && *z < l.z0 + l.h).filter(|i| !sc.layers[*i].shapes.is_empty());
            let mut mid = 0.0; let slice = layer.map(|i| { let l = &sc.layers[i]; let s = ((z - l.z0) / l.h).clamp(0.0, 1.0); let sl = l.slices(if l.vertical() { 1 } else { pb.slices }); let k = (sl.partition_point(|v| *v <= s).max(1) - 1).min(sl.len() - 2); mid = l.middle(sl[k], sl[k + 1]); (i, k) });
            let cut = layer.map(|i| sc.layers[i].cut(mid, pb.basis.width, !finite)); let base = sc.eps_background(*z);
            let ez: Option<Vec<c64>> = if sc.pol == Pol::TM && smooth { let dx: Vec<c64> = a.iter().enumerate().map(|(j, v)| I * pb.basis.alpha(j) * v).collect();
                Some(match (slice, &cut) { (Some((i, k)), Some(cut)) => { if last.as_ref().is_none_or(|l| (l.0, l.1) != (i, k)) { last = Some((i, k, inv(&pb.basis.conv(&cut.x, &|s, _| cut.eps[s], true)))); } mul_vec(&last.as_ref().unwrap().2, &dx) } _ => dx.iter().map(|v| v / base).collect() }) } else { None };
            let b = bg.as_ref().map(|b| b.depth(*z));
            for (x, (r, dr)) in tap.x.iter().zip(&rows) {
                let (mut u, mut ux, mut uz) = (dot(r, &a), dot(dr, &a), dot(r, &d)); if let Some((v, vz)) = b { let e = cis(a0 * x); u += v * e; ux += I * a0 * v * e; uz += vz * e; }
                if sc.pol == Pol::TE { tap.out.push([ZERO, u, ZERO, I * uz, ZERO, -I * ux]); continue; }
                let turned = if finite { *x } else { x - ((x / sc.px) + 0.5).floor() * sc.px }; let e = cut.as_ref().map_or(base, |c| c.at(turned));
                tap.out.push([-I * uz / e, ZERO, ez.as_ref().map_or(I * ux / e, |v| I * dot(r, v)), ZERO, u, ZERO]);
            }
        }
    }
    if sc.layers.iter().any(|l| !l.vertical()) && !matches!(variant, Variant::Differential) { notes.push(format!("Sloped walls are approximated by {} vertical-walled slices per layer.", pb.slices)); }
    out.notes.extend(notes);
    Ok(out)
}

/// Scattering of a stack: outgoing from incoming plane-wave amplitudes of u. `r`, `t` for waves from above, `rb`, `tb` from below.
pub struct Scattering { pub r: CMat, pub t: CMat, pub rb: CMat, pub tb: CMat }
impl Scattering {
    /// This stack with another one directly below it.
    fn above(self, b: &Scattering) -> Scattering {
        let e = eye(self.r.nrows()); let (d, u) = (inv(&(&e - &(&self.rb * &b.r))), inv(&(&e - &(&b.r * &self.rb))));
        let down = &d * &self.t; let up = &u * &b.tb;
        Scattering { r: &self.r + &(&self.tb * &(&b.r * &down)), t: &b.t * &down, rb: &b.rb + &(&b.t * &(&self.rb * &up)), tb: &self.tb * &up }
    }
    fn boundary(a: &Modes, b: &Modes) -> Scattering {
        let (x, y) = (&a.winv * &b.w, &inv(&a.v) * &b.v); let (s, d) = (&x + &y, &x - &y); let i = inv(&s); let r = &d * &i;
        Scattering { t: scale(&i, c(2.0)), tb: scale(&(&s - &(&r * &d)), c(0.5)), rb: scale(&(&i * &d), c(-1.0)), r }
    }
}
/// A run of layers between two uniform media, by Li's rules. Curved and sloped walls become slices.
pub fn scatter_layers(sc: &Scene, set: &Settings, layers: &[Layer], top: c64, bottom: c64) -> Result<Scattering, String> {
    let n = 2 * set.harmonics + 1; let pb = Problem { sc, basis: Basis { n, width: sc.px, q0: sc.alpha(), map: Map::Identity, nodes: false }, variant: Variant::Li, slices: set.slices.max(1) };
    let flat = |e: c64| modes(&pb.op(&Cut { x: vec![-sc.px / 2.0, sc.px / 2.0], eps: vec![e], slope: vec![] }));
    let mut last = flat(top)?; let mut out = Scattering { r: Mat::zeros(n, n), t: eye(n), rb: Mat::zeros(n, n), tb: eye(n) };
    for l in layers {
        let cuts = l.slices(if l.vertical() { 1 } else { pb.slices });
        for w in cuts.windows(2) {
            let next = modes(&pb.op(&l.cut(l.middle(w[0], w[1]), sc.px, true)))?; let h = l.h * (w[1] - w[0]);
            let x: Vec<c64> = next.g.iter().map(|g| (I * g * h).exp()).collect(); let b = Scattering::boundary(&last, &next);
            out = out.above(&Scattering { t: row_scale(&x, &b.t), tb: col_scale(&b.tb, &x), rb: row_scale(&x, &col_scale(&b.rb, &x)), r: b.r }); last = next;
        }
    }
    Ok(out.above(&Scattering::boundary(&last, &flat(bottom)?)))
}

/// Particular solution for the contrast between the layer with shapes and the plain layer.
fn contrast(pb: &Problem, cut: &Cut, eps_bg: c64, op: &Op, (a, b, kappa): (c64, c64, c64), dz: f64, layer_h: f64) -> Source {
    let sc = pb.sc; let bs = &pb.basis; let n = bs.n; let alpha = sc.alpha(); let te = sc.pol == Pol::TE; let pbg = sc.p(eps_bg);
    // The incident wave is not periodic in the padded window: taper it to zero between the shapes and the absorbers.
    let (l, r) = (cut.x[1], cut.x[cut.x.len() - 2]); let half = sc.px / 2.0;
    let taper = |t: f64| if t <= 0.0 { 1.0 } else if t >= 1.0 { 0.0 } else { let (a, b) = ((-1.0 / (1.0 - t)).exp(), (-1.0 / t).exp()); a / (a + b) };
    let w = |x: f64| taper((l - 0.05 - x) / (l - 0.05 + half)) * taper((x - r - 0.05) / (half - r - 0.05));
    let uh = bs.project(&[-bs.width / 2.0, -half, l, r, half, bs.width / 2.0], &|x| cis(alpha * x) * w(x));
    let (br, seg) = pb.breaks(cut); let cv = |f: &dyn Fn(c64, c64) -> c64| bs.conv(&br, &|i, u| f(cut.eps[seg[i]], bs.at(u).1), false);
    let mut g; let mut f = vec![ZERO; n];
    if te { g = mul_vec(&cv(&|e, s| s * (e - eps_bg)), &uh); for v in g.iter_mut() { *v = -*v; } }
    else {
        let binv = inv(&cv(&|e, s| s * e)); let x = mul_vec(&binv, &uh);
        let sinv = inv(&cv(&|_, s| s)); let y = mul_vec(&sinv, &uh);
        g = (0..n).map(|j| -I * bs.alpha(j) * (x[j] - y[j] / eps_bg) * I * alpha).collect();
        let pu = mul_vec(&op.pinv, &uh); for j in 0..n { f[j] = pu[j] - y[j] * eps_bg; }
    }
    [(kappa, a * (I * kappa * dz).exp()), (-kappa, b * (I * kappa * (layer_h - dz)).exp())].into_iter().map(|(k, amp)| {
        let (fk, gk): (Vec<c64>, Vec<c64>) = (f.iter().map(|v| v * pbg * I * k * amp).collect(), g.iter().map(|v| v * amp).collect());
        // (A − k² P) U = g + ik P f,  V = P (ik U − f)
        let pf = mul_vec(&op.p, &fk); let rhs: Vec<c64> = (0..n).map(|j| gk[j] + I * k * pf[j]).collect();
        let u = to_vec(&solve(&(&op.a - &scale(&op.p, k * k)), &col(&rhs)));
        let mut v = mul_vec(&op.p, &u); for j in 0..n { v[j] = I * k * v[j] - pf[j]; }
        (k, u, v)
    }).collect()
}
