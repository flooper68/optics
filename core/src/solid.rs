//! Shared by all solvers for structures in three dimensions: plane waves in flat layers, and the powers that follow from the currents in the shapes.
//!
//! A solver only has to return the extra polarization Δε·E that the shapes add to the flat layers. Orders and the far field then follow from reciprocity.
use crate::{crossed::{crossed_orders, incident, reciprocal}, math::*, outcome::*, planar::Planar, scene::*};
use std::f64::consts::PI;

/// The flat layers without any shapes.
pub fn flat(sc: &Scene) -> Scene { let mut b = sc.clone(); b.objects.clear(); for l in &mut b.layers { l.shapes.clear(); } b }

/// Plane wave in the flat layers, arriving from above or (when `top` is false) from below, with E given as amplitudes along s and p.
pub struct Wave { pub kx: f64, pub ky: f64, along: (f64, f64), kt: f64, te: Option<(c64, Planar)>, tm: Option<(c64, Planar)> }
impl Wave {
    /// `along` is the horizontal direction of travel. s = z × along; p has a unit E vector that points along the direction of travel for a wave going down.
    pub fn new(bg: &Scene, k: (f64, f64), along: (f64, f64), top: bool, s: c64, p: c64) -> Wave {
        let kt = k.0 * along.0 + k.1 * along.1; let mut q = bg.clone(); let mut make = |a: c64, pol: Pol| (a != ZERO).then(|| { q.pol = pol; (a, Planar::new(&q, kt, top)) });
        let te = make(s, Pol::TE); let n = if top { bg.sup } else { bg.sub }.sqrt(); let tm = make(p * n, Pol::TM); Wave { kx: k.0, ky: k.1, along, kt, te, tm }
    }
    /// The light that illuminates the structure.
    pub fn incident(sc: &Scene, bg: &Scene) -> Wave {
        let (e, kx, ky) = incident(sc); let (sf, cf) = sc.phi.sin_cos(); let ct = sc.theta.cos(); Wave::new(bg, (kx, ky), (cf, sf), true, e[1] * cf - e[0] * sf, (e[0] * cf + e[1] * sf) / ct)
    }
    /// E and H at x = y = 0 and depth z, where the medium is `eps`.
    pub fn level(&self, z: f64, eps: c64) -> [c64; 6] {
        let (cx, cy) = self.along; let mut o = [ZERO; 6];
        if let Some((a, p)) = &self.te { let (u, d) = p.depth(z); let (u, d) = (u * a, d * a); o[0] -= u * cy; o[1] += u * cx; o[3] += I * d * cx; o[4] += I * d * cy; o[5] += u * self.kt; }
        if let Some((a, p)) = &self.tm { let (u, d) = p.flux(z); let (u, d) = (u * a, d * a); let f = I / eps; o[0] -= I * d * cx; o[1] -= I * d * cy; o[2] += f * I * self.kt * u; o[3] -= u * cy; o[4] += u * cx; }
        o
    }
    pub fn phase(&self, x: f64, y: f64) -> c64 { cis(self.kx * x + self.ky * y) }
}

