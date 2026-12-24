//! Resonances of layered devices with a common axis: VCSELs, micropillars and flat cavities.
//! The field is a sum of the TE and TM waves of a wide round cell with absorbing sides, so every uniform layer is solved exactly.
//! Layers with a cylinder couple the waves. A mode is a field that repeats itself after one round trip between the two mirrors.
use crate::{material::Material, math::*, scene::{Kind, Plan, Profile, SceneInput}};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, f64::consts::PI};

#[derive(Deserialize)] #[serde(rename_all = "camelCase")]
pub struct Request { pub scene: SceneInput, /** Material whose gain is raised until the light no longer decays. */ #[serde(default)] pub gain: Option<String>, /** The field turns by m · 2π around the axis. */ #[serde(default = "one")] pub order: usize,
    /** Degree of the polynomials along the radius. */ #[serde(default = "eight")] pub degree: usize, pub from: f64, pub to: f64, #[serde(default = "six")] pub count: usize, /** Points along the radius and the depth of the picture of the best mode. */ #[serde(default)] pub field: Option<(usize, usize)>,
    /** Distance from the widest cylinder to the absorbing side, and the strength of the absorption, in nm. */ #[serde(default = "four")] pub cladding: f64, #[serde(default = "two")] pub absorber: f64, /** Longest element in nm. */ #[serde(default = "fifteen")] pub element: f64 }
fn one() -> usize { 1 } fn eight() -> usize { 8 } fn six() -> usize { 6 } fn four() -> f64 { 4000.0 } fn two() -> f64 { 2000.0 } fn fifteen() -> f64 { 1500.0 }
#[derive(Serialize, Clone, Copy)] pub struct Threshold { pub wavelength: f64, /** Imaginary part of the index. */ pub index: f64, /** Material gain in 1/cm. */ pub gain: f64 }
#[derive(Serialize)] pub struct Mode { pub wavelength: f64, /** Im ω / Re ω */ pub damping: f64, pub q: f64, pub threshold: Option<Threshold> }
#[derive(Serialize)] pub struct Picture { pub nr: usize, pub nz: usize, pub radius: f64, pub height: f64, /** |E|², rows from top to bottom. */ pub values: Vec<f32> }
#[derive(Serialize)] pub struct Reply { pub modes: Vec<Mode>, pub unknowns: usize, pub notes: Vec<String>, pub field: Option<Picture> }

#[derive(Clone)] struct Slab { d: f64, out: String, inner: Option<(String, usize)> }
/// Products of the basis functions on 0..r: the scalar product of the transverse waves, and that of their z part.
struct Part { t: CMat, z: CMat }
struct Cell { n: usize, k: Vec<c64>, parts: Vec<Part>, /** Number of TM waves; the TE waves follow. */ tm: usize, /** Ends of the elements, degree, and the potentials of both kinds of waves at the nodes. */ mesh: Option<(Vec<f64>, usize, CMat, CMat)>, order: usize }

/// Wave number of the wave that travels away. A resonance decays in time, so its waves may grow in space and only their direction tells them apart.
fn onward(z: c64) -> c64 { let r = z.sqrt(); let r = if r.re < 0.0 { -r } else { r }; if r.im < 0.0 && r.re < -r.im { -r } else { r } }
/// Polynomials on one element, u from −1 to 1, with their slopes: the two ends first, then functions that vanish at both ends.
fn shapes(p: usize, u: f64) -> Vec<(f64, f64)> {
    let mut l = vec![1.0, u]; for k in 2..=p { l.push(((2 * k - 1) as f64 * u * l[k - 1] - (k - 1) as f64 * l[k - 2]) / k as f64); }
    let mut o = vec![((1.0 - u) / 2.0, -0.5), ((1.0 + u) / 2.0, 0.5)]; for k in 2..=p { let s = ((2 * k - 1) as f64 / 2.0).sqrt(); o.push(((l[k] - l[k - 2]) / (2 * k - 1) as f64 * s, l[k - 1] * s)); } o
}
impl Cell {
    /// `p` is the degree of the polynomials. Elements meet at the walls of the cylinders, where the radial field jumps.
    fn new(m: usize, p: usize, radii: &[f64], cladding: f64, absorber: f64, length: f64) -> Result<Cell, String> {
        if radii.is_empty() { return Ok(Cell { n: 1, k: vec![ZERO], parts: vec![], tm: 1, mesh: None, order: m }); }
        let mut knots = vec![(0.0, 0usize)]; let mut to = |r: f64, part: usize, h: f64| { let a = knots[knots.len() - 1].0; let n = ((r - a) / h).ceil().max(1.0) as usize; for i in 1..=n { knots.push((a + (r - a) * i as f64 / n as f64, part)); } };
        for (i, r) in radii.iter().enumerate() { to(*r, i, length); } let wall = radii[radii.len() - 1]; to(wall + cladding, radii.len(), length); let side = cladding.min(2.0 * length); to(wall + cladding + side, radii.len() + 1, length);
        let (e, q) = (knots.len() - 1, gauss(p + 4)); let nodes = e * p + 1; let index = |k: usize, i: usize| match i { 0 => k * p, 1 => (k + 1) * p, i => k * p + i - 1 };
        // Values, slopes and weights at every quadrature point; the coordinate turns complex in the absorbing side.
        struct Point { part: usize, r: c64, w: c64, f: Vec<(usize, f64, c64)> } let mut points = vec![];
        for k in 0..e { let (a, h) = (knots[k].0, (knots[k + 1].0 - knots[k].0) / 2.0); let part = knots[k + 1].1; for (u, g) in &q { let x = a + h * (u + 1.0); let s = ((x - wall - cladding) / side).max(0.0); let (r, j) = (c64::new(x, absorber * s.powi(3)), c64::new(1.0, 3.0 * absorber * s * s / side)); points.push(Point { part, r, w: r * j * (h * g), f: shapes(p, *u).into_iter().enumerate().map(|(i, (v, d))| (index(k, i), v, c(d / h) / j)).collect() }); } }
        // Waves of the empty cell: the electric field is the gradient of a potential (TM) or that gradient turned by 90° (TE).
        let waves = |fixed: bool| -> Result<(Vec<c64>, CMat), String> {
            let free: Vec<usize> = (0..nodes).filter(|i| !(*i == 0 && m > 0) && !(*i == nodes - 1 && fixed)).collect(); let mut at = vec![usize::MAX; nodes]; for (i, f) in free.iter().enumerate() { at[*f] = i; } let (mut a, mut b): (CMat, CMat) = (Mat::zeros(free.len(), free.len()), Mat::zeros(free.len(), free.len()));
            for q in &points { let s = (c(m as f64) / q.r).powi(2); for (i, v, d) in &q.f { for (j, u, g) in &q.f { let (i, j) = (at[*i], at[*j]); if i != usize::MAX && j != usize::MAX { a[(i, j)] += q.w * (d * g + s * v * u); b[(i, j)] += q.w * (v * u); } } } }
            let (w, v) = eig(&crate::math::solve(&b, &a))?; let keep: Vec<usize> = (0..w.len()).filter(|j| w[*j].norm() > 1e-12 / (length * length)).collect(); let bv = &b * &v; let scale: Vec<c64> = (0..w.len()).map(|j| (0..w.len()).fold(ZERO, |s, i| s + v[(i, j)] * bv[(i, j)]).sqrt()).collect();
            Ok((keep.iter().map(|j| w[*j].sqrt()).collect(), Mat::from_fn(nodes, keep.len(), |i, j| if at[i] == usize::MAX { ZERO } else { v[(at[i], keep[j])] / scale[keep[j]] })))
        };
        let ((mut k, a), (l, b)) = (waves(true)?, waves(false)?); let (h, n) = (k.len(), k.len() + l.len()); k.extend(l); let (mut parts, mut t, mut z): (Vec<Part>, CMat, CMat) = (vec![], Mat::zeros(n, n), Mat::zeros(h, h));
        for part in 0..radii.len() {
            let own: Vec<&Point> = points.iter().filter(|q| q.part == part).collect(); let mut e: [CMat; 3] = std::array::from_fn(|_| Mat::zeros(own.len(), n));
            for (i, q) in own.iter().enumerate() { for j in 0..n { let (mut v, mut d) = (ZERO, ZERO); for (g, x, y) in &q.f { let s = if j < h { a[(*g, j)] } else { b[(*g, j - h)] }; v += s * *x; d += s * y; } let s = v * m as f64 / (q.r * k[j]); let d = d / k[j]; let o = if j < h { [d, I * s, v] } else { [-I * s, d, ZERO] }; for (e, o) in e.iter_mut().zip(o) { e[(i, j)] = o; } } }
            let left = |f: usize| Mat::from_fn(own.len(), n, |i, j| e[f][(i, j)] * own[i].w * if f < 2 && (f == 0) != (j < h) { -1.0 } else { 1.0 }); t = &t + left(0).transpose() * &e[0] + left(1).transpose() * &e[1]; let zz = left(2).transpose() * &e[2]; z = &z + zz.submatrix(0, 0, h, h); parts.push(Part { t: t.clone(), z: z.clone() });
        }
        Ok(Cell { n, k, parts, tm: h, mesh: Some((knots.iter().map(|k| k.0).collect(), p, a, b)), order: m })
    }
    /// Radial, azimuthal and vertical field of every wave at radius r.
    fn at(&self, r: f64) -> [Vec<c64>; 3] {
        let Some((knots, p, a, b)) = &self.mesh else { return [vec![ONE], vec![ZERO], vec![ZERO]] }; let e = (knots.partition_point(|k| *k <= r).max(1) - 1).min(knots.len() - 2); let h = (knots[e + 1] - knots[e]) / 2.0; let f = shapes(*p, ((r - knots[e]) / h - 1.0).clamp(-1.0, 1.0)); let mut o = [vec![ZERO; self.n], vec![ZERO; self.n], vec![ZERO; self.n]];
        for j in 0..self.n { let tm = j < self.tm; let (mut v, mut d) = (ZERO, ZERO); for (i, (x, y)) in f.iter().enumerate() { let g = match i { 0 => e * p, 1 => (e + 1) * p, i => e * p + i - 1 }; let s = if tm { a[(g, j)] } else { b[(g, j - self.tm)] }; v += s * *x; d += s * (y / h); } let s = v * self.order as f64 / (r * self.k[j]); let d = d / self.k[j]; let w = if tm { [d, I * s, v] } else { [-I * s, d, ZERO] }; for (o, w) in o.iter_mut().zip(w) { o[j] = w; } } o
    }
    fn beta(&self, e: c64, k0: c64) -> Vec<c64> { self.k.iter().map(|k| onward(e * k0 * k0 - k * k)).collect() }
    /// Ratio of the magnetic to the electric part of each wave in a uniform medium.
    fn ratio(&self, e: c64, k0: c64, b: &[c64]) -> Vec<c64> { (0..self.n).map(|i| if i < self.tm { e * k0 / b[i] } else { b[i] / k0 }).collect() }
}
/// Waves of one layer: exp(±iβz), with electric part V and magnetic part ±U. Uniform layers keep V = 1 and a diagonal U.
enum Waves { Plain { b: Vec<c64>, y: Vec<c64> }, Mixed { b: Vec<c64>, v: CMat, u: CMat, /** Vertical electric field for a given D. */ ez: CMat } }
impl Waves {
    fn b(&self) -> &[c64] { match self { Waves::Plain { b, .. } | Waves::Mixed { b, .. } => b } }
    fn v(&self) -> CMat { match self { Waves::Plain { b, .. } => eye(b.len()), Waves::Mixed { v, .. } => v.clone() } }
    fn u(&self) -> CMat { match self { Waves::Plain { y, .. } => diag(y), Waves::Mixed { u, .. } => u.clone() } }
}
/// What lies behind a plane: magnetic = Y · electric. It stays diagonal as long as every layer behind is uniform.
enum Load { Diagonal(Vec<c64>), Full(CMat) }
impl Load { fn full(&self) -> CMat { match self { Load::Diagonal(y) => diag(y), Load::Full(m) => m.clone() } } }
/// Reflection seen from a layer, at its far side.
fn bounce(w: &Waves, y: &Load) -> Load {
    if let (Waves::Plain { y: a, .. }, Load::Diagonal(y)) = (w, y) { return Load::Diagonal(a.iter().zip(y).map(|(a, y)| (a - y) / (a + y)).collect()); }
    let yv = match (w, y) { (Waves::Plain { .. }, y) => y.full(), (Waves::Mixed { v, .. }, Load::Diagonal(y)) => row_scale(y, v), (Waves::Mixed { v, .. }, Load::Full(y)) => y * v }; let u = w.u(); Load::Full(crate::math::solve(&(&u + &yv), &(&u - &yv)))
}
fn through(w: &Waves, d: f64, y: &Load) -> Load {
    let t: Vec<c64> = w.b().iter().map(|b| (I * b * d).exp()).collect();
    match (bounce(w, y), w) { (Load::Diagonal(r), Waves::Plain { y: a, .. }) => Load::Diagonal((0..r.len()).map(|i| { let r = t[i] * r[i] * t[i]; a[i] * (ONE - r) / (ONE + r) }).collect()),
        (r, w) => { let r = Mat::from_fn(t.len(), t.len(), |i, j| t[i] * match &r { Load::Full(m) => m[(i, j)], Load::Diagonal(d) => if i == j { d[i] } else { ZERO } } * t[j]); let one = eye(t.len()); Load::Full(rsolve(&(w.v() * (&one + &r)), &(w.u() * (&one - &r)))) } }
}

struct Device<'a> { cell: Cell, slabs: Vec<Slab>, top: String, bottom: String, at: usize, materials: &'a HashMap<String, Material>, gain: Option<&'a str> }
struct State { waves: Vec<Waves>, which: Vec<usize>, ends: (Waves, Waves) }
impl Device<'_> {
    fn eps(&self, id: &str, wave: f64, kappa: f64) -> Result<c64, String> { let e = self.materials.get(id).ok_or("A material is missing.")?.eps(wave)?; Ok(if Some(id) == self.gain && kappa != 0.0 { c64::new(e.sqrt().re, -kappa).powi(2) } else { e }) }
    /// Materials are known at real wavelengths. A resonance that decays sits a little beside them, and the slope of the permittivity leads there.
    fn mild(&self, id: &str, wave: c64, kappa: f64) -> Result<c64, String> {
        let e = self.eps(id, wave.re, kappa)?; if wave.im == 0.0 { return Ok(e); } let h = wave.re * 1e-4; let slope = match (self.eps(id, wave.re + h, kappa), self.eps(id, wave.re - h, kappa)) { (Ok(a), Ok(b)) => (a - b) / (2.0 * h), (Ok(a), Err(_)) => (a - e) / h, (Err(_), Ok(b)) => (e - b) / h, _ => ZERO }; Ok(e + I * wave.im * slope)
    }
    fn uniform(&self, e: c64, k0: c64) -> Waves { let b = self.cell.beta(e, k0); let y = self.cell.ratio(e, k0, &b); Waves::Plain { b, y } }
    fn state(&self, wave: c64, kappa: f64) -> Result<State, String> {
        let k0 = c(2.0 * PI) / wave; let e = |id: &str| self.mild(id, wave, kappa); let (mut waves, mut which, mut seen): (Vec<Waves>, Vec<usize>, Vec<(&str, Option<&(String, usize)>)>) = (vec![], vec![], vec![]);
        for s in &self.slabs { let key = (s.out.as_str(), s.inner.as_ref()); if let Some(i) = seen.iter().position(|k| *k == key) { which.push(i); continue; } seen.push(key); which.push(waves.len()); let o = e(&s.out)?; waves.push(match &s.inner { None => self.uniform(o, k0), Some((m, r)) => self.mixed(o, e(m)?, *r, k0)? }); }
        Ok(State { waves, which, ends: (self.uniform(e(&self.top)?, k0), self.uniform(e(&self.bottom)?, k0)) })
    }
    fn mixed(&self, o: c64, i: c64, r: usize, k0: c64) -> Result<Waves, String> {
        let (n, h, p) = (self.cell.n, self.cell.tm, &self.cell.parts[r]); let step = |o: c64, i: c64, m: &CMat| Mat::from_fn(m.nrows(), m.nrows(), |a, b| (i - o) * m[(a, b)] + if a == b { o } else { ZERO });
        let e = step(o, i, &p.t); let ez = inv(&step(o, i, &p.z)); let k = &self.cell.k;
        let f = Mat::from_fn(n, n, |a, b| (if a == b { k0 } else { ZERO }) - if a < h && b < h { k[a] * ez[(a, b)] * k[b] / k0 } else { ZERO }); let g = Mat::from_fn(n, n, |a, b| k0 * e[(a, b)] - if a == b && a >= h { k[a] * k[a] / k0 } else { ZERO });
        let (w, v) = eig(&(&f * &g))?; let b: Vec<c64> = w.iter().map(|w| onward(*w)).collect(); let u = &g * &v; let u = Mat::from_fn(n, n, |i, j| u[(i, j)] / b[j]); Ok(Waves::Mixed { b, v, u, ez })
    }
    fn loads(&self, s: &State) -> (Load, Load) {
        let end = |w: &Waves| match w { Waves::Plain { y, .. } => Load::Diagonal(y.clone()), _ => unreachable!() }; let (mut a, mut b) = (end(&s.ends.0), end(&s.ends.1));
        for i in 0..self.at { a = through(&s.waves[s.which[i]], self.slabs[i].d, &a); } for i in (self.at + 1..self.slabs.len()).rev() { b = through(&s.waves[s.which[i]], self.slabs[i].d, &b); } (a, b)
    }
    /// |E|² of a mode from the top to the bottom of all layers, for amplitudes that travel down from the top of the reference layer.
    fn picture(&self, wave: c64, down: &[c64], nr: usize, nz: usize, radius: f64) -> Result<Picture, String> {
        let s = self.state(wave, 0.0)?; let k0 = c(2.0 * PI) / wave; let n = self.cell.n; let height: f64 = self.slabs.iter().map(|s| s.d).sum(); let rows: Vec<[Vec<c64>; 3]> = (0..nr).map(|i| self.cell.at(radius * (i as f64 + 0.5) / nr as f64)).collect(); let mut values = vec![0f32; nr * nz];
        let mut starts = vec![0.0]; for s in &self.slabs { starts.push(starts[starts.len() - 1] + s.d); }
        let end = |w: &Waves| match w { Waves::Plain { y, .. } => Load::Diagonal(y.clone()), _ => unreachable!() };
        // Each half is walked away from the reference layer; `turn` counts depth from below for the upper half.
        let mut walk = |list: Vec<usize>, last: &Waves, upper: bool, first: Option<Vec<c64>>, mut e: Vec<c64>| -> Vec<c64> {
            let mut loads = vec![end(last)]; for i in list.iter().rev() { loads.push(through(&s.waves[s.which[*i]], self.slabs[*i].d, &loads[loads.len() - 1])); } let mut start = first;
            for (step, i) in list.iter().enumerate() {
                let (w, d) = (&s.waves[s.which[*i]], self.slabs[*i].d); let back = bounce(w, &loads[list.len() - 1 - step]).full(); let t: Vec<c64> = w.b().iter().map(|b| (I * b * d).exp()).collect(); let v = w.v(); let u = w.u();
                let a = start.take().unwrap_or_else(|| { let r = Mat::from_fn(n, n, |i, j| t[i] * back[(i, j)] * t[j] + if i == j { ONE } else { ZERO }); to_vec(&crate::math::solve(&(&v * &r), &col(&e))) });
                let ta: Vec<c64> = (0..n).map(|i| t[i] * a[i]).collect(); let up = mul_vec(&back, &ta);
                for iz in 0..nz { let z = height * (iz as f64 + 0.5) / nz as f64; if z < starts[*i] || z >= starts[*i + 1] { continue; } let x = if upper { starts[*i + 1] - z } else { z - starts[*i] }; let (f, g): (Vec<c64>, Vec<c64>) = (0..n).map(|j| ((I * w.b()[j] * x).exp() * a[j], (I * w.b()[j] * (d - x)).exp() * up[j])).unzip();
                    let field = mul_vec(&v, &(0..n).map(|j| f[j] + g[j]).collect::<Vec<_>>()); let h = mul_vec(&u, &(0..n).map(|j| f[j] - g[j]).collect::<Vec<_>>()); let kh: Vec<c64> = (0..self.cell.tm).map(|j| self.cell.k[j] * h[j] / k0).collect(); let ez = match w { Waves::Mixed { ez, .. } => mul_vec(ez, &kh), Waves::Plain { .. } => { let e = self.eps(&self.slabs[*i].out, wave.re, 0.0).unwrap_or(ONE); kh.iter().map(|k| k / e).collect() } };
                    for (ir, r) in rows.iter().enumerate() { let sum = |c: usize, x: &[c64]| x.iter().zip(&r[c]).fold(ZERO, |s, (a, b)| s + a * b).norm_sqr(); values[iz * nr + ir] = (sum(0, &field) + sum(1, &field) + sum(2, &ez)) as f32; } }
                e = mul_vec(&v, &(0..n).map(|j| ta[j] + up[j]).collect::<Vec<_>>());
            } e };
        walk((self.at..self.slabs.len()).collect(), &s.ends.1, false, Some(down.to_vec()), vec![]);
        // The field at the top of the reference layer starts the way up.
        let (_, below) = self.loads(&s); let w = &s.waves[s.which[self.at]]; let t: Vec<c64> = w.b().iter().map(|b| (I * b * self.slabs[self.at].d).exp()).collect(); let back = bounce(w, &below).full(); let up = mul_vec(&back, &(0..n).map(|i| t[i] * down[i]).collect::<Vec<_>>()); let top = mul_vec(&w.v(), &(0..n).map(|i| down[i] + t[i] * up[i]).collect::<Vec<_>>());
        walk((0..self.at).rev().collect(), &s.ends.0, true, None, top); let peak = values.iter().fold(0f32, |a, b| a.max(*b)); for v in values.iter_mut() { *v /= peak; } Ok(Picture { nr, nz, radius, height, values })
    }
    /// One round trip from the top of the reference layer.
    fn trip(&self, wave: c64, kappa: f64) -> Result<(CMat, State), String> {
        let s = self.state(wave, kappa)?; let (a, b) = self.loads(&s); let w = &s.waves[s.which[self.at]]; let full = |l: Load| l.full(); let (ra, rb) = (full(bounce(w, &a)), full(bounce(w, &b))); let t: Vec<c64> = w.b().iter().map(|b| (I * b * self.slabs[self.at].d).exp()).collect(); Ok((&ra * &col_scale(&row_scale(&t, &rb), &t), s))
    }
    /// The eigenvalue that belongs to `like`, or the whole set.
    fn follow(&self, wave: c64, kappa: f64, like: &[c64]) -> Result<(c64, Vec<c64>), String> {
        let (m, _) = self.trip(wave, kappa)?; let (w, v) = eig(&m)?; let same = |j: usize| { let (mut p, mut q) = (ZERO, 0.0); for i in 0..like.len() { p += like[i].conj() * v[(i, j)]; q += v[(i, j)].norm_sqr(); } p.norm() / q.sqrt() };
        let j = (0..w.len()).max_by(|a, b| same(*a).total_cmp(&same(*b))).unwrap(); Ok((w[j], (0..like.len()).map(|i| v[(i, j)]).collect()))
    }
    fn cold(&self, mut z: c64, mut like: Vec<c64>, mut f: c64) -> Result<Option<(c64, Vec<c64>)>, String> {
        let mut last = (z, f.ln()); z += c(z.re * 1e-5);
        for _ in 0..14 { let r = self.follow(z, 0.0, &like)?; f = r.0.ln(); like = r.1; let d = (f - last.1) / (z - last.0); last = (z, f); let step = f / d; if !(step.norm() < 0.05 * z.re) { return Ok(None); } z -= step; if step.norm() < 1e-9 * z.re { return Ok(Some((z, like))); } } Ok(None)
    }
    fn lase(&self, start: c64, mut like: Vec<c64>) -> Result<Option<Threshold>, String> {
        let (mut l, mut g) = (start.re, 0.0);
        for _ in 0..12 { let (f, v) = self.follow(c(l), g, &like)?; like = v; let f = f.ln(); let (h, s) = (l * 1e-6, 1e-4); let a = (self.follow(c(l + h), g, &like)?.0.ln() - f) / h; let b = (self.follow(c(l), g + s, &like)?.0.ln() - f) / s;
            let det = a.re * b.im - a.im * b.re; let (dl, dg) = ((f.re * b.im - f.im * b.re) / det, (a.re * f.im - a.im * f.re) / det); if !(dl.abs() < 0.05 * l && dg.abs() < 2.0) { return Ok(None); } l -= dl; g -= dg; if dl.abs() < 1e-9 * l && dg.abs() < 1e-9 { return Ok(Some(Threshold { wavelength: l, index: -g, gain: 4.0 * PI * g / l * 1e7 })); } } Ok(None)
    }
}

