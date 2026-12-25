//! Finite differences on a staggered grid (frequency and time domain) and Fourier beam propagation.
use crate::{math::*, outcome::*, scene::*};
use faer::{prelude::*, sparse::{SparseColMat, Triplet}};
use std::f64::consts::PI;

struct Grid { nx: usize, nz: usize, h: f64, hz: f64, x0: f64, z0: f64, npml: usize, side: usize, notes: Vec<String>, /** Positions of the vertical lines when they are not evenly spaced; `h` is then their mean distance. */ lines: Option<Vec<f64>> }
fn grid(sc: &Scene, set: &Settings, limit: f64, least: usize) -> Grid {
    // Metals only need the skin depth resolved, which the averaged cells handle to second order.
    let n = sc.max_index().min(4.0); let mut h = 2.0 * PI / (n * set.resolution.max(6.0)); let pad = set.padding.max(0.15) * 2.0 * PI; let finite = sc.kind == Kind::Finite; let mut notes = vec![];
    let size = |h: f64| { let np = ((set.pml * PI / h) as usize).clamp(least, 60.max(least)); let nz = (sc.height + 2.0 * pad) / h + 2.0 * np as f64; let nx = sc.px / h + if finite { 2.0 * np as f64 } else { 0.0 }; (nx * nz, np) };
    let h0 = h; while size(h).0 > limit { h *= 1.05; }
    if h > h0 { notes.push(format!("The grid was coarsened to {:.1} nm per cell to stay within memory limits.", h / sc.k0)); }
    let np = size(h).1; let nx = (sc.px / h).round().max(4.0) as usize; let hx = sc.px / nx as f64; let side = if finite { np } else { 0 };
    // Whole cells across the structure when it is thick enough.
    let k = (sc.height / hx).round().max(1.0); let hz = if sc.height > 0.0 { let v = sc.height / k; if (v / hx - 1.0).abs() < 0.3 { v } else { hx } } else { hx };
    let pads = (pad / hz).ceil() as usize; let nz = (sc.height / hz).round() as usize + 2 * (pads + np);
    Grid { nx: nx + 2 * side, nz, h: hx, hz, x0: -sc.px / 2.0 - side as f64 * hx, z0: -((pads + np) as f64) * hz, npml: np, side, notes, lines: None }
}
impl Grid {
    fn x(&self, i: f64) -> f64 { match &self.lines { None => self.x0 + i * self.h, Some(l) => { let k = (i.max(0.0) as usize).min(self.nx - 1); l[k] + (i - k as f64) * (l[k + 1] - l[k]) } } }
    /// Width of cell i, which repeats with the period.
    fn w(&self, i: usize) -> f64 { self.lines.as_ref().map_or(self.h, |l| { let i = i % self.nx; l[i + 1] - l[i] }) }
    /// Distance between the centres of the cells on both sides of line i.
    fn e(&self, i: usize) -> f64 { (self.w(i + self.nx - 1) + self.w(i)) / 2.0 }
    /// Lets lines pass through every wall of a metal that is upright from top to bottom. The mean over a cell that a metal shares with a dielectric can come close to zero,
    /// and such a cell resonates although nothing in the structure does.
    fn follow_metal(mut self, sc: &Scene) -> Grid {
        let finite = sc.kind == Kind::Finite; let mut fixed = vec![]; for l in sc.layers.iter().filter(|l| !l.shapes.is_empty() && l.shapes.iter().map(|q| q.eps).chain([l.eps]).any(|e| e.re < 0.0)) { let upright = Layer { shapes: l.shapes.iter().filter(|q| q.vertical()).cloned().collect(), ..l.clone() }; let c = upright.cut(0.5, sc.px, !finite); fixed.extend(&c.x[1..c.x.len() - 1]); }
        if fixed.is_empty() { return self; } fixed.extend([-sc.px / 2.0, sc.px / 2.0]); let mid = crate::tensor::ruler(fixed, &|_| self.h * (1.0 + 1e-9)); let n = mid.len() - 1; self.h = sc.px / n as f64; let (s, h) = (self.side, self.h); self.nx = n + 2 * s; self.x0 = -sc.px / 2.0 - s as f64 * h;
        self.lines = Some((0..s).map(|i| self.x0 + i as f64 * h).chain(mid).chain((1..=s).map(|i| sc.px / 2.0 + i as f64 * h)).collect()); self
    }
    fn z(&self, j: f64) -> f64 { self.z0 + j * self.hz }
    /// Mean ε, mean 1/ε and the direction of the interface normal in a cell centred on (x, z).
    fn average(&self, x: f64, z: f64, f: &dyn Fn(f64, f64) -> c64) -> (c64, c64, f64) { self.average_in(x, [self.h / 2.0; 2], z, f) }
    /// The same for a cell that reaches `w` to the left and right of x.
    fn average_in(&self, x: f64, w: [f64; 2], z: f64, f: &dyn Fn(f64, f64) -> c64) -> (c64, c64, f64) {
        let probe = |a: f64, b: f64| f(x + 2.0 * a * w[(a > 0.0) as usize], z + b * self.hz); let share = |a: f64| 2.0 * w[(a > 0.0) as usize] / (w[0] + w[1]); let e0 = probe(0.0, 0.0);
        if [(-0.49, -0.49), (0.0, -0.49), (0.49, -0.49), (-0.49, 0.0), (0.49, 0.0), (-0.49, 0.49), (0.0, 0.49), (0.49, 0.49)].iter().all(|p| probe(p.0, p.1) == e0) { return (e0, e0.inv(), 1.0); }
        let n = 8; let (mut e, mut p, mut gx, mut gz) = (ZERO, ZERO, ZERO, ZERO);
        for a in 0..n { for b in 0..n { let (u, v) = ((a as f64 + 0.5) / n as f64 - 0.5, (b as f64 + 0.5) / n as f64 - 0.5); let q = probe(u, v); let s = share(u); e += q * s; p += q.inv() * s; /* Each half counts the same here, so a flat interface has no slope sideways even when the halves differ in width. */ gx += q * u; gz += q * s * v; } }
        let m = 1.0 / (n * n) as f64; let (gx, gz) = (gx.norm_sqr() / (w[0] + w[1]).powi(2), gz.norm_sqr() / (self.hz * self.hz)); (e * m, p * m, if gx + gz > 0.0 { gx / (gx + gz) } else { 1.0 })
    }
    /// Stretch factors at cell centres and edges of an absorbing layer.
    fn stretch(&self, n: usize, np: usize, h: f64) -> (Vec<c64>, Vec<c64>) {
        let d = np as f64 * h; let s = |t: f64| ONE + c64::new(1.0, 2.0) * ((14.0 / d) * (t / d).max(0.0).powi(3) * if np > 0 { 1.0 } else { 0.0 });
        let at = |k: f64| if np == 0 { ONE } else { s(((np as f64 - k).max(k - (n - np) as f64)) * h) }; ((0..n).map(|i| at(i as f64 + 0.5)).collect(), (0..=n).map(|i| at(i as f64)).collect())
    }
}
/// Coefficients of the discrete operator: u at centres, pₓ on vertical edges, p_z on horizontal edges.
struct Coef { px: Vec<c64>, pz: Vec<c64>, q: Vec<c64> }
fn coefficients(sc: &Scene, g: &Grid, f: &dyn Fn(f64, f64) -> c64) -> Coef {
    let (nx, nz) = (g.nx, g.nz); let te = sc.pol == Pol::TE; let mut k = Coef { px: vec![ONE; nx * nz], pz: vec![ONE; nx * (nz + 1)], q: vec![ONE; nx * nz] };
    for j in 0..nz { for i in 0..nx {
        let own = [g.w(i) / 2.0; 2]; if te { k.q[j * nx + i] = g.average_in(g.x(i as f64 + 0.5), own, g.z(j as f64 + 0.5), f).0; continue; }
        let (e, p, n2) = g.average_in(g.x(i as f64), [g.w(i + nx - 1) / 2.0, own[0]], g.z(j as f64 + 0.5), f); k.px[j * nx + i] = p * (1.0 - n2) + n2 / e;
        let (e, p, n2) = g.average_in(g.x(i as f64 + 0.5), own, g.z(j as f64), f); k.pz[j * nx + i] = p * n2 + (1.0 - n2) / e;
    } }
    if !te { for i in 0..nx { k.pz[nz * nx + i] = k.pz[(nz - 1) * nx + i]; } } k
}
/// Discrete plane-stack solution along z for a line source in row `src`, for one kx.
fn column(sc: &Scene, g: &Grid, eps: &dyn Fn(f64) -> c64, src: usize) -> Vec<c64> {
    let n = g.nz; let (sc_, se) = g.stretch(n, g.npml, g.hz); let te = sc.pol == Pol::TE; let h2 = g.hz * g.hz; let kx2 = (2.0 - 2.0 * (sc.alpha() * g.h).cos()) / (g.h * g.h);
    let f = |_: f64, z: f64| eps(z); let pe: Vec<c64> = (0..=n).map(|j| if te { ONE } else { g.average(0.0, g.z(j as f64), &f).0.inv() }).collect();
    let (mut d, mut l, mut u, mut b) = (vec![ZERO; n], vec![ZERO; n], vec![ZERO; n], vec![ZERO; n]);
    for j in 0..n { let e = g.average(0.0, g.z(j as f64 + 0.5), &f); let (a, c) = (pe[j] / se[j] / h2, pe[j + 1] / se[j + 1] / h2); l[j] = a; u[j] = c; d[j] = -a - c + sc_[j] * if te { e.0 - kx2 } else { ONE - kx2 / e.0 }; } b[src] = ONE;
    for j in 1..n { let w = l[j] / d[j - 1]; d[j] = d[j] - w * u[j - 1]; b[j] = b[j] - w * b[j - 1]; }
    for j in (0..n).rev() { let x = if j + 1 < n { u[j] * b[j + 1] } else { ZERO }; b[j] = (b[j] - x) / d[j]; } b
}
/// Project a row of samples on the diffraction orders.
fn project(sc: &Scene, g: &Grid, row: &[c64], m: i32) -> c64 { let a = sc.alpha() + 2.0 * PI / sc.px * m as f64; row.iter().enumerate().map(|(i, v)| v * cis(-a * g.x(i as f64 + 0.5)) * (g.w(i) / g.h)).sum::<c64>() / row.len() as f64 }
fn order_range(sc: &Scene) -> i32 { ((sc.sup.sqrt().re.max(sc.sub.norm().sqrt().min(6.0)) + sc.alpha().abs()) * sc.px / (2.0 * PI)).ceil() as i32 + 1 }
/// Power that enters an absorbing substrate: the heat in its first rows and the flux below them.
fn entering(sc: &Scene, g: &Grid, u: &[c64], last: usize) -> f64 {
    let nx = g.nx; let first = ((sc.height - g.z0) / g.hz).round() as usize; let (p, ph, te) = (sc.p(sc.sub), cis(sc.alpha() * sc.px), sc.pol == Pol::TE); let mut sum = 0.0;
    for i in 0..nx {
        for j in first..=last { let v = u[j * nx + i]; if te { sum += sc.sub.im * v.norm_sqr() * g.hz * g.w(i); } else {
            let l = if i > 0 { u[j * nx + i - 1] } else { u[j * nx + nx - 1] * ph.conj() }; let w = if j == first { 0.5 } else { 1.0 }; sum -= p.im * (((v - l) / g.e(i)).norm_sqr() * g.e(i) + w * ((v - u[(j - 1) * nx + i]) / g.hz).norm_sqr() * g.w(i)) * g.hz; } }
        let (a, b) = (u[last * nx + i], u[(last + 1) * nx + i]); sum += (a.conj() * p * (b - a) / g.hz).im * g.w(i);
    }
    sum / (sc.px * (sc.p(sc.sup) * wave_sqrt(sc.sup - sc.alpha().powi(2))).re)
}
fn finish_periodic(sc: &Scene, g: &Grid, u: &[c64], inc: &[c64], js: usize, amp: c64) -> Outcome {
    let nx = g.nx; let jt = ((sc.height - g.z0) / g.hz).round() as usize + 2; let jr = js + 2; let mx = order_range(sc); let a0 = sc.alpha();
    let refl: Vec<c64> = (0..nx).map(|i| (u[jr * nx + i] - inc[jr] * cis(a0 * g.x(i as f64 + 0.5))) / amp).collect(); let tr: Vec<c64> = (0..nx).map(|i| u[jt * nx + i] / amp).collect();
    let (r, t): (Vec<c64>, Vec<c64>) = (-mx..=mx).map(|m| { let a = a0 + 2.0 * PI / sc.px * m as f64; let z = g.z(jt as f64 + 0.5) - sc.height;
        // Both waves are taken back to the surface where they leave. Those that die out in a transparent medium carry no power and stay as they are.
        let back = |e: c64, z: f64| { let q = wave_sqrt(e - a * a); if e.im > 1e-9 || q.im == 0.0 { (-I * q * z).exp() } else { ONE } }; (project(sc, g, &refl, m) * back(sc.sup, -g.z(jr as f64 + 0.5)), project(sc, g, &tr, m) * back(sc.sub, z)) }).unzip();
    let mut o = grating_orders(sc, &r, &t, -mx); if sc.sub.im > 1e-9 { o.enter(entering(sc, g, u, jt) / amp.norm_sqr()); } o.unknowns = nx * g.nz; o.notes = g.notes.iter().cloned().chain(o.notes).collect(); o
}
fn interpolate(g: &Grid, u: &[c64], x: f64, z: f64, bloch: Option<c64>) -> c64 {
    let across = match &g.lines { None => (x - g.x0) / g.h - 0.5, Some(l) => { let k = (l.partition_point(|v| *v <= x).max(1) - 1).min(g.nx - 1); let d = x - g.x(k as f64 + 0.5); k as f64 + d / g.e(if d < 0.0 { k } else { k + 1 }) } };
    let (a, b) = (across, (z - g.z0) / g.hz - 0.5); let (i, j) = (a.floor(), b.floor().clamp(0.0, g.nz as f64 - 2.0)); let (f, t) = (a - i, b - j);
    let at = |i: i64, j: usize| { let n = g.nx as i64; let m = i.rem_euclid(n); let v = u[j * g.nx + m as usize]; match bloch { Some(p) if m != i => if i >= n { v * p } else { v * p.conj() }, None if m != i => ZERO, _ => v } };
    let (i, j) = (i as i64, j as usize); (at(i, j) * (1.0 - f) + at(i + 1, j) * f) * (1.0 - t) + (at(i, j + 1) * (1.0 - f) + at(i + 1, j + 1) * f) * t
}