/// Moments ∫Δε·E dV at points, stored by unique coordinates so that the phases of a plane wave are cheap.
#[derive(Default)]
pub struct Currents { xs: Vec<f64>, ys: Vec<f64>, zs: Vec<(f64, c64)>, items: Vec<(u32, u32, u32, [c64; 3])>, find: [std::collections::HashMap<u64, u32>; 3], /** Magnetic moments, only from surface methods. */ magnetic: Vec<(u32, u32, u32, [c64; 3])>, pub absorption: f64, pub extinction: f64 }
impl Currents {
    fn place(&mut self, r: [f64; 3], eps: c64) -> (u32, u32, u32) {
        let key = |v: f64| ((v * 1e9).round() as i64) as u64; let (xs, ys, zs) = (&mut self.xs, &mut self.ys, &mut self.zs); let [fx, fy, fz] = &mut self.find;
        (*fx.entry(key(r[0])).or_insert_with(|| { xs.push(r[0]); xs.len() as u32 - 1 }), *fy.entry(key(r[1])).or_insert_with(|| { ys.push(r[1]); ys.len() as u32 - 1 }), *fz.entry(key(r[2])).or_insert_with(|| { zs.push((r[2], eps)); zs.len() as u32 - 1 }))
    }
    /// `eps` is the permittivity of the flat layers at that point.
    pub fn add(&mut self, r: [f64; 3], eps: c64, p: [c64; 3]) { let k = self.place(r, eps); self.items.push((k.0, k.1, k.2, p)); }
    /// Magnetic moment of a surface current: it acts on H of the test wave.
    pub fn add_magnetic(&mut self, r: [f64; 3], eps: c64, m: [c64; 3]) { let k = self.place(r, eps); self.magnetic.push((k.0, k.1, k.2, m)); }
    pub fn is_empty(&self) -> bool { self.items.is_empty() && self.magnetic.is_empty() }
    /// Horizontal Fourier sum of the moments at every depth.
    fn sums(&self, kx: f64, ky: f64) -> Vec<[c64; 6]> {
        let (px, py): (Vec<c64>, Vec<c64>) = (self.xs.iter().map(|x| cis(kx * x)).collect(), self.ys.iter().map(|y| cis(ky * y)).collect()); let mut o = vec![[ZERO; 6]; self.zs.len()];
        for (off, list) in [(0, &self.items), (3, &self.magnetic)] { for (i, j, k, p) in list { let f = px[*i as usize] * py[*j as usize]; let v = &mut o[*k as usize]; for d in 0..3 { v[off + d] += f * p[d]; } } } o
    }
    fn dot(&self, s: &[[c64; 6]], w: &Wave) -> c64 { s.iter().zip(&self.zs).map(|(s, (z, e))| { let f = w.level(*z, *e); (0..6).map(|d| s[d] * f[d]).sum::<c64>() }).sum() }
    /// Amplitudes of the two polarizations radiated into the wave with horizontal wave vector k: ∫P·E of the wave sent back from there.
    fn radiated(&self, bg: &Scene, k: (f64, f64), along: (f64, f64), up: bool) -> (c64, c64) {
        let s = self.sums(-k.0, -k.1); let back = (-along.0, -along.1); let run = |a, b| self.dot(&s, &Wave::new(bg, (-k.0, -k.1), back, up, a, b)); (-run(ONE, ZERO), run(ZERO, ONE))
    }
}
fn along(kx: f64, ky: f64, sc: &Scene) -> (f64, f64) { let k = kx.hypot(ky); if k > 1e-9 { (kx / k, ky / k) } else { (sc.phi.cos(), sc.phi.sin()) } }

/// Diffraction orders of a periodic structure.
pub fn orders(sc: &Scene, cur: &Currents) -> Outcome {
    let bg = flat(sc); let (e0, k0x, k0y) = incident(sc); let area = sc.px * sc.py * sc.lattice.sin(); let nmax = sc.sup.sqrt().re.max(sc.sub.norm().sqrt().min(5.0)) + k0x.hypot(k0y);
    let (mm, mn) = ((nmax * sc.px / (2.0 * PI)).ceil() as i32 + 1, (nmax * sc.py / (2.0 * PI)).ceil() as i32 + 1); let mut amps = vec![]; let inc = Wave::incident(sc, &bg);
    for n in -mn..=mn { for m in -mm..=mm {
        let g = reciprocal(sc, m, n); let (kx, ky) = (k0x + g.0, k0y + g.1); let k2 = kx * kx + ky * ky; let a = along(kx, ky, sc); let mut out = [[ZERO; 2]; 2];
        for (up, o) in [(true, 0), (false, 1)] { let e = if up { sc.sup } else { sc.sub }; let kz = wave_sqrt(e - k2); if e.re < k2 && e.im < 1e-9 || kz.norm() < 1e-9 { continue; }
            let (s, p) = cur.radiated(&bg, (kx, ky), a, up); let f = I / (kz * (2.0 * area)); let (s, p) = (s * f, p * f); let t = p * kz / e.sqrt() * if up { -1.0 } else { 1.0 }; out[o] = [t * a.0 - s * a.1, t * a.1 + s * a.0]; }
        if m == 0 && n == 0 { let (r, t) = (inc.level(0.0, sc.eps_background(-1e-9)), inc.level(sc.height, sc.sub)); for d in 0..2 { out[0][d] += r[d] - e0[d]; out[1][d] += t[d]; } }
        amps.push((m, n, out[0], out[1]));
    } }
    let mut o = crossed_orders(sc, &amps); let f0 = e0.iter().map(|v| v.norm_sqr()).sum::<f64>() * sc.sup.sqrt().re * sc.theta.cos() * area; // The currents know the heat in the shapes only. In flat layers without absorption that is all of it, which gives a check that does not use the orders.
    if sc.layers.iter().all(|l| l.eps.im < 1e-9) { let heat = cur.absorption / f0; o.absorbed = Some(heat); let gap = o.balance.unwrap_or(heat) - heat; if gap.abs() > 0.02 { o.notes.push(format!("Energy: reflected, transmitted and absorbed light add up to {:.1}%. Refine the calculation.", 100.0 * (1.0 - gap))); } } o
}

