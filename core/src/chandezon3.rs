//! Coordinate transformation method for one surface z = a(x, y) between two uniform media, periodic in both directions.
//!
//! In the coordinates (x, y, w = z − a) the surface is flat and the media do not depend on w, so each side needs one eigenvalue problem for the
//! components of E and H along the surface. Propagating orders are replaced by exact plane waves, which fixes the choice of modes.
use crate::{crossed::{admittance, crossed_orders, incident, Basis}, math::*, outcome::*, scene::*, solid::picture};
use std::f64::consts::PI;

struct Relief<'a> { sc: &'a Scene, h: f64 }
impl Relief<'_> {
    fn new(sc: &Scene) -> Result<Relief<'_>, String> {
        let same = |a: c64, b: c64| (a - b).norm() < 1e-9; let need = "The coordinate transformation method needs one surface between two media: a single layer whose shapes are made of the substrate material, with the superstrate around them, and which grow wider with depth."; let [l] = &sc.layers[..] else { return Err(need.into()) };
        if l.shapes.is_empty() || !same(l.eps, sc.sup) || l.shapes.iter().any(|s| !same(s.eps, sc.sub) || s.profile == Profile::Ellipse || s.part != (0.0, 1.0)) { return Err(need.into()); }
        if l.shapes.iter().any(|s| { let ((x0, w0, d0), (x1, w1, d1)) = (s.plan_at(0.0), s.plan_at(1.0)); let ((r0, q0), (r1, q1)) = (s.reach(w0, d0), s.reach(w1, d1)); (r1 - r0) - (x1 - x0).abs() < 0.02 * l.h || q1 - q0 < 0.02 * l.h }) { return Err("Every side wall must slope outwards with depth, because the surface needs one height at each point. Make the top narrower than the bottom.".into()); } Ok(Relief { sc, h: l.h })
    }
    fn depth(&self, x: f64, y: f64) -> f64 {
        let (px, py, (s, co)) = (self.sc.px, self.sc.py, self.sc.lattice.sin_cos()); let mut best = 1.0f64;
        for q in &self.sc.layers[0].shapes { for j in -1..=1 { for i in -1..=1 { let (u, v) = (x - i as f64 * px - j as f64 * py * co, y - j as f64 * py * s); if q.gauge(u, v, best) >= 1.0 { continue; } let (mut a, mut b) = (0.0, best); for _ in 0..36 { let m = (a + b) / 2.0; if q.gauge(u, v, m) < 1.0 { b = m } else { a = m } } best = b; } } } best * self.h
    }
    /// Depth and slopes at a point of the home cell.
    fn at(&self, x: f64, y: f64) -> [f64; 3] { let e = 1e-4 * self.sc.px; [self.depth(x, y), (self.depth(x + e, y) - self.depth(x - e, y)) / (2.0 * e), (self.depth(x, y + e) - self.depth(x, y - e)) / (2.0 * e)] }
}
/// Fourier matrices of functions sampled on the cell.
struct Table { n: usize, w: usize, m: i32, a: Vec<[f64; 3]>, ph: Vec<c64> }
impl Table {
    fn new(r: &Relief, m: i32) -> Table { let n = 64usize.max(14 * m as usize); let (s, co) = r.sc.lattice.sin_cos(); let u = |i: usize| (i as f64 + 0.5) / n as f64 - 0.5; let a = (0..n * n).map(|k| { let (a, b) = (u(k % n), u(k / n)); r.at(a * r.sc.px + b * r.sc.py * co, b * r.sc.py * s) }).collect(); let w = (4 * m + 1) as usize; let ph = (0..w).flat_map(|k| (0..n).map(move |i| cis(-2.0 * PI * (k as i32 - 2 * m) as f64 * u(i)) / n as f64)).collect(); Table { n, w, m, a, ph } }
    fn coefficients(&self, f: impl Fn(&[f64; 3]) -> c64) -> Vec<c64> { let (n, w) = (self.n, self.w); let v: Vec<c64> = self.a.iter().map(f).collect(); let mut a = vec![ZERO; w * n]; for j in 0..n { for m in 0..w { a[j * w + m] = (0..n).map(|i| self.ph[m * n + i] * v[j * n + i]).sum(); } } let mut o = vec![ZERO; w * w]; for k in 0..w { for m in 0..w { o[k * w + m] = (0..n).map(|j| self.ph[k * n + j] * a[j * w + m]).sum(); } } o }
    fn pick(&self, v: &[c64], m: i32, k: i32) -> c64 { v[(k + 2 * self.m) as usize * self.w + (m + 2 * self.m) as usize] }
}
/// Waves that leave the surface on one side: columns hold e₁, e₂, h₁, h₂, each with its dependence exp(iρw).
struct Side { v: CMat, rho: Vec<c64>, /** Order and polarization of the columns that are plane waves. */ id: Vec<Option<(usize, usize)>> }