pub fn frequency_domain(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    if sc.kind == Kind::Crossed { return Err("This finite-difference solver covers x–z cross-sections.".into()); }
    let finite = sc.kind == Kind::Finite; let g = grid(sc, set, 70_000.0, 12).follow_metal(sc); let (nx, nz) = (g.nx, g.nz); let k = coefficients(sc, &g, &|x, z| sc.eps_at(x, z));
    if finite { let b = sc.bounds().ok_or("Add at least one shape: a uniform stack does not scatter.")?; if b.0 <= -sc.px / 2.0 + 4.0 * g.h || b.1 >= sc.px / 2.0 - 4.0 * g.h { return Err("The shapes reach the edge of the window. Widen the window.".into()); } }
    let (zc, ze) = g.stretch(nz, g.npml, g.hz); let (mut xc, mut xe) = g.stretch(nx, g.side, g.h); for (i, v) in xc.iter_mut().enumerate() { *v *= g.w(i) / g.h; } for (i, v) in xe.iter_mut().enumerate() { *v *= g.e(i) / g.h; } let a0 = sc.alpha(); let ph = cis(a0 * sc.px); let js = g.npml + 1; let (hx2, hz2) = (g.h * g.h, g.hz * g.hz);
    let amp0 = column(sc, &g, &|_| sc.sup, js); let zero = |v: &[c64]| { let j = js + 3; v[j] * (-I * wave_sqrt(sc.sup - a0 * a0) * g.z(j as f64 + 0.5)).exp() }; let amp = zero(&amp0);
    let bg = if finite { column(sc, &g, &|z| sc.eps_background(z), js).iter().map(|v| v / amp).collect() } else { vec![] };
    let apply = |k: &Coef, f: &mut dyn FnMut(usize, usize, c64)| for j in 0..nz { for i in 0..nx { let c0 = j * nx + i;
        let il = if i > 0 { Some((i - 1, ONE)) } else if finite { None } else { Some((nx - 1, ph.conj())) };
        let ir = if i + 1 < nx { Some((i + 1, ONE)) } else if finite { None } else { Some((0, ph)) };
        let e = |i: usize| k.px[j * nx + i % nx]; let (l, r) = (e(i) * zc[j] / xe[i] / hx2, e(i + 1) * zc[j] / xe[i + 1] / hx2); let (t, b) = (k.pz[c0] * xc[i] / ze[j] / hz2, k.pz[c0 + nx] * xc[i] / ze[j + 1] / hz2);
        f(c0, c0, k.q[c0] * xc[i] * zc[j] - l - r - t - b); if let Some((m, p)) = il { f(c0, j * nx + m, l * p); } if let Some((m, p)) = ir { f(c0, j * nx + m, r * p); } if j > 0 { f(c0, c0 - nx, t); } if j + 1 < nz { f(c0, c0 + nx, b); } } };
    let mut tr = Vec::with_capacity(5 * nx * nz); apply(&k, &mut |i, j, v| tr.push(Triplet::new(i, j, v))); let mut b = vec![ZERO; nx * nz];
    if finite { let kb = coefficients(sc, &g, &|_, z| sc.eps_background(z)); let d = Coef { px: k.px.iter().zip(&kb.px).map(|(a, b)| b - a).collect(), pz: k.pz.iter().zip(&kb.pz).map(|(a, b)| b - a).collect(), q: k.q.iter().zip(&kb.q).map(|(a, b)| b - a).collect() };
        let ub: Vec<c64> = (0..nx * nz).map(|c| bg[c / nx] * cis(a0 * g.x((c % nx) as f64 + 0.5))).collect(); apply(&d, &mut |i, j, v| if v != ZERO { b[i] += v * ub[j]; }); }
    else { for i in 0..nx { b[js * nx + i] = cis(a0 * g.x(i as f64 + 0.5)) * xc[i]; } }
    let a = SparseColMat::<usize, c64>::try_new_from_triplets(nx * nz, nx * nz, &tr).map_err(|e| format!("{e:?}"))?; let mut u = to_vec(&a.sp_lu().map_err(|e| format!("The finite-difference system could not be factorized ({e:?})."))?.solve(&col(&b)));
    if u.iter().any(|v| !v.re.is_finite()) { return Err("The finite-difference system is singular.".into()); }
    let mut o = if finite {
        let pl = crate::planar::Planar::new(sc, a0, true); let b = sc.bounds().unwrap(); let clear = (b.0 + sc.px / 2.0).min(sc.px / 2.0 - b.1).min(set.padding.max(0.15) * 2.0 * PI);
        let s = scattering(sc, &pl, (clear * 0.6).min(1.0), &|x, z| { let f = |x, z| interpolate(&g, &u, x, z, None); (f(x, z), (f(x + g.h / 2.0, z) - f(x - g.h / 2.0, z)) / g.h, (f(x, z + g.hz / 2.0) - f(x, z - g.hz / 2.0)) / g.hz) })?;
        for (c, v) in u.iter_mut().enumerate() { *v += bg[c / nx] * cis(a0 * g.x((c % nx) as f64 + 0.5)); }
        Outcome { scattering: Some(s), unknowns: nx * nz, notes: g.notes.clone(), ..Default::default() }
    } else {
        let mut o = finish_periodic(sc, &g, &u, &amp0, js, amp); for v in u.iter_mut() { *v /= amp; }
        // Joule heating between the interfaces.
        let mut ab = 0.0; let (ja, jb) = (g.npml, ((sc.height - g.z0) / g.hz).round() as usize);
        for j in ja..jb { for i in 0..nx { let c0 = j * nx + i; if sc.pol == Pol::TE { ab += k.q[c0].im * u[c0].norm_sqr() * g.w(i); } else {
            let l = if i > 0 { u[c0 - 1] } else { u[j * nx + nx - 1] * ph.conj() }; ab -= k.px[c0].im * ((u[c0] - l) / g.e(i)).norm_sqr() * g.e(i); let w = if j + 1 == jb { 0.5 } else { 1.0 }; ab -= w * k.pz[c0 + nx].im * ((u[c0 + nx] - u[c0]) / g.hz).norm_sqr() * g.w(i); } } }
        o.absorbed = Some(ab * g.hz / (sc.px * (sc.p(sc.sup) * wave_sqrt(sc.sup - a0 * a0)).re)); o };
    o.unknowns = nx * nz; if let Some(rq) = rq { o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| for (b, x) in buf.iter_mut().zip(xs) { *b = if z > g.z(g.npml as f64) && z < g.z((nz - g.npml) as f64) { interpolate(&g, &u, *x, z, (!finite).then_some(ph)) } else { c(f64::NAN) }; })); } Ok(o)
}