/// Cross sections in nm² and the far field of single objects, for incident light with |E| = 1.
pub fn cross_sections(sc: &Scene, cur: &Currents) -> Scattering {
    let bg = flat(sc); let n1 = sc.sup.sqrt().re; let unit = 1.0 / (sc.k0 * sc.k0);
    patterns(sc, cur.extinction / n1 * unit, cur.absorption / n1 * unit, &|th, ph, up| { let n = if up { sc.sup } else { sc.sub }.sqrt().re; let k = n * th.sin(); let a = (ph.cos(), ph.sin()); let (s, p) = cur.radiated(&bg, (k * a.0, k * a.1), a, up); n / n1 * (s.norm_sqr() + p.norm_sqr()) / (16.0 * PI * PI) * unit })
}
/// Collects the far field, given as nm² per steradian at an angle from the vertical and an azimuth, above or below.
pub fn patterns(sc: &Scene, ext: f64, abs: f64, far: &dyn Fn(f64, f64, bool) -> f64) -> Scattering {
    let b = sc.hull().unwrap_or([(0.0, 0.0); 3]); let r = b.iter().map(|b| (b.1 - b.0).powi(2)).sum::<f64>().sqrt() / 2.0;
    let mut sphere = Sphere::default(); let mut total = 0.0; let around = (2 * ((sc.sup.re.max(sc.sub.re).sqrt() * r).ceil() as usize + 5)).clamp(16, 48); sphere.around = around;
    for up in [true, false] {
        let (e, other) = if up { (sc.sup, sc.sub) } else { (sc.sub, sc.sup) }; if e.im > 1e-9 { continue; }
        // The far field has a kink at the critical angle of the denser side.
        let kink = (other.im < 1e-9 && other.re > 0.0 && other.re < e.re * 0.999).then(|| (1.0 - other.re / e.re).sqrt()); let cuts = match kink { Some(c) => vec![0.0, c, 1.0], None => vec![0.0, 1.0] }; let mut rows = vec![];
        for w in cuts.windows(2) { let m = (((around / 2) as f64 * if cuts.len() > 2 { 0.75 } else { 1.0 }).ceil() as usize).max(8); for (x, wt) in gauss(m) { rows.push(((w[0] + (w[1] - w[0]) * (x + 1.0) / 2.0).acos(), wt * (w[1] - w[0]) / 2.0)); } }
        rows.sort_by(|a, b| a.0.total_cmp(&b.0)); if !up { rows.reverse(); }
        for (th, wt) in rows { sphere.polar.push(if up { 180.0 - th * 180.0 / PI } else { th * 180.0 / PI }); for j in 0..around { let v = far(th, 2.0 * PI * j as f64 / around as f64, up); total += v * wt * 2.0 * PI / around as f64; sphere.values.push(v); } }
    }
    let cut = |up: bool| -> Vec<(f64, f64)> { if (if up { sc.sup } else { sc.sub }).im > 1e-9 { return vec![]; } (-44..=44).map(|d| { let t = 2.0 * d as f64; (t, far(t.abs() * PI / 180.0, sc.phi + if d < 0 { PI } else { 0.0 }, up)) }).collect() };
    Scattering { scattering: total, absorption: abs, extinction: ext, up: cut(true), down: cut(false), missing: Some(ext - abs - total), sphere: Some(sphere) }
}
/// Outcome for either kind of structure, with the checks that belong to it.
pub fn finish(sc: &Scene, cur: &Currents, unknowns: usize) -> Outcome {
    let mut o = if sc.kind == Kind::Crossed { orders(sc, cur) } else {
        let s = cross_sections(sc, cur); let mut o = Outcome::default(); let gap = s.missing.unwrap(); let absorbing = sc.sub.im > 1e-9 || sc.layers.iter().any(|l| l.eps.im > 1e-9); let hi = sc.sup.re.max(sc.sub.re); let guides = sc.layers.iter().any(|l| l.eps.re > hi + 1e-9) || sc.sub.re < 0.0 || sc.layers.iter().any(|l| l.eps.re < 0.0);
        let size = sc.hull().map_or(0.0, |b| (b[0].1 - b[0].0) * (b[1].1 - b[1].0)) / (sc.k0 * sc.k0);
        if gap.abs() > (0.03 * s.extinction.abs()).max(1e-6 * size) { o.notes.push(if gap > 0.0 && (absorbing || guides) { format!("{:.0} nm² of the scattered light stays in the flat layers: they guide it or absorb it.", gap) } else { format!("Extinction differs from scattering plus absorption by {:.1}%. Refine the calculation.", 100.0 * gap.abs() / s.extinction.abs()) }); }
        o.scattering = Some(s); o };
    o.unknowns = unknowns; o
}

