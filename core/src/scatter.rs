//! Finite objects in a uniform medium: multipole series, boundary elements and volume integral equation.
use crate::{math::*, outcome::*, planar::Planar, scene::*};
use faer::prelude::*;
use std::f64::consts::PI;

fn prepare(sc: &Scene) -> Result<(Planar, f64), String> {
    if sc.kind != Kind::Finite { return Err("This method needs a finite structure.".into()); }
    if !sc.homogeneous() { return Err("This method assumes the same medium on every side of the objects. Set the superstrate, substrate and layer background to one material.".into()); }
    if sc.bounds().is_none() { return Err("Add at least one shape: a uniform medium does not scatter.".into()); }
    Ok((Planar::new(sc, sc.alpha(), true), sc.sup.sqrt().re))
}
fn finish(sc: &Scene, bg: &Planar, unknowns: usize, rq: Option<&FieldRequest>, notes: Vec<String>, scat: &dyn Fn(f64, f64) -> c64, inside: &dyn Fn(f64, f64) -> Option<c64>) -> Result<Outcome, String> {
    let d = 1e-3;
    let sample = |x: f64, z: f64| {
        let g = |f: &dyn Fn(f64) -> c64| (f(d) - f(-d)) / (2.0 * d);
        (scat(x, z), g(&|t| scat(x + t, z)), g(&|t| scat(x, z + t)))
    };
    let mut o = Outcome { scattering: Some(scattering(sc, bg, 0.5, &sample)?), unknowns, notes, ..Default::default() };
    if let Some(rq) = rq { o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| for (b, x) in buf.iter_mut().zip(xs) { *b = inside(*x, z).unwrap_or_else(|| scat(*x, z) + bg.sample(*x, z).0); })); }
    Ok(o)
}