/// Single-pole time-domain model that reproduces ε at the working frequency: (ε∞, σ, ωp², γ).
pub fn time_model(e: c64) -> [f64; 4] {
    if e.re >= 1.0 { return [e.re, e.im, 0.0, 0.0]; }
    let x = e - ONE; if x.re > -1e-3 { return [1.0, e.im, 0.0, 0.0]; } let n = x.norm_sqr(); let wp = n / -x.re; [1.0, 0.0, wp, wp * x.im / n]
}
struct Run { u: Vec<c64>, steps: usize, settled: bool }
/// Pulse excitation of one Bloch cell; returns the field at the working frequency.
fn march(sc: &Scene, g: &Grid, nx: usize, eps: &dyn Fn(f64, f64) -> c64, js: usize, budget: f64) -> Run {
    let nz = g.nz; let te = sc.pol == Pol::TE; // Explicit plasma currents tighten the usual time-step limit.
    let wp = sc.layers.iter().flat_map(|l| l.shapes.iter().map(|s| s.eps).chain([l.eps])).chain([sc.sup, sc.sub]).map(|e| time_model(e)[2]).fold(0.0, f64::max);
    let dt = 0.95 / (1.0 / (g.h * g.h) + 1.0 / (g.hz * g.hz) + wp / 4.0).sqrt(); let ph = cis(sc.alpha() * g.h * nx as f64);
    let blend = |x: f64, z: f64| -> [f64; 4] { let n = 6; let e0 = eps(x, z); if [(-0.49, -0.49), (0.49, -0.49), (-0.49, 0.49), (0.49, 0.49), (0.0, 0.49), (0.0, -0.49), (0.49, 0.0), (-0.49, 0.0)].iter().all(|p| eps(x + p.0 * g.h, z + p.1 * g.hz) == e0) { return time_model(e0); }
        let mut m = [0.0; 4]; for a in 0..n { for b in 0..n { let t = time_model(eps(x + ((a as f64 + 0.5) / n as f64 - 0.5) * g.h, z + ((b as f64 + 0.5) / n as f64 - 0.5) * g.hz)); m[0] += t[0]; m[1] += t[1]; m[2] += t[2]; m[3] += t[2] * t[3]; } } let w = 1.0 / (n * n) as f64; [m[0] * w, m[1] * w, m[2] * w, if m[2] > 0.0 { m[3] / m[2] } else { 0.0 }] };
    // Per-component update constants: field decay, source gain, current decay, current gain.
    let consts = |m: [f64; 4]| { let d = m[0] / dt + m[1] / 2.0; let q = 1.0 + m[3] * dt / 2.0; [(m[0] / dt - m[1] / 2.0) / d, 1.0 / d, (1.0 - m[3] * dt / 2.0) / q, m[2] * dt / q] };
    let point = |x: f64, z: f64, along_x: bool| -> [f64; 4] { let (e, p, n2) = g.average(x, z, eps); let q = if along_x { p * n2 + (1.0 - n2) / e } else { p * (1.0 - n2) + n2 / e }; let r = q.inv();
        if e.re < 1.0 || r.re < 1.0 || p.re <= 0.0 { time_model(eps(x + 1e-9, z + 1e-9)) } else { time_model(r) } };
    let one = consts([1.0, 0.0, 0.0, 0.0]); let n = nx * nz; let xi = |i: usize, o: f64| g.x(i as f64 + o);
    let cu: Vec<[f64; 4]> = (0..n).map(|c| if te { consts(blend(xi(c % nx, 0.5), g.z((c / nx) as f64 + 0.5))) } else { one }).collect();
    let cx: Vec<[f64; 4]> = (0..n).map(|c| if te { one } else { consts(point(xi(c % nx, 0.0), g.z((c / nx) as f64 + 0.5), false)) }).collect();
    let cz: Vec<[f64; 4]> = (0..n).map(|c| if te { one } else { consts(point(xi(c % nx, 0.5), g.z((c / nx) as f64), true)) }).collect();
    let d = g.npml as f64 * g.hz; // Real stretching keeps bound tails away from the outer wall, where they would otherwise pick up gain.
    let pml = |k: f64| { let t = (((g.npml as f64 - k).max(k - (nz - g.npml) as f64)) * g.hz / d).max(0.0).powi(3); let (s, kp, a) = (32.0 / d * t, 1.0 + 4.0 * t, 0.1); let b = (-(s / kp + a) * dt).exp(); (b, if s > 0.0 { s / (s + kp * a) / kp * (b - 1.0) } else { 0.0 }, 1.0 / kp) };
    let (pc, pe): (Vec<(f64, f64, f64)>, Vec<(f64, f64, f64)>) = (0..nz).map(|j| (pml(j as f64 + 0.5), pml(j as f64))).unzip();
    let z0 = vec![ZERO; n]; let (mut u, mut wx, mut wz, mut su, mut sz) = (z0.clone(), z0.clone(), z0.clone(), z0.clone(), z0.clone()); let (mut ju, mut jx, mut jz) = (z0.clone(), z0.clone(), z0.clone()); let mut dft = z0;
    let disp = [&cu, &cx, &cz].map(|c| c.iter().any(|m| m[3] != 0.0));
    let (tau, t0, fade) = (5.0, 25.0, 200.0); let every = ((0.35 / dt) as usize).max(1); let check = ((50.0 / dt) as usize).max(1);
    let (mut peak, mut step, mut settled, mut calm) = (0.0f64, 0usize, false, 0); let mut end = f64::INFINITY; let max = (budget / n as f64) as usize;
    let jt = nz - g.npml - 2; let mut recent = 0.0f64; let rows = [js + 2, jt]; let mut last = vec![ZERO; 2 * nx];
    let upd = |f: &mut c64, j: &mut c64, m: &[f64; 4], r: c64, on: bool| { if on { *j = *j * m[2] + *f * m[3]; *f = *f * m[0] + (r - *j) * m[1]; } else { *f = *f * m[0] + r * m[1]; } };
    while step < max {
        for j in 0..nz { let r = j * nx; for i in 0..nx { let c0 = r + i; let l = if i > 0 { u[c0 - 1] } else { u[r + nx - 1] * ph.conj() }; upd(&mut wx[c0], &mut jx[c0], &cx[c0], (u[c0] - l) / g.h, disp[1]);
            let mut dz = if j > 0 { (u[c0] - u[c0 - nx]) / g.hz } else { u[c0] / g.hz }; if pe[j].1 != 0.0 { sz[c0] = sz[c0] * pe[j].0 + dz * pe[j].1; dz = dz * pe[j].2 + sz[c0]; } upd(&mut wz[c0], &mut jz[c0], &cz[c0], dz, disp[2]); } }
        let t = (step as f64 + 0.5) * dt; let s = cis(-(t - t0)) * (-0.5 * ((t - t0) / tau).powi(2)).exp();
        for j in 0..nz { let r = j * nx; for i in 0..nx { let c0 = r + i; let e = if i + 1 < nx { wx[c0 + 1] } else { wx[r] * ph }; let mut dz = (if j + 1 < nz { wz[c0 + nx] } else { ZERO } - wz[c0]) / g.hz; if pc[j].1 != 0.0 { su[c0] = su[c0] * pc[j].0 + dz * pc[j].1; dz = dz * pc[j].2 + su[c0]; }
            let mut rhs = (e - wx[c0]) / g.h + dz; if j == js { rhs += s * cis(sc.alpha() * xi(i, 0.5)); } upd(&mut u[c0], &mut ju[c0], &cu[c0], rhs, disp[0]); } }
        step += 1; let now = step as f64 * dt;
        // Fading the transform out suppresses leftover ringing at other frequencies.
        if step % every == 0 { let w = if now < end { 1.0 } else { (0.5 + 0.5 * (PI * (now - end) / fade).cos()).max(0.0) }; let e = cis(now) * w; for (d, v) in dft.iter_mut().zip(&u) { *d += e * v; } }
        if now > end + fade { settled = calm >= 3; break; }
        for j in [js + 2, nz / 2, jt] { for v in &u[j * nx..(j + 1) * nx] { recent = recent.max(v.norm_sqr()); } }
        if step % check == 0 && end.is_infinite() {
            peak = peak.max(recent); let (mut ch, mut to) = (0.0, 0.0); for (k, r) in rows.iter().enumerate() { for i in 0..nx { let v = dft[r * nx + i]; ch += (v - last[k * nx + i]).norm_sqr(); to += v.norm_sqr(); last[k * nx + i] = v; } }
            calm = if now > t0 + 6.0 * tau && recent < 1e-3 * peak && ch < 2e-6 * to { calm + 1 } else { 0 }; if calm >= 3 || now > max as f64 * dt - 2.0 * fade { end = now; } recent = 0.0;
        }
    }
    Run { u: dft, steps: step, settled }
}
pub fn time_domain(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    if sc.kind != Kind::Grating { return Err("The time-domain solver covers periodic x–z cross-sections. Use the 3D version for crossed gratings.".into()); }
    let g = grid(sc, set, 120_000.0, 24); let js = g.npml + 1; let a0 = sc.alpha();
    let one = march(sc, &g, 1, &|_, _| sc.sup, js, 3e8); let shift = cis(-a0 * g.x(0.5)); let inc: Vec<c64> = one.u.iter().map(|v| v * shift).collect(); let j = js + 3; let amp = inc[j] * (-I * wave_sqrt(sc.sup - a0 * a0) * g.z(j as f64 + 0.5)).exp();
    let run = march(sc, &g, g.nx, &|x, z| sc.eps_at(x, z), js, 8e8); if run.u.iter().any(|v| !v.re.is_finite()) { return Err("The time-domain calculation became unstable.".into()); }
    let mut o = finish_periodic(sc, &g, &run.u, &inc, js, amp); o.notes.push(format!("{} time steps.", run.steps)); if !run.settled { o.notes.push("The amplitudes had not settled when the step limit was reached, so a narrow resonance may be unresolved.".into()); }
    if sc.layers.iter().flat_map(|l| l.shapes.iter().map(|s| s.eps).chain([l.eps])).chain([sc.sub]).any(|e| e.re < 1.0 || e.im > 0.0) { o.notes.push("Each absorbing medium is a single-pole model matched at this wavelength.".into()); }
    if let Some(rq) = rq { let ph = cis(a0 * sc.px); o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| for (b, x) in buf.iter_mut().zip(xs) { *b = if z > g.z(g.npml as f64) && z < g.z((g.nz - g.npml) as f64) { interpolate(&g, &run.u, *x, z, Some(ph)) / amp } else { c(f64::NAN) }; })); } Ok(o)
}

