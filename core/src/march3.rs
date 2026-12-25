//! Periodic patterns without eigenvalue problems: the admittance h = Y e is carried from the substrate up through thin steps.
//!
//! The exponential method follows the mode-free formulation: cos and sin of the layer matrix come from Taylor sums and double-angle steps, so
//! degenerate modes cannot occur. The differential method keeps the true slope of the walls: the normal of the surface has a vertical part, all
//! three components of E are coupled, and each step uses a fourth-order Magnus average over depth.
use crate::{crossed::{crossed_orders, incident, laurent, matrices, sampled_many, uniform, Basis, PlanCut, Rule, Slab}, math::*, outcome::*, scene::*, solid::picture};
use faer::prelude::*;
use std::rc::Rc;

/// Growth of the fastest wave over one step: above this, rounding errors would spoil the step.
const REACH: f64 = 4.5;
enum Law { /** e' = iP h, h' = iQ e. */ Split(CMat, CMat), /** All couplings, for sloped walls. */ Full(CMat) }
/// How Ez follows from e and h.
struct Lift { z: CMat, side: Option<(CMat, CMat)> }
/// The fields at the top of a step from those at its bottom.
struct Turn { t: [CMat; 4], law: Law, lift: Lift, h: f64 }
enum Step { Free { slab: Rc<Slab>, h: f64, r: CMat, g: CMat }, Turn { t: Rc<Turn>, /** Field at the bottom from the field at the top. */ d: CMat, y: CMat } }

/// Coefficients of a depth-independent layer over a thickness d, without solving for its modes.
fn split(p: CMat, q: CMat, z: CMat, d: f64) -> Turn {
    let n = p.nrows(); let a = &p * &q; let size = (0..n).map(|j| (0..n).map(|i| a[(i, j)].norm()).sum::<f64>()).fold(0.0, f64::max) * d * d; let s = (size.max(1e-30).log2() / 2.0).ceil().max(0.0) as i32; let x = scale(&a, c(d * d * 0.25f64.powi(s)));
    let (x2, one) = (&x * &x, eye(n)); let x3 = &x2 * &x; let x4 = &x2 * &x2; let fact = |k: usize| (1..=k).map(|v| v as f64).product::<f64>(); let sign = |k: usize| if k % 2 == 0 { 1.0 } else { -1.0 };
    let poly = |f: &dyn Fn(usize) -> f64| -> CMat { let part = |k: usize| Mat::from_fn(n, n, |i, j| one[(i, j)] * f(k) + x[(i, j)] * f(k + 1) + x2[(i, j)] * f(k + 2) + x3[(i, j)] * f(k + 3)); &part(0) + &(&x4 * &part(4)) };
    let g0 = poly(&|k| sign(k + 1) / fact(2 * k + 2)); let mut sin = poly(&|k| sign(k) / fact(2 * k + 1)); let mut cos = &x * &g0; let mut gap = scale(&g0, c(d * d)); // cos holds cos − 1, which keeps small angles exact.
    for k in 0..s { if k + 1 == s { gap = scale(&(&sin * &sin), c(-0.5 * d * d)); } sin = &sin + &(&sin * &cos); cos = scale(&(&cos * &(&cos + &scale(&one, c(2.0)))), c(2.0)); }
    let sin = scale(&sin, -I * d); let t = [&one + &cos, &sin * &p, &q * &sin, &one + &(&(&q * &gap) * &p)]; Turn { t, law: Law::Split(p, q), lift: Lift { z, side: None }, h: d }
}
/// The same for a full matrix, already averaged over the step.
fn full(m: CMat, lift: Lift, d: f64) -> Turn { let n = m.nrows() / 2; let e = expm(&scale(&m, c(-d))); let part = |a: usize, b: usize| Mat::from_fn(n, n, |i, j| e[(i + a * n, j + b * n)]); Turn { t: [part(0, 0), part(0, 1), part(1, 0), part(1, 1)], law: Law::Full(m), lift, h: d } }