/// Exact multipole expansion for circular cylinders, coupled by the addition theorem (T-matrix method).
pub fn multipole(sc: &Scene, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    let (bg, n0) = prepare(sc)?;
    struct Cyl { x: f64, z: f64, r: f64, m: c64, t: Vec<c64>, inn: Vec<c64> }
    let mut cy: Vec<Cyl> = vec![];
    for (l, s) in sc.objects.iter().map(|o| (o, &o.shape)) { {
        if s.profile != Profile::Ellipse || (s.wb - l.h).abs() > 1e-6 * l.h { return Err("The multipole series needs circles: an ellipse whose width equals the layer thickness.".into()); }
        cy.push(Cyl { x: s.x, z: l.z0 + l.h / 2.0, r: l.h / 2.0, m: s.eps.sqrt(), t: vec![], inn: vec![] });
    } }
    for i in 0..cy.len() { for j in 0..i { if (cy[i].x - cy[j].x).hypot(cy[i].z - cy[j].z) < cy[i].r + cy[j].r - 1e-9 { return Err("Circles overlap. The multipole series needs separate cylinders.".into()); } } }
    let rm = cy.iter().map(|c| c.r).fold(0.0, f64::max) * n0; let mut nm = (rm + 4.0 * rm.cbrt() + 8.0).ceil() as usize; let mut notes = vec![];
    // Cylinders that nearly touch see image charges close to their surfaces. The orders then fall off only as exp(−nμ), where sinh μ = f / r and f is the distance of the image charges from the middle plane. The larger cylinder has the smaller μ.
    let mut need = nm; let mut near = f64::MAX; for i in 0..cy.len() { for j in 0..i { let d = (cy[i].x - cy[j].x).hypot(cy[i].z - cy[j].z); near = near.min(d); let (a, b) = (cy[i].r, cy[j].r); let sum = ((d * d - a * a - b * b) / (2.0 * a * b)).max(1.0).acosh(); let mu = (a * b * sum.sinh() / (d * a.max(b))).asinh(); need = need.max((7.0 / mu.max(0.01)).ceil() as usize); } }
    if need > nm { // Hankel functions of high order overflow, first at the smallest wire, and the matrix is dense.
        let least = cy.iter().map(|c| c.r).fold(f64::MAX, f64::min); let fits = |n: usize| cy.len() * (2 * n + 1) <= 3000 && hankel(2 * n, c(n0 * near))[2 * n].norm() < 1e290 && hankel(n + 1, c(n0 * least))[n + 1].norm() < 1e270; let from = nm; nm = need; while nm > from && !fits(nm) { nm -= 1; }
        // For glass and alike, half the length leaves only about a thousandth. In a metal the gap can resonate, and then every missing order may count.
        if 2 * nm < need || nm < need && cy.iter().any(|q| (q.m * q.m).re < 0.0) { notes.push(format!("The cylinders almost touch. The series stops at order {nm}, and about {need} would be needed. The result may not have settled, above all for metals. Compare it with boundary elements.")); } }
    let w = 2 * nm + 1;
    let sgn = |v: &[c64], n: i64| if n >= 0 { v[n as usize] } else { v[-n as usize] * if n % 2 == 0 { 1.0 } else { -1.0 } };
    for cyl in cy.iter_mut() {
        let (a, b) = (c(n0 * cyl.r), cyl.m * cyl.r); let (ja, ha, jb) = (bessel_j(nm + 1, a), hankel(nm + 1, a), bessel_j(nm + 1, b));
        let d = |f: &[c64], n: usize, x: c64| if n == 0 { -f[1] } else { f[n - 1] - f[n] * (n as f64) / x };
        // u and p ∂r u are continuous.
        let (po, pi) = (sc.p(sc.sup) * n0, sc.p(cyl.m * cyl.m) * cyl.m);
        for n in 0..=nm {
            let (dj, dh, db) = (d(&ja, n, a) * po, d(&ha, n, a) * po, d(&jb, n, b) * pi);
            let t = (ja[n] * db - dj * jb[n]) / (dh * jb[n] - ha[n] * db); cyl.t.push(t); cyl.inn.push((ja[n] + t * ha[n]) / jb[n]);
        }
    }
    let nc = cy.len(); let th = sc.theta; let idx = |i: usize, n: i64| i * w + (n + nm as i64) as usize;
    // Angles are measured from +x towards +z; the incident direction is (sinθ, cosθ).
    let pi0 = PI / 2.0 - th;
    let (mut a, mut b) = (eye(nc * w), vec![ZERO; nc * w]);
    // The unknowns are the waves at the surface of each cylinder, so that all entries stay of similar size.
    let edge: Vec<Vec<c64>> = cy.iter().map(|q| hankel(nm, c(n0 * q.r))).collect(); // Inverse without the square of the length, which overflows.
    let shrink: Vec<Vec<c64>> = edge.iter().map(|v| v.iter().map(|h| { let l = h.norm(); (h / l).conj() / l }).collect()).collect();
    for i in 0..nc {
        let ph = cis(n0 * (cy[i].x * th.sin() + cy[i].z * th.cos()));
        for n in -(nm as i64)..=nm as i64 {
            let tn = cy[i].t[n.unsigned_abs() as usize]; b[idx(i, n)] = tn * edge[i][n.unsigned_abs() as usize] * ph * cis(n as f64 * (PI / 2.0 - pi0));
        }
        for j in 0..nc { if i != j {
            let (dx, dz) = (cy[i].x - cy[j].x, cy[i].z - cy[j].z); let h = hankel(2 * nm, c(n0 * dx.hypot(dz))); let f = dz.atan2(dx);
            for n in -(nm as i64)..=nm as i64 { for m in -(nm as i64)..=nm as i64 { a[(idx(i, n), idx(j, m))] = -(cy[i].t[n.unsigned_abs() as usize] * edge[i][n.unsigned_abs() as usize]) * (sgn(&h, m - n) * shrink[j][m.unsigned_abs() as usize]) * cis((m - n) as f64 * f); } }
        } }
    }
    let mut co = to_vec(&a.partial_piv_lu().solve(&col(&b))); for i in 0..nc { for n in -(nm as i64)..=nm as i64 { co[idx(i, n)] *= shrink[i][n.unsigned_abs() as usize]; } }
    let scat = |x: f64, z: f64| { let mut s = ZERO; for i in 0..nc { let (dx, dz) = (x - cy[i].x, z - cy[i].z); let r = dx.hypot(dz).max(cy[i].r * 0.999); let h = hankel(nm, c(n0 * r)); let f = dz.atan2(dx);
        for n in -(nm as i64)..=nm as i64 { s += co[idx(i, n)] * sgn(&h, n) * cis(n as f64 * f); } } s };
    let inside = |x: f64, z: f64| cy.iter().enumerate().find(|(_, q)| (x - q.x).hypot(z - q.z) < q.r).map(|(i, q)| {
        let (dx, dz) = (x - q.x, z - q.z); let j = bessel_j(nm, q.m * dx.hypot(dz)); let f = dz.atan2(dx);
        (-(nm as i64)..=nm as i64).map(|n| { let k = n.unsigned_abs() as usize; let t = q.t[k]; if t.norm() < 1e-290 { ZERO } else { co[idx(i, n)] / t * q.inn[k] * sgn(&j, n) * cis(n as f64 * f) } }).sum::<c64>() });
    finish(sc, &bg, nc * w, rq, notes, &scat, &inside)
}