/// Scalar split-step propagation: forward waves only, no reflection.
pub fn beam(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    if sc.kind != Kind::Grating { return Err("Beam propagation is set up for periodic x–z cross-sections.".into()); }
    let nh = set.harmonics.max(4); let n = 4 * nh; let a0 = sc.alpha(); let g = 2.0 * PI / sc.px; let xs: Vec<f64> = (0..n).map(|i| ((i as f64 + 0.5) / n as f64 - 0.5) * sc.px).collect(); let m = |k: usize| k as i32 - nh as i32; let nk = 2 * nh + 1;
    let fw: Vec<Vec<c64>> = (0..nk).map(|k| xs.iter().map(|x| cis(-(a0 + g * m(k) as f64) * x) / n as f64).collect()).collect();
    let mut co = vec![ZERO; nk]; co[nh] = ONE; let mut planes = vec![(0.0, co.clone(), sc.sup.sqrt().re)];
    for l in &sc.layers { let ns = ((l.h / 0.12).ceil() as usize).max(if l.vertical() { 2 } else { set.slices }); let h = l.h / ns as f64;
        for s in 0..ns { let idx: Vec<c64> = xs.iter().map(|x| sc.eps_at(*x, l.z0 + h * (s as f64 + 0.5)).sqrt()).collect(); let mean = idx.iter().map(|v| v.re).sum::<f64>() / n as f64; let half: Vec<c64> = (0..nk).map(|k| (I * wave_sqrt(c(mean * mean - (a0 + g * m(k) as f64).powi(2))) * h / 2.0).exp()).collect();
            for (v, p) in co.iter_mut().zip(&half) { *v *= p; } let f: Vec<c64> = (0..n).map(|i| (0..nk).map(|k| co[k] * (fw[k][i] * n as f64).conj()).sum::<c64>() * (I * (idx[i] - mean) * h).exp()).collect();
            co = (0..nk).map(|k| fw[k].iter().zip(&f).map(|(a, b)| a * b).sum::<c64>() * half[k]).collect(); planes.push((l.z0 + h * (s + 1) as f64, co.clone(), mean)); } }
    // Power is conserved for the scalar field weighted by the longitudinal wavenumber, without interface losses.
    let b0 = wave_sqrt(sc.sup - a0 * a0).re; let mut o = Outcome::default(); let ang = |k: usize, e: c64| { let v = (a0 + g * m(k) as f64) / e.sqrt().re; (v.abs() < 1.0).then(|| v.asin() * 180.0 / PI) };
    let nb = planes.last().unwrap().2; let total: f64 = co.iter().enumerate().filter(|(k, _)| ang(*k, sc.sub).is_some()).map(|(_, v)| v.norm_sqr()).sum(); let _ = (b0, nb);
    for k in 0..nk { let at = ang(k, sc.sub); if at.is_some() { o.orders.push(Order { m: m(k), n: 0, r: 0.0, t: co[k].norm_sqr(), angle_r: None, angle_t: at, k: [a0 + g * m(k) as f64, 0.0], er: None, et: None }); } }
    // The model has no backward wave, so reflection is unknown rather than zero.
    o.transmitted = Some(total); o.unknowns = nk; o.notes = vec!["Approximation: only forward scalar waves are followed. Reflection, polarization and Fresnel losses are missing.".into()];
    if let Some(rq) = rq { o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| { let i = planes.partition_point(|p| p.0 <= z).max(1) - 1; let (z0, co, _) = &planes[i]; let e = sc.eps_background(z).sqrt().re; let last = i + 1 == planes.len();
        for (b, x) in buf.iter_mut().zip(xs) { *b = (0..nk).map(|k| { let a = a0 + g * m(k) as f64; let d = if z < 0.0 || last { z - z0 } else { 0.0 }; co[k] * cis(a * x) * (I * wave_sqrt(c(e * e - a * a)) * d).exp() }).sum(); } })); } Ok(o)
}