/// Permittivity matrices at one depth when the walls may be sloped. N is the unit normal of the surfaces, extended through the cell.
fn sloped(b: &Basis, sc: &Scene, l: &Layer, s: f64) -> Result<(CMat, Lift), String> {
    let cut = PlanCut::new(sc, l, s); cut.check()?; let n = b.n(); let (e, rec) = laurent(b, &cut, sc); let d = &e - &inv(&rec); let step = 1e-4;
    // Vertical part of the normal, from how fast the outline moves with depth.
    let normal = |x: f64, y: f64| -> [f64; 3] { let (nx, ny) = cut.direction(x, y); let mut best = (f64::INFINITY, 0.0); for q in &l.shapes { for i in -1..=1 { for j in -1..=1 { let (dx, dy) = (x - q.x - i as f64 * sc.px, y - q.y - j as f64 * sc.py); let (px, py) = (q.x + dx, q.y + dy); let g = q.gauge(px, py, s); if !g.is_finite() || g < 1e-9 { continue; } let (cx, _, _) = q.plan_at(s); let far = (g - 1.0).abs() * (px - cx).hypot(py - q.y) / g; if far >= best.0 { continue; }
            let (bx, by) = (cx + (px - cx) / g, q.y + (py - q.y) / g); let (lo, hi) = ((s - step).max(0.0), (s + step).min(1.0)); let gz = (q.gauge(bx, by, hi) - q.gauge(bx, by, lo)) / ((hi - lo) * l.h); let h = 1e-5 * sc.px; let along = (q.gauge(bx + nx * h, by + ny * h, s) - q.gauge(bx - nx * h, by - ny * h, s)) / (2.0 * h); best = (far, if gz.is_finite() && along.abs() > 1e-9 { gz / along } else { 0.0 }); } } }
        let f = 1.0 / (1.0 + best.1 * best.1).sqrt(); [nx * f, ny * f, best.1 * f] };
    let list = sampled_many(b, &cut, 5, &|x, y| { let v = normal(x, y); vec![v[0] * v[0], v[1] * v[1], v[0] * v[1], v[0] * v[2], v[1] * v[2]] }); let pr = |a: &CMat| scale(&(&(&d * a) + &(a * &d)), c(0.5)); let one = eye(n);
    let (xx, yy, zz) = (&e - &pr(&list[0]), &e - &pr(&list[1]), &e - &pr(&(&(&one - &list[0]) - &list[1]))); let (xy, xz, yz) = (scale(&pr(&list[2]), -ONE), scale(&pr(&list[3]), -ONE), scale(&pr(&list[4]), -ONE));
    let mut q = [[xx, xy.clone(), xz.clone()], [xy, yy, yz.clone()], [xz, yz, zz]];
    if cut.metal() { // For metals each rule acts between two projections, T [[ε]] T + P [[1/ε]]⁻¹ P. A material that absorbs then stays one after the sums are cut off; products with [[N²]] can create energy.
        let ei = inv(&rec); let zz = &(&one - &list[0]) - &list[1]; let p = [[&list[0], &list[2], &list[3]], [&list[2], &list[1], &list[4]], [&list[3], &list[4], &zz]]; let t: [[CMat; 3]; 3] = std::array::from_fn(|i| std::array::from_fn(|j| if i == j { &one - p[i][j] } else { scale(p[i][j], -ONE) }));
        let (te, pe): (Vec<Vec<CMat>>, Vec<Vec<CMat>>) = (0..3).map(|i| (0..3).map(|k| (&t[i][k] * &e, p[i][k] * &ei)).unzip()).unzip();
        q = std::array::from_fn(|i| std::array::from_fn(|j| (0..3).fold(Mat::zeros(n, n), |s, k| &(&s + &(&te[i][k] * &t[k][j])) + &(&pe[i][k] * p[k][j]))));
    }
    let [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = q; let z = inv(&zz); let (sx, sy) = (&xz * &z, &yz * &z); let (rx, ry) = (&sx * &zx, &sy * &zy); let rxy = &sx * &zy; let ryx = &sy * &zx; let (zx, zy) = (&z * &zx, &z * &zy); let (kx, ky) = (&b.kx, &b.ky);
    // Unknowns: Ex, Ey, Hx, Hy, after Ez has been eliminated.
    let m = Mat::from_fn(4 * n, 4 * n, |i, j| { let (r, s) = (i % n, j % n); let one = if r == s { 1.0 } else { 0.0 }; let (z, zx, zy, sx, sy) = (z[(r, s)], zx[(r, s)], zy[(r, s)], sx[(r, s)], sy[(r, s)]);
        I * match (i / n, j / n) { (0, 0) => -zx * kx[r], (0, 1) => -zy * kx[r], (0, 2) => z * (kx[r] * ky[s]), (0, _) => c(one) - z * (kx[r] * kx[s]), (1, 0) => -zx * ky[r], (1, 1) => -zy * ky[r], (1, 2) => z * (ky[r] * ky[s]) - one, (1, _) => -z * (ky[r] * kx[s]),
            (2, 0) => c(-one * kx[r] * ky[r]) - yx[(r, s)] + ryx[(r, s)], (2, 1) => c(one * kx[r] * kx[r]) - yy[(r, s)] + ry[(r, s)], (2, 2) => -sy * ky[s], (2, _) => sy * kx[s], (_, 0) => c(-one * ky[r] * ky[r]) + xx[(r, s)] - rx[(r, s)], (_, 1) => c(one * kx[r] * ky[r]) + xy[(r, s)] - rxy[(r, s)], (_, 2) => sx * ky[s], _ => -sx * kx[s] } });
    Ok((m, Lift { z, side: Some((zx, zy)) }))
}

#[derive(Clone, Copy, PartialEq)]
pub enum Style { Exponential, Differential }
pub fn solve(sc: &Scene, style: Style, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let m = set.harmonics as i32; let cap = if style == Style::Exponential { 9 } else { 6 }; if m > cap { return Err(format!("Use at most {cap} harmonics per axis: memory grows with the fourth power.")); }
    let (e0, _, _) = incident(sc); let b = Basis::new(sc, m); let n = b.n(); let n2 = 2 * n; let far = (0..n).map(|i| b.kx[i].powi(2) + b.ky[i].powi(2)).fold(0.0, f64::max); let big = sc.layers.iter().flat_map(|l| l.shapes.iter().map(|s| s.eps).chain([l.eps])).map(|e| (c(far) - e).norm().sqrt()).fold(0.0, f64::max);
    let straight = sc.objects.iter().all(|o| o.shape.plan == Plan::Rectangle && (o.shape.turn.0.abs() < 1e-9 || o.shape.turn.1.abs() < 1e-9)) && (sc.lattice - std::f64::consts::FRAC_PI_2).abs() < 1e-9; let rule = if straight { Rule::Zigzag } else { Rule::Normal };
    let (top, bottom) = (uniform(&b, sc.sup), uniform(&b, sc.sub)); let mut y = bottom.v.clone(); let mut steps: Vec<(f64, Step)> = vec![]; let one = eye(n2); let mut count = 0;
    for l in sc.layers.iter().rev() {
        if l.shapes.is_empty() { let p = Rc::new(uniform(&b, l.eps)); let x: Vec<c64> = p.g.iter().map(|g| (I * g * l.h).exp()).collect(); let r = crate::math::solve(&(&p.v + &y), &(&p.v - &y)); let q = row_scale(&x, &col_scale(&r, &x)); let g = inv(&(&one + &q)); y = &(&p.v * &(&one - &q)) * &g; steps.push((l.z0, Step::Free { slab: p, h: l.h, r, g })); continue; }
        if l.shapes.iter().any(|q| q.wb.max(q.wt) > sc.px * (1.0 + 1e-9)) { return Err("A shape is wider than the period.".into()); }
        let cuts = l.slices(if l.vertical() { 1 } else { set.slices.max(2) }); for w in cuts.windows(2).rev() { let h = l.h * (w[1] - w[0]); let ns = (h * big / REACH).ceil().max(1.0) as usize; let d = h / ns as f64;
            let mut shared: Option<Rc<Turn>> = None; for k in (0..ns).rev() { let z = l.z0 + l.h * w[0] + d * k as f64; count += 1;
                let turn = match &shared { Some(t) => t.clone(), None => { let t = Rc::new(if style == Style::Exponential { let (p, q, ez) = matrices(&b, &PlanCut::new(sc, l, l.middle(w[0], w[1])), sc, rule)?; split(p, q, ez, d) } else if l.vertical() { let (m, lift) = sloped(&b, sc, l, 0.5)?; full(m, lift, d) }
                    else { let g = 3f64.sqrt() / 6.0; let at = |t: f64| (z + d * t - l.z0) / l.h; let ((m1, a), (m2, _)) = (sloped(&b, sc, l, at(0.5 - g))?, sloped(&b, sc, l, at(0.5 + g))?); let k = &(&m2 * &m1) - &(&m1 * &m2); let s = 3f64.sqrt() / 12.0 * d; full(Mat::from_fn(2 * n2, 2 * n2, |i, j| (m1[(i, j)] + m2[(i, j)]) * 0.5 + k[(i, j)] * s), a, d) }); if style == Style::Exponential || l.vertical() { shared = Some(t.clone()); } t } };
                let [a, b, c0, e] = &turn.t; let down = inv(&(a + &(b * &y))); let up = &(c0 + &(e * &y)) * &down; steps.push((z, Step::Turn { t: turn, d: down, y })); y = up; } }
    }
    if !all_finite(&y) { return Err("The calculation became numerically unstable.".into()); } steps.reverse();
    let i0 = (n - 1) / 2; let mut inc = vec![ZERO; n2]; inc[i0] = e0[0]; inc[i0 + n] = e0[1]; let r = to_vec(&(&top.v + &y).partial_piv_lu().solve(&col(&mul_vec(&(&top.v - &y), &inc)))); let mut e: Vec<c64> = inc.iter().zip(&r).map(|(a, b)| a + b).collect(); let mut waves = vec![];
    for (_, s) in &steps { match s { Step::Free { slab, h, r, g } => { let a = mul_vec(g, &e); let xa: Vec<c64> = a.iter().zip(&slab.g).map(|(a, g)| a * (I * g * *h).exp()).collect(); let bb = mul_vec(r, &xa); e = xa.iter().zip(&bb).map(|(a, b)| a + b).collect(); waves.push((a, bb)); } Step::Turn { d, y, .. } => { e = mul_vec(d, &e); waves.push((e.clone(), mul_vec(y, &e))); } } }
    let amps: Vec<_> = (0..n).map(|i| { let (a, d) = b.index(i); (a, d, [r[i], r[i + n]], [e[i], e[i + n]]) }).collect(); let mut o = crossed_orders(sc, &amps); o.unknowns = n2; if o.balance.unwrap() < -0.02 { o.notes.push("R + T exceeds 1: the harmonics are not converged.".into()); } o.notes.push(format!("{count} steps in depth, no modes."));
    let mix = |a: &[c64], b: &[c64], s: f64| -> Vec<c64> { a.iter().zip(b).map(|(a, b)| a + b * s).collect() }; let run = |a: &[c64], g: &[c64], t: f64| -> Vec<c64> { a.iter().zip(g).map(|(a, g)| a * (I * g * t).exp()).collect() };
    let at = |z: f64| -> (Vec<c64>, Vec<c64>, Vec<c64>) {
        let slab = |s: &Slab, u: Vec<c64>, d: Vec<c64>| { let (e, h) = (mix(&u, &d, 1.0), mul_vec(&s.v, &mix(&u, &d, -1.0))); let ez = (0..n).map(|i| (h[i] * b.ky[i] - h[i + n] * b.kx[i]) * s.ez[(i, i)]).collect(); (e, h, ez) };
        if z < 0.0 { return slab(&top, run(&inc, &top.g, z), run(&r, &top.g, -z)); } if z >= sc.height || steps.is_empty() { return slab(&bottom, run(&e, &bottom.g, z - sc.height), vec![ZERO; n2]); }
        let k = steps.partition_point(|s| s.0 <= z).max(1) - 1; let (z0, s) = &steps[k]; let (a, bb) = &waves[k];
        match s { Step::Free { slab: p, h, .. } => slab(p, run(a, &p.g, z - z0), run(bb, &p.g, z0 + h - z)),
            Step::Turn { t, .. } => { let d = -(z0 + t.h - z); let (mut e, mut h, mut de, mut dh) = (a.clone(), bb.clone(), a.clone(), bb.clone()); let grow = |v: &[c64]| v.iter().map(|v| v.norm()).fold(0.0, f64::max); let (se, sh) = (grow(a), grow(bb)); // Taylor sum acting on the vectors only.
                for k in 1..90 { let f = d / k as f64; let (x, y) = match &t.law { Law::Split(p, q) => (mul_vec(p, &dh).iter().map(|v| I * v * f).collect::<Vec<_>>(), mul_vec(q, &de).iter().map(|v| I * v * f).collect::<Vec<_>>()), Law::Full(m) => { let v = mul_vec(m, &[&de[..], &dh[..]].concat()); let v: Vec<c64> = v.iter().map(|v| v * f).collect(); (v[..n2].to_vec(), v[n2..].to_vec()) } }; de = x; dh = y; e = mix(&e, &de, 1.0); h = mix(&h, &dh, 1.0); if grow(&de) < 1e-12 * se && grow(&dh) < 1e-12 * sh { break; } }
                let mut w: Vec<c64> = mul_vec(&t.lift.z, &(0..n).map(|i| h[i] * b.ky[i] - h[i + n] * b.kx[i]).collect::<Vec<_>>()); if let Some((zx, zy)) = &t.lift.side { w = mix(&mix(&w, &mul_vec(zx, &e[..n]), -1.0), &mul_vec(zy, &e[n..]), -1.0); } (e, h, w) } } };
    let fill = |t: &mut Tap| { let ph = |k: &[f64], v: &[f64]| -> Vec<Vec<c64>> { v.iter().map(|v| k.iter().map(|k| cis(k * v)).collect()).collect() }; let (px, py) = (ph(&b.kx, &t.x), ph(&b.ky, &t.y));
        for z in &t.z { let (e, h, ez) = at(*z); let co: Vec<[c64; 6]> = (0..n).map(|i| [e[i], e[i + n], ez[i], h[i], h[i + n], e[i + n] * b.kx[i] - e[i] * b.ky[i]]).collect(); for y in &py { let row: Vec<[c64; 6]> = co.iter().zip(y).map(|(v, p)| v.map(|v| v * p)).collect(); for x in &px { let mut s = [ZERO; 6]; for (v, p) in row.iter().zip(x) { for k in 0..6 { s[k] += v[k] * p; } } t.out.push(s); } } } };
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py * sc.lattice.sin(), fill)); } if let Some(t) = tap { fill(t); } Ok(o)
}