struct Elem { x: f64, z: f64, tx: f64, tz: f64, len: f64 }
/// Boundary elements: constant u and flux on each straight element, matched at the midpoints.
pub fn boundary(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    let (bg, n0) = prepare(sc)?;
    let mut objs: Vec<(std::ops::Range<usize>, c64)> = vec![]; let mut el: Vec<Elem> = vec![];
    let count = sc.objects.len();
    for (l, s) in sc.objects.iter().map(|o| (Layer { z0: o.z0, h: o.h, eps: sc.sup, shapes: vec![] }, &o.shape)) { let l = &l; {
        let m = s.eps.norm().sqrt().max(n0); let size = 2.0 * PI / (m * set.resolution); let outline = outline(s, l, size); let from = el.len();
        for i in 0..outline.len() { let (a, b) = (outline[i], outline[(i + 1) % outline.len()]); let (dx, dz) = (b.0 - a.0, b.1 - a.1); let len = dx.hypot(dz); if len < 1e-9 { continue; }
            let k = (len / size).ceil().max(if s.profile == Profile::Trapezoid { 6.0 } else { 1.0 }) as usize;
            // Elements shrink towards sharp corners, where the flux is singular.
            let g = |t: f64| if s.profile == Profile::Trapezoid { t * t * (3.0 - 2.0 * t) } else { t };
            for j in 0..k { let (p, q) = (g(j as f64 / k as f64), g((j + 1) as f64 / k as f64)); let m = (p + q) / 2.0; el.push(Elem { x: a.0 + dx * m, z: a.1 + dz * m, tx: dx / len, tz: dz / len, len: len * (q - p) }); } }
        objs.push((from..el.len(), s.eps));
    } }
    if count > 1 { let b = |r: &std::ops::Range<usize>| r.clone().map(|i| (el[i].x, el[i].z)).collect::<Vec<_>>();
        for i in 0..objs.len() { for j in 0..i { let d = b(&objs[i].0).iter().flat_map(|p| b(&objs[j].0).into_iter().map(move |q| (p.0 - q.0).hypot(p.1 - q.1))).fold(f64::MAX, f64::min);
            if d < 0.5 * el[objs[i].0.start].len { return Err("The objects touch or overlap. Boundary elements need separate outlines.".into()); } } } }
    let n = el.len(); if n > 1500 { return Err(format!("This needs {n} boundary elements (limit 1500). Lower the resolution.")); }
    let q4 = gauss(4); let q12 = gauss(12);
    // Single- and double-layer integrals of (i/4) H0 over element e seen from (x, z). The outward normal is (tz, −tx).
    let layer = |k: c64, e: &Elem, x: f64, z: f64, own: bool| -> (c64, c64) {
        if own { let h = e.len / 2.0; // log part analytically, remainder by quadrature
            let mut s = c(-(h.ln() - 1.0) * e.len / (2.0 * PI));
            for (t, w) in &q12 { let r = h * t.abs().max(1e-12); s += (I * 0.25 * hankel(0, k * r)[0] + r.ln() / (2.0 * PI)) * (w * h); } return (s, ZERO); }
        let near = (x - e.x).hypot(z - e.z) < 3.0 * e.len; let parts = if near { 4 } else { 1 }; let q = if near { &q12 } else { &q4 }; let (mut s, mut d) = (ZERO, ZERO);
        for p in 0..parts { for (t, w) in q { let v = e.len * ((p as f64 + 0.5 + t / 2.0) / parts as f64 - 0.5); let (dx, dz) = (e.x + e.tx * v - x, e.z + e.tz * v - z); let r = dx.hypot(dz).max(1e-12); let h = hankel(1, k * r); let wt = w * e.len / (2 * parts) as f64;
            s += I * 0.25 * h[0] * wt; d += -I * 0.25 * k * h[1] * ((dx * e.tz - dz * e.tx) / r * wt); } }
        (s, d) };
    let mut a = Mat::<c64>::zeros(2 * n, 2 * n); let mut b = vec![ZERO; 2 * n]; let po = sc.p(sc.sup);
    for i in 0..n { let (x, z) = (el[i].x, el[i].z); b[i] = bg.sample(x, z).0; a[(i, i)] += c(0.5);
        for (j, e) in el.iter().enumerate() { let (s, d) = layer(c(n0), e, x, z, i == j); a[(i, j)] -= d; a[(i, n + j)] += s / po; } }
    for (r, eps) in &objs { let (k, p) = (eps.sqrt(), sc.p(*eps)); for i in r.clone() { a[(n + i, i)] += c(0.5); for j in r.clone() { let (s, d) = layer(k, &el[j], el[i].x, el[i].z, i == j); a[(n + i, j)] += d; a[(n + i, n + j)] -= s / p; } } }
    let v = to_vec(&a.partial_piv_lu().solve(&col(&b)));
    let scat = |x: f64, z: f64| el.iter().enumerate().map(|(j, e)| { let (s, d) = layer(c(n0), e, x, z, false); d * v[j] - s * v[n + j] / po }).sum::<c64>();
    let inside = |x: f64, z: f64| { let e = sc.eps_at(x, z); if (e - sc.sup).norm() < 1e-12 { return None; }
        let (r, eps) = objs.iter().filter(|o| (o.1 - e).norm() < 1e-12).min_by(|a, b| { let d = |o: &(std::ops::Range<usize>, c64)| o.0.clone().map(|i| (el[i].x - x).hypot(el[i].z - z)).fold(f64::MAX, f64::min); d(a).total_cmp(&d(b)) })?;
        Some(-r.clone().map(|j| { let (s, d) = layer(eps.sqrt(), &el[j], x, z, false); d * v[j] - s * v[n + j] / sc.p(*eps) }).sum::<c64>()) };
    finish(sc, &bg, 2 * n, rq, vec!["Only the surfaces are meshed; the field elsewhere follows from the surface values.".into()], &scat, &inside)
}
/// Counter-clockwise outline in (x, z) such that (tz, −tx) points outward.
/// Curved walls get enough points for segments no longer than `size`.
pub fn outline(s: &Shape, l: &Layer, size: f64) -> Vec<(f64, f64)> {
    let n = if s.profile == Profile::Trapezoid { 1 } else { (((l.h / 2.0).hypot(s.wb / 2.0 + s.skew.abs()) * PI / size * 1.05).ceil() as usize).max(12) };
    let at = |i: usize| match s.profile { Profile::Trapezoid => i as f64 / n as f64, _ => (1.0 - (PI * i as f64 / n as f64).cos()) / 2.0 };
    let sp = |i: usize| { let t = at(i).clamp(0.0, 1.0); s.span(t, l.h).unwrap_or_else(|| { let x = s.x + s.skew * (1.0 - t); Span { l: x, r: x, dl: 0.0, dr: 0.0 } }) };
    let mut v: Vec<(f64, f64)> = (0..=n).map(|i| (sp(i).l, l.z0 + at(i) * l.h)).rev().collect(); // up the left wall
    v.extend((0..=n).map(|i| (sp(i).r, l.z0 + at(i) * l.h)));
    v.dedup_by(|a, b| (a.0 - b.0).hypot(a.1 - b.1) < 1e-9); if v.len() > 1 && (v[0].0 - v[v.len() - 1].0).hypot(v[0].1 - v[v.len() - 1].1) < 1e-9 { v.pop(); }
    v
}