/// Fills a field picture or a set of sample points from a function that returns all six components on a tensor grid of points.
pub fn picture(sc: &Scene, rq: &FieldRequest, width: f64, depth: f64, fill: impl FnOnce(&mut Tap)) -> Field {
    let k = sc.k0; let xs: Vec<f64> = (0..rq.nx).map(|i| ((i as f64 + 0.5) / rq.nx as f64 - 0.5) * width).collect(); let row = |a: f64, b: f64| -> Vec<f64> { (0..rq.nz).map(|j| a + (b - a) * (j as f64 + 0.5) / rq.nz as f64).collect() };
    let (ys, zs, z0, z1) = match rq.plan { Some(z) => (row(-depth / 2.0, depth / 2.0), vec![z * k], -depth / 2.0, depth / 2.0), None => { let (a, b) = (-rq.above * k, sc.height + rq.below * k); (vec![rq.y * k], row(a, b), a, b) } };
    let mut t = Tap::new(xs, ys, zs); fill(&mut t); let mut data = Vec::with_capacity(2 * t.out.len());
    for v in &t.out { let v = if rq.component < 3 { v[rq.component] } else { c((0..3).map(|d| v[d].norm_sqr()).sum::<f64>().sqrt()) }; data.push(v.re as f32); data.push(v.im as f32); }
    Field { nx: rq.nx, nz: rq.nz, x0: -width / 2.0 / k, x1: width / 2.0 / k, z0: z0 / k, z1: z1 / k, data }
}

/// E on a uniform staggered grid: component d sits half a cell further along its own axis. H follows from its curl.
pub struct Staggered { pub at: [f64; 3], pub h: [f64; 3], pub n: [usize; 3], pub e: Vec<[c64; 3]>, /** Bloch wave numbers of a cell that repeats along x and y. */ pub bloch: Option<(f64, f64)>, /** Cells to leave out at both ends of each axis. */ pub hide: [usize; 3] }
impl Staggered {
    fn value(&self, d: usize, i: [i64; 3]) -> c64 { let mut p = ONE; let mut j = [0usize; 3]; for a in 0..3 { let n = self.n[a] as i64; j[a] = match self.bloch { Some(k) if a < 2 => { let w = i[a].div_euclid(n); if w != 0 { p *= cis([k.0, k.1][a] * self.h[a] * (n * w) as f64); } i[a].rem_euclid(n) } _ => if i[a] < 0 || i[a] >= n { return ZERO } else { i[a] } } as usize; } self.e[(j[2] * self.n[1] + j[1]) * self.n[0] + j[0]][d] * p }
    fn curl(&self, d: usize, i: [i64; 3]) -> c64 { let (a, b) = ((d + 1) % 3, (d + 2) % 3); let up = |x: usize| { let mut j = i; j[x] += 1; j }; (self.value(b, up(a)) - self.value(b, i)) / self.h[a] - (self.value(a, up(b)) - self.value(a, i)) / self.h[b] }
    pub fn sample(&self, r: [f64; 3]) -> [c64; 6] {
        let u: [f64; 3] = std::array::from_fn(|a| (r[a] - self.at[a]) / self.h[a]); if (0..3).any(|a| !(self.bloch.is_some() && a < 2) && (u[a] < self.hide[a] as f64 || u[a] > (self.n[a] - self.hide[a]) as f64 - 1.0)) { return [c(f64::NAN); 6]; }
        let mix = |half: [bool; 3], f: &dyn Fn([i64; 3]) -> c64| { let mut i = [0i64; 3]; let mut t = [0.0; 3]; for a in 0..3 { let v = u[a] - if half[a] { 0.5 } else { 0.0 }; i[a] = v.floor() as i64; t[a] = v - v.floor(); } (0..8).map(|k| { let mut w = 1.0; let mut j = i; for a in 0..3 { if k >> a & 1 > 0 { j[a] += 1; w *= t[a]; } else { w *= 1.0 - t[a]; } } if w == 0.0 { ZERO } else { f(j) * w } }).sum::<c64>() };
        std::array::from_fn(|q| { let d = q % 3; if q < 3 { mix(std::array::from_fn(|a| a == d), &|i| self.value(d, i)) } else { -I * mix(std::array::from_fn(|a| a != d), &|i| self.curl(d, i)) } })
    }
}