/// Every cylinder must stand upright on one axis.
fn read(s: &SceneInput) -> Result<(Vec<Slab>, Vec<f64>), String> {
    let mut radii: Vec<f64> = vec![]; let mut raw = vec![]; let mut axis: Option<(f64, f64)> = None;
    for l in &s.layers {
        if l.thickness <= 0.0 { continue; } if l.shapes.len() > 1 { return Err("Each layer can hold one cylinder.".into()); }
        let inner = match l.shapes.first() { None => None, Some(q) => {
            let same = |a: f64, b: f64| (a - b).abs() < 1e-6 * a.abs().max(b.abs()).max(1.0); let round = q.plan == Plan::Ellipse && q.profile == Profile::Trapezoid && same(q.width, q.depth) && same(q.width, q.top_width) && same(q.width, q.top_depth) && q.skew == 0.0 && q.height.map_or(true, |h| same(h, l.thickness)) && q.bottom == 0.0;
            if !round || s.kind != Kind::Body { return Err("Modes need upright round cylinders that fill their layers.".into()); } if *axis.get_or_insert((q.x, q.y)) != (q.x, q.y) { return Err("All cylinders must share one axis.".into()); } let r = q.width / 2.0; if !radii.iter().any(|a| same(*a, r)) { radii.push(r); } Some((q.material.clone(), r)) } };
        raw.push((l.thickness, l.material.clone(), inner));
    }
    if raw.is_empty() { return Err("Add at least one layer.".into()); } radii.sort_by(f64::total_cmp); let at = |r: f64| radii.iter().position(|a| (a - r).abs() < 1e-6 * r.max(1.0)).unwrap(); Ok((raw.into_iter().map(|(d, out, i)| Slab { d, out, inner: i.map(|(m, r)| (m, at(r))) }).collect(), radii))
}
/// The round trip starts where the light of a mode is strongest: where a sheet of dipoles would radiate most, straight up and down on the axis.
/// Of the layers with at least half of that light, the one with the longest optical path is taken. The search reaches past the given range, since a narrow device is resonant at a shorter wavelength than its flat layers.
fn start(q: &Request, slabs: &[Slab]) -> Result<usize, String> {
    let find = |id: &str, l: f64| q.scene.materials.get(id).ok_or("A material is missing.".to_string())?.eps(l).map(|e| e.sqrt()); let (n, count) = (slabs.len(), 480); let (from, to) = (q.from * 0.97, q.to * 1.05); let (mut light, mut path) = (vec![0f64; n], vec![0f64; n]);
    for step in 0..=count {
        let l = from + (to - from) * step as f64 / count as f64; let k = 2.0 * PI / l; let all = || Ok::<_, String>((slabs.iter().map(|s| find(s.inner.as_ref().map_or(&s.out, |m| &m.0), l)).collect::<Result<Vec<c64>, String>>()?, (find(&q.scene.superstrate, l)?, find(&q.scene.substrate, l)?)));
        // Measured materials may end just outside the given range.
        let (m, ends) = match all() { Ok(v) => v, Err(e) if l >= q.from && l <= q.to => return Err(e), Err(_) => continue };
        // Reflection at the near face of every layer, seen from inside it.
        let turn = |i: usize| (I * 2.0 * k * m[i] * slabs[i].d).exp(); let join = |a: c64, b: c64, r: c64| { let f = (a - b) / (a + b); (f + r) / (ONE + f * r) }; let (mut up, mut down) = (vec![ZERO; n], vec![ZERO; n]);
        for i in 0..n { up[i] = if i == 0 { join(m[0], ends.0, ZERO) } else { join(m[i], m[i - 1], up[i - 1] * turn(i - 1)) }; } for i in (0..n).rev() { down[i] = if i == n - 1 { join(m[i], ends.1, ZERO) } else { join(m[i], m[i + 1], down[i + 1] * turn(i + 1)) }; }
        for i in 0..n { path[i] = m[i].re * slabs[i].d; for j in 0..5 { let z = slabs[i].d * j as f64 / 4.0; let (a, b) = (up[i] * (I * 2.0 * k * m[i] * z).exp(), down[i] * (I * 2.0 * k * m[i] * (slabs[i].d - z)).exp()); light[i] = light[i].max(((ONE + a) * (ONE + b) / ((ONE - a * b) * m[i])).re); } }
    }
    let most = light.iter().fold(0f64, |a, b| a.max(*b)); let mut best = (0, 0.0); for i in 0..n { if light[i] >= 0.5 * most && path[i] > best.1 * 1.0001 { best = (i, path[i]); } } Ok(best.0)
}
pub fn solve(q: &Request) -> Result<Reply, String> {
    let (slabs, radii) = read(&q.scene)?; let gain = q.gain.as_deref(); if !(q.from > 0.0 && q.to > q.from && q.to < 3.0 * q.from) { return Err("Give a range of wavelengths.".into()); } let mid = (q.from + q.to) / 2.0;
    let at = start(q, &slabs)?;
    let cell = Cell::new(q.order.min(12), q.degree.clamp(3, 14), &radii, q.cladding, q.absorber, q.element)?; let dev = Device { cell, slabs, top: q.scene.superstrate.clone(), bottom: q.scene.substrate.clone(), at, materials: &q.scene.materials, gain };
    let depth: f64 = dev.slabs.iter().map(|s| s.d).sum(); let steps = (((q.to - q.from) / (mid * mid / (40.0 * depth))).ceil() as usize).clamp(2, 24); let mut found: Vec<(c64, Vec<c64>)> = vec![];
    for i in 0..=steps {
        let l = q.from + (q.to - q.from) * i as f64 / steps as f64; let (m, _) = dev.trip(c(l), 0.0)?; let (w, v) = eig(&m)?; let mut best: Vec<usize> = (0..w.len()).filter(|j| w[*j].norm() > 0.6).collect(); best.sort_by(|a, b| w[*b].norm().total_cmp(&w[*a].norm())); let reach = (q.to - q.from) / steps as f64;
        for j in best.into_iter().take(q.count + 2) { let like: Vec<c64> = { let s = (0..w.len()).map(|i| v[(i, j)].norm_sqr()).sum::<f64>().sqrt(); (0..w.len()).map(|i| v[(i, j)] / s).collect() };
            if let Some((z, v)) = dev.cold(c(l), like, w[j])? { if (z.re - l).abs() < reach * 1.5 && z.re >= q.from && z.re <= q.to && !found.iter().any(|f| (f.0 - z).norm() < 1e-7 * l) { found.push((z, v)); } } }
    }
    found.sort_by(|a, b| a.0.im.abs().total_cmp(&b.0.im.abs())); found.truncate(q.count); let mut modes = vec![];
    for (z, v) in &found { let damping = z.im.abs() / z.re; modes.push(Mode { wavelength: z.norm_sqr() / z.re, damping: -damping, q: 0.5 / damping, threshold: if gain.is_some() { dev.lase(*z, v.clone())? } else { None } }); }
    let field = match (q.field, found.first()) { (Some((nr, nz)), Some((z, v))) => Some(dev.picture(*z, v, nr.clamp(4, 200), nz.clamp(4, 1200), radii.last().map_or(1000.0, |r| r + q.cladding.min(r.max(1000.0))))?), _ => None };
    let notes = if modes.is_empty() { vec!["No mode was found in this range. Modes that lose most of their light in one round trip are left out.".into()] } else { vec![] }; Ok(Reply { modes, unknowns: dev.cell.n, notes, field })
}