/// Volume integral equation on square cells (coupled dipoles with the free-space Green function).
pub fn volume(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    let (bg, n0) = prepare(sc)?; let k = n0; let te = sc.pol == Pol::TE; let e0 = sc.sup;
    let (x0, x1, z0, z1) = sc.bounds().unwrap(); let mx = sc.max_index(); let mut d = 2.0 * PI / (set.resolution * mx);
    let limit = if te { 2200.0 } else { 1100.0 }; let mut notes = vec![];
    if (x1 - x0) * (z1 - z0) / (d * d) > limit { d = ((x1 - x0) * (z1 - z0) / limit).sqrt(); notes.push(format!("The cell size was raised to {:.1} nm to keep the dense system solvable.", d / sc.k0)); }
    let (nx, nz) = (((x1 - x0) / d).ceil() as usize, ((z1 - z0) / d).ceil() as usize); let mut cells = vec![];
    for j in 0..nz { for i in 0..nx { let (x, z) = ((x0 + x1) / 2.0 + (i as f64 + 0.5 - nx as f64 / 2.0) * d, (z0 + z1) / 2.0 + (j as f64 + 0.5 - nz as f64 / 2.0) * d);
        let mut s = ZERO; for a in 0..4 { for b in 0..4 { s += sc.eps_at(x + d * (a as f64 / 4.0 - 0.375), z + d * (b as f64 / 4.0 - 0.375)) / 16.0; } }
        if (s - e0).norm() > 1e-9 { cells.push((x, z, s - e0)); } } }
    let n = cells.len(); let a = d / PI.sqrt(); let ja = 2.0 * bessel_j(1, c(k * a))[1].re / (k * a); let area = d * d * ja;
    let self_term = (hankel(1, c(k * a))[1] * k * a + 2.0 * I / PI) * I * PI / (2.0 * k * k); // ∫ (i/4) H0 over the equivalent disc
    // k0² G Δε, with G = g for TE and (I + ∇∇/k²) g for TM.
    let dyad = |dx: f64, dz: f64| -> [c64; 3] { let r = dx.hypot(dz); let h = hankel(1, c(k * r)); let (g, g1) = (I * 0.25 * h[0], -I * 0.25 * h[1] * k); let (cx, cz) = (dx / r, dz / r);
        let g2 = -g * k * k - g1 / r; let f = |a: f64, b: f64, id: f64| g * id + (g2 * a * b + g1 / r * (id - a * b)) / (k * k); [f(cx, cx, 1.0), f(cx, cz, 0.0), f(cz, cz, 1.0)] };
    let v: Vec<c64> = if te {
        let m = Mat::from_fn(n, n, |i, j| if i == j { ONE - self_term * cells[i].2 } else { -I * 0.25 * hankel(0, c(k * (cells[i].0 - cells[j].0).hypot(cells[i].1 - cells[j].1)))[0] * area * cells[j].2 });
        to_vec(&m.partial_piv_lu().solve(&Mat::from_fn(n, 1, |i, _| bg.sample(cells[i].0, cells[i].1).0)))
    } else {
        let mut m = eye(2 * n);
        // Disc of uniform polarization: depolarization −1/(2ε) plus the radiative part.
        let st = self_term * 0.5 - 1.0 / (2.0 * k * k);
        for j in 0..n { for i in 0..n { let q = cells[j].2; if i == j { m[(i, i)] -= st * q; m[(n + i, n + i)] -= st * q; } else { let g = dyad(cells[i].0 - cells[j].0, cells[i].1 - cells[j].1); let w = q * area; m[(i, j)] -= g[0] * w; m[(i, n + j)] -= g[1] * w; m[(n + i, j)] -= g[1] * w; m[(n + i, n + j)] -= g[2] * w; } } }
        to_vec(&m.partial_piv_lu().solve(&Mat::from_fn(2 * n, 1, |i, _| { let (x, z, _) = cells[i % n]; let (_, ux, uz) = bg.sample(x, z); if i < n { uz / e0 } else { -ux / e0 } })))
    };
    let scat = |x: f64, z: f64| -> c64 { cells.iter().enumerate().map(|(i, q)| { let (dx, dz) = (x - q.0, z - q.1); let r = dx.hypot(dz).max(d * 0.4); let h = hankel(1, c(k * r));
        if te { I * 0.25 * h[0] * q.2 * v[i] * area } else { let g1 = -I * 0.25 * k * h[1] / r; -g1 * (dz * v[i] - dx * v[n + i]) * q.2 * area } }).sum() };
    let inside = |x: f64, z: f64| if te { cells.iter().position(|q| (x - q.0).abs() <= d / 2.0 && (z - q.1).abs() <= d / 2.0).map(|i| v[i]) } else { None };
    finish(sc, &bg, v.len(), rq, notes, &scat, &inside)
}