fn side(b: &Basis, t: &Table, [d1, d2, gi]: [&CMat; 3], e: c64, dir: f64) -> Result<Side, String> {
    let n = b.n(); let (kx, ky) = (&b.kx, &b.ky); // Rows that give e₃ and h₃ from the four unknowns.
    let zero = || -> CMat { Mat::zeros(n, n) }; let e3 = [gi * d1, gi * d2, col_scale(gi, &ky.iter().map(|k| c(*k) / e).collect::<Vec<_>>()), col_scale(gi, &kx.iter().map(|k| c(-*k) / e).collect::<Vec<_>>())]; let h3 = [col_scale(gi, &ky.iter().map(|k| c(-*k)).collect::<Vec<_>>()), col_scale(gi, &kx.iter().map(|k| c(*k)).collect::<Vec<_>>()), gi * d1, gi * d2]; let _ = zero;
    let (dx, dy): (Vec<c64>, Vec<c64>) = (kx.iter().map(|k| c(*k)).collect(), ky.iter().map(|k| c(*k)).collect()); let mut m: CMat = Mat::zeros(4 * n, 4 * n); // ∂w v = i m v.
    for q in 0..4 { let blocks = [&row_scale(&dx, &e3[q]) - &(d2 * &h3[q]), &row_scale(&dy, &e3[q]) + &(d1 * &h3[q]), &row_scale(&dx, &h3[q]) + &scale(&(d2 * &e3[q]), e), &row_scale(&dy, &h3[q]) - &scale(&(d1 * &e3[q]), e)];
        for (p, a) in blocks.iter().enumerate() { for j in 0..n { for i in 0..n { m[(p * n + i, q * n + j)] = a[(i, j)]; } } } }
    for i in 0..n { m[(i, 3 * n + i)] += ONE; m[(n + i, 2 * n + i)] -= ONE; m[(2 * n + i, n + i)] -= e; m[(3 * n + i, i)] += e; }
    let (l, v) = eig(&m)?; let beta: Vec<c64> = (0..n).map(|j| wave_sqrt(e - kx[j] * kx[j] - ky[j] * ky[j])).collect(); let real: Vec<usize> = (0..n).filter(|j| beta[*j].im.abs() < 1e-9 * beta[*j].norm().max(1e-9)).collect();
    // Set aside the computed copies of the plane waves. Of the rest, keep what decays away from the surface; a mode without decay is kept if it carries power away.
    let mut free: Vec<usize> = (0..4 * n).collect(); for &j in &real { for s in [1.0, 1.0, -1.0, -1.0] { let k = (0..free.len()).min_by(|a, b| (l[free[*a]] - beta[j] * s).norm().total_cmp(&(l[free[*b]] - beta[j] * s).norm())).unwrap(); free.swap_remove(k); } }
    let flux = |k: usize| (0..n).map(|i| (v[(i, k)] * v[(3 * n + i, k)].conj() - v[(n + i, k)] * v[(2 * n + i, k)].conj()).re).sum::<f64>(); let need = 2 * n - 2 * real.len(); let mut ev: Vec<usize> = free.iter().copied().filter(|i| l[*i].im * dir > 1e-6).collect(); ev.sort_by(|a, b| l[*a].im.abs().total_cmp(&l[*b].im.abs()));
    if ev.len() < need { let mut idle: Vec<usize> = free.iter().copied().filter(|i| l[*i].im.abs() <= 1e-6).collect(); idle.sort_by(|a, b| (flux(*b) * dir).total_cmp(&(flux(*a) * dir))); let short = need - ev.len(); if idle.len() < short { return Err("The mode selection is ambiguous here. Change the harmonics or the angle slightly.".into()); } ev.extend(&idle[..short]); } ev.truncate(need);
    let (mut w, mut rho, mut id) = (Mat::zeros(4 * n, 2 * n), vec![], vec![]);
    for &j in &real { let own = plane(b, t, j, e, beta[j] * dir); for p in 0..2 { let k = rho.len(); for i in 0..4 * n { w[(i, k)] = own[p][i]; } rho.push(beta[j] * dir); id.push(Some((j, p))); } }
    for &q in &ev { let k = rho.len(); for i in 0..4 * n { w[(i, k)] = v[(i, q)]; } rho.push(l[q]); id.push(None); } Ok(Side { v: w, rho, id })
}
/// The plane waves of order j with Ex = 1 or Ey = 1, written along the surface.
fn plane(b: &Basis, t: &Table, j: usize, e: c64, beta: c64) -> [Vec<c64>; 2] {
    let n = b.n(); let (kx, ky) = (b.kx[j], b.ky[j]); let y = admittance(e, kx, ky); let s = if beta.re < 0.0 || beta.im < 0.0 { -1.0 } else { 1.0 }; let f: Vec<Vec<c64>> = (0..3).map(|q| t.coefficients(|a| (I * beta * a[0]).exp() * if q == 0 { 1.0 } else { a[q] })).collect(); let o = b.index(j);
    std::array::from_fn(|p| { let (ex, ey) = if p == 0 { (ONE, ZERO) } else { (ZERO, ONE) }; let (hx, hy) = ((y[0] * ex + y[1] * ey) * s, (y[2] * ex + y[3] * ey) * s); let (ez, hz) = ((hx * ky - hy * kx) / e, ey * kx - ex * ky); let v = [ex, ey, hx, hy]; let z = [ez, ez, hz, hz];
        (0..4 * n).map(|r| { let (q, i) = (r / n, r % n); let k = b.index(i); let g = |a: usize| t.pick(&f[a], k.0 - o.0, k.1 - o.1); v[q] * g(0) + z[q] * g(1 + q % 2) }).collect() })
}
pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let r = Relief::new(sc)?; let m = set.harmonics as i32; if m > 6 { return Err("Use at most 6 harmonics per axis: memory grows with the fourth power.".into()); } let b = Basis::new(sc, m); let n = b.n(); let t = Table::new(&r, m); let (e0, _, _) = incident(sc);
    let mat = |f: &dyn Fn(&[f64; 3]) -> f64| { let v = t.coefficients(|a| c(f(a))); b.toeplitz(|m, k| t.pick(&v, m, k)) }; let (d1, d2) = (mat(&|a| a[1]), mat(&|a| a[2]));
    // Across a crease only the Cartesian field is smooth, so 1 + a_x² + a_y² is the sum of products of the slope matrices, not the matrix of the sum.
    let gi = inv(&(&(&eye(n) + &(&d1 * &d1)) + &(&d2 * &d2)));
    let (up, down) = (side(&b, &t, [&d1, &d2, &gi], sc.sup, -1.0)?, side(&b, &t, [&d1, &d2, &gi], sc.sub, 1.0)?); let mid = (n - 1) / 2; let b0 = wave_sqrt(sc.sup - b.kx[mid].powi(2) - b.ky[mid].powi(2)); let pl = plane(&b, &t, mid, sc.sup, b0); let inc: Vec<c64> = pl[0].iter().zip(&pl[1]).map(|(x, y)| x * e0[0] + y * e0[1]).collect();
    let k = 2 * n; let a = Mat::from_fn(2 * k, 2 * k, |i, j| if j < k { up.v[(i, j)] } else { -down.v[(i, j - k)] }); let x = to_vec(&crate::math::solve(&a, &Mat::from_fn(2 * k, 1, |i, _| -inc[i]))); if x.iter().any(|v| !v.re.is_finite()) { return Err("The calculation became numerically unstable.".into()); }
    let (mut ra, mut ta) = (vec![[ZERO; 2]; n], vec![[ZERO; 2]; n]); for j in 0..k { if let Some((o, p)) = up.id[j] { ra[o][p] = x[j]; } if let Some((o, p)) = down.id[j] { ta[o][p] = x[k + j] * (I * down.rho[j] * sc.height).exp(); } }
    let amps: Vec<_> = (0..n).map(|i| { let o = b.index(i); (o.0, o.1, ra[i], ta[i]) }).collect(); let mut o = crossed_orders(sc, &amps); o.unknowns = 2 * k;
    if sc.sub.im > 1e-9 { let f = mul_vec(&down.v, &x[k..]); let flux = |v: &[c64]| (0..n).map(|i| (v[i] * v[3 * n + i].conj() - v[n + i] * v[2 * n + i].conj()).re).sum::<f64>(); let y = admittance(sc.sup, b.kx[mid], b.ky[mid]); let (hx, hy) = (y[0] * e0[0] + y[1] * e0[1], y[2] * e0[0] + y[3] * e0[1]); let tr = flux(&f) / (e0[0] * hy.conj() - e0[1] * hx.conj()).re; o.transmitted = Some(tr); o.balance = Some(1.0 - tr - o.reflected.unwrap_or(0.0)); o.notes.push("Transmitted power is taken at the surface itself. The other methods take it below the relief, after absorption in the bumps.".into()); }
    let steep = t.a.iter().map(|a| a[1].hypot(a[2])).fold(0.0, f64::max); if steep > 2.5 { o.notes.push(format!("The surface rises at up to {:.0}°. This method converges slowly on steep walls.", steep.atan().to_degrees())); } if o.balance.unwrap().abs() > 0.02 && sc.absorbs_nothing() { o.notes.push("Power is not balanced: use more harmonics or a gentler slope.".into()); }
    let fill = |tp: &mut Tap| { let (s, co) = sc.lattice.sin_cos(); let (nx, ny) = (tp.x.len(), tp.y.len()); let base = tp.out.len(); tp.out.resize(base + nx * ny * tp.z.len(), [ZERO; 6]);
        for (j, y) in tp.y.iter().enumerate() { for (i, x0) in tp.x.iter().enumerate() { let q = (y / (sc.py * s) + 0.5).floor(); let (v, u) = (y - q * sc.py * s, x0 - q * sc.py * co); let u = u - (u / sc.px + 0.5).floor() * sc.px; let g = r.at(u, v); let ph: Vec<c64> = (0..n).map(|k| cis(b.kx[k] * x0 + b.ky[k] * y)).collect();
            // Every wave at this point of the surface: the four components and the two curls that give e₃ and h₃.
            let sum = |f: &dyn Fn(usize) -> c64| -> [c64; 6] { let mut o = [ZERO; 6]; for k in 0..n { let p = ph[k]; let v = [f(k) * p, f(n + k) * p, f(2 * n + k) * p, f(3 * n + k) * p]; for q in 0..4 { o[q] += v[q]; } o[4] += v[2] * b.ky[k] - v[3] * b.kx[k]; o[5] += v[1] * b.kx[k] - v[0] * b.ky[k]; } o };
            let sides = [&up, &down].map(|s| (0..2 * n).map(|k| sum(&|i| s.v[(i, k)])).collect::<Vec<_>>()); let own: [c64; 6] = { let p = cis(b.kx[mid] * x0 + b.ky[mid] * y); let ya = admittance(sc.sup, b.kx[mid], b.ky[mid]); let (hx, hy) = (ya[0] * e0[0] + ya[1] * e0[1], ya[2] * e0[0] + ya[3] * e0[1]); [e0[0], e0[1], (hx * b.ky[mid] - hy * b.kx[mid]) / sc.sup, hx, hy, e0[1] * b.kx[mid] - e0[0] * b.ky[mid]].map(|v| v * p) };
            for (l, z) in tp.z.iter().enumerate() { let w = z - g[0]; let below = w >= 0.0; let (sd, cf, rho, e) = if below { (&sides[1], &x[2 * n..], &down.rho, sc.sub) } else { (&sides[0], &x[..2 * n], &up.rho, sc.sup) }; let mut v = [ZERO; 6]; for k in 0..2 * n { let f = cf[k] * (I * rho[k] * w).exp(); if f.norm() > 1e-13 { for q in 0..6 { v[q] += sd[k][q] * f; } } }
                let g3 = 1.0 + g[1] * g[1] + g[2] * g[2]; let (ez, hz) = ((v[4] / e + v[0] * g[1] + v[1] * g[2]) / g3, (v[5] + v[2] * g[1] + v[3] * g[2]) / g3); let mut o = [v[0] - ez * g[1], v[1] - ez * g[2], ez, v[2] - hz * g[1], v[3] - hz * g[2], hz]; if !below { let f = (I * b0 * *z).exp(); for q in 0..6 { o[q] += own[q] * f; } } tp.out[base + (l * ny + j) * nx + i] = o; } } } };
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py * sc.lattice.sin(), fill)); } if let Some(t) = tap { fill(t); } Ok(o)
}
