//! Coordinate transformation (C) method for one surface z = a(x) between two uniform media.
use crate::{math::*, outcome::*, scene::*};
use std::f64::consts::PI;

/// Surface depth and slope if the scene is a single relief surface.
fn surface(sc: &Scene) -> Option<impl Fn(f64) -> (f64, f64) + '_> {
    let [l] = &sc.layers[..] else { return None }; let [s] = &l.shapes[..] else { return None };
    let same = |a: c64, b: c64| (a - b).norm() < 1e-9;
    if !same(l.eps, sc.sup) || !same(s.eps, sc.sub) || (s.wb - sc.px).abs() > 1e-6 * sc.px || (s.profile == Profile::Trapezoid && s.wt > 1e-9) || s.profile == Profile::Ellipse || (s.profile == Profile::Trapezoid && s.skew.abs() > 0.499 * sc.px) || (s.profile == Profile::Sine && s.skew != 0.0) { return None; }
    let (h, p) = (l.h, sc.px);
    Some(move |x: f64| if s.profile == Profile::Sine { let t = 2.0 * PI * (x - s.x) / p; (h / 2.0 * (1.0 - t.cos()), h * PI / p * t.sin()) }
        else { let c = s.x + s.skew; let (r, q) = (p / 2.0 - s.skew, p / 2.0 + s.skew); let d = (x - c + q).rem_euclid(p) - q; if d >= 0.0 { (h * d / r, h / r) } else { (-h * d / q, -h / q) } })
}

pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    let a = surface(sc).ok_or("The coordinate transformation method needs one surface between two media: a single layer holding one full-period sine or triangle made of the substrate material, with the superstrate around it.")?;
    let n = 2 * set.harmonics + 1; let mid = set.harmonics as i32; let g = 2.0 * PI / sc.px; let a0 = sc.alpha(); let al = |j: usize| a0 + g * (j as i32 - mid) as f64;
    // Fourier integrals over the period, split at the apex so that triangles are piecewise smooth.
    let (s0, ns) = (sc.layers[0].shapes[0].x + sc.layers[0].shapes[0].skew, sc.layers[0].shapes[0].x + sc.px / 2.0); let q = gauss(8); let mut pts = vec![];
    for (u, v) in [(s0, ns), (ns - sc.px, s0)] { let m = 2 * n; let h = (v - u) / m as f64; for i in 0..m { for (t, w) in &q { let x = u + h * (i as f64 + 0.5 + t / 2.0); let (z, d) = a(x); pts.push((x, w * h / 2.0 / sc.px, z, d)); } } }
    let conv = |f: &dyn Fn(f64) -> f64| { let co: Vec<c64> = (-2 * mid..=2 * mid).map(|m| pts.iter().map(|p| cis(-g * m as f64 * p.0) * (f(p.3) * p.1)).sum()).collect(); Mat::from_fn(n, n, |i, j| co[(i as i32 - j as i32 + 2 * mid) as usize]) };
    let d1 = conv(&|d| d);
    // At a crease only the Cartesian field is smooth, so 1 + a'² is the square of the slope matrix, not the matrix of the square.
    let gg = &eye(n) + &(&d1 * &d1); let gi = inv(&gg);
    let ald: Vec<c64> = (0..n).map(|j| c(al(j))).collect(); let cross = &col_scale(&d1, &ald) + &row_scale(&ald, &d1);
    // Outgoing basis on one side: Rayleigh waves for propagating orders, computed modes for the rest.
    let side = |e: c64, dir: f64| -> Result<(CMat, CMat, Vec<c64>, Vec<Option<usize>>), String> {
        let beta: Vec<c64> = (0..n).map(|j| wave_sqrt(e - al(j) * al(j))).collect();
        let (x, y) = (&gi * &diag(&beta.iter().map(|b| b * b).collect::<Vec<_>>()), &gi * &cross);
        let m = Mat::from_fn(2 * n, 2 * n, |i, j| match (i < n, j < n) { (true, true) => ZERO, (true, false) => if i + n == j { ONE } else { ZERO }, (false, true) => x[(i - n, j)], _ => y[(i - n, j - n)] });
        let (l, v) = eig(&m)?;
        let real: Vec<usize> = (0..n).filter(|j| beta[*j].im.abs() < 1e-9 * beta[*j].norm().max(1e-9)).collect();
        // Evanescent (or absorbed) modes that decay away from the surface, slowest first.
        // The computed copies of the plane waves are set aside first.
        let mut free: Vec<usize> = (0..2 * n).collect(); for &j in &real { for s in [1.0, -1.0] { let k = (0..free.len()).min_by(|a, b| (l[free[*a]] - beta[j] * s).norm().total_cmp(&(l[free[*b]] - beta[j] * s).norm())).unwrap(); free.swap_remove(k); } }
        let mut ev: Vec<usize> = free.into_iter().filter(|i| l[*i].im * dir > 1e-7).collect(); ev.sort_by(|a, b| l[*a].im.abs().total_cmp(&l[*b].im.abs()));
        if ev.len() + real.len() < n { return Err("The mode selection is ambiguous here. Change the harmonics or the angle slightly.".into()); }
        ev.truncate(n - real.len());
        let (mut w, mut rho, mut id) = (Mat::zeros(n, n), vec![], vec![]);
        for (k, &m) in real.iter().enumerate() { rho.push(beta[m] * dir); id.push(Some(m)); for i in 0..n { w[(i, k)] = pts.iter().map(|p| cis(g * (m as f64 - i as f64) * p.0) * (I * beta[m] * dir * p.2).exp() * p.1).sum(); } }
        for (k, &m) in ev.iter().enumerate() { rho.push(l[m]); id.push(None); for i in 0..n { w[(i, real.len() + k)] = v[(i, m)]; } }
        // Flux p[(1 + a'²) ∂w − a' ∂x] u
        let f = &(&gg * &col_scale(&w, &rho.iter().map(|r| I * r).collect::<Vec<_>>())) - &(&d1 * &row_scale(&ald.iter().map(|a| I * a).collect::<Vec<_>>(), &w));
        // For Rayleigh waves ∂x at fixed w also acts on exp(iρa), which the product form already contains.
        Ok((w, scale(&f, sc.p(e)), rho, id))
    };
    let (w1, f1, r1, id1) = side(sc.sup, -1.0)?; let (w2, f2, r2, id2) = side(sc.sub, 1.0)?;
    let b0 = wave_sqrt(sc.sup - a0 * a0);
    let ui: Vec<c64> = (0..n).map(|i| pts.iter().map(|p| cis(g * (mid as f64 - i as f64) * p.0) * (I * b0 * p.2).exp() * p.1).sum()).collect();
    let mut fi = mul_vec(&gg, &ui.iter().map(|u| I * b0 * u).collect::<Vec<_>>()); let dx = mul_vec(&d1, &(0..n).map(|j| I * al(j) * ui[j]).collect::<Vec<_>>()); for j in 0..n { fi[j] = (fi[j] - dx[j]) * sc.p(sc.sup); }
    let m = Mat::from_fn(2 * n, 2 * n, |i, j| match (i < n, j < n) { (true, true) => w1[(i, j)], (true, false) => -w2[(i, j - n)], (false, true) => f1[(i - n, j)], _ => -f2[(i - n, j - n)] });
    let x = to_vec(&crate::math::solve(&m, &Mat::from_fn(2 * n, 1, |i, _| if i < n { -ui[i] } else { -fi[i - n] })));
    let (mut r, mut t) = (vec![ZERO; n], vec![ZERO; n]);
    for k in 0..n { if let Some(m) = id1[k] { r[m] = x[k]; } if let Some(m) = id2[k] { t[m] = x[n + k]; } }
    let mut o = grating_orders(sc, &r, &t, -mid);
    if sc.sub.im > 1e-9 {
        // No Rayleigh orders in an absorbing substrate: use the flux through the surface.
        let (us, fs) = (mul_vec(&w2, &x[n..]), mul_vec(&f2, &x[n..]));
        let tr = us.iter().zip(&fs).map(|(u, f)| (u.conj() * f).im).sum::<f64>() / (sc.p(sc.sup) * b0).re;
        o.transmitted = Some(tr); o.balance = Some(1.0 - tr - o.reflected.unwrap());
        o.notes.push("Transmitted power is taken at the surface itself. The other methods take it below the relief, after absorption in the ridges.".into());
    }
    o.unknowns = 2 * n;
    if let Some(rq) = rq { o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| for (b, &px) in buf.iter_mut().zip(xs) {
        let w = z - a(px).0; let up = w < 0.0; let (wm, rho, co) = if up { (&w1, &r1, &x[..n]) } else { (&w2, &r2, &x[n..]) };
        let mut v = if up { cis(a0 * px) * (I * b0 * z).exp() } else { ZERO }; let ph: Vec<c64> = (0..n).map(|i| cis(al(i) * px)).collect();
        for k in 0..n { let e = co[k] * (I * rho[k] * w).exp(); if e.norm() > 1e-14 { v += e * (0..n).map(|i| wm[(i, k)] * ph[i]).sum::<c64>(); } } *b = v; })); }
    Ok(o)
}
