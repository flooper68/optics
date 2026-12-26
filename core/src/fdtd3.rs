//! Three-dimensional finite differences in time for one cell of a crossed grating.
//! Complex Bloch fields on a staggered grid, one sheet source, amplitudes at the working frequency.
use crate::{crossed::*, math::*, outcome::*, scene::*, sim::{clock::*, layer::{around_light, memory}, pole::*}, solid::*};
use std::f64::consts::PI;

struct Box3 { n: [usize; 3], h: [f64; 3], z0: f64, np: usize, ks: usize }
type Pick<'a> = &'a dyn Fn(f64, f64, f64) -> c64;
/// Fields on the two monitor planes (Ex, Ey interleaved by plane) and, on request, one vertical slice.
struct Run { planes: [Vec<[c64; 2]>; 2], slice: Vec<[c64; 3]>, all: Vec<[c64; 3]>, steps: usize, settled: bool }

/// Averaged permittivity seen by one field component, from samples in the cell around it. Stays above 1 so that the time steps remain stable.
fn cell(eps: Pick, h: [f64; 3], r: [f64; 3], ax: usize) -> c64 {
    let at = |a: f64, e: f64, f: f64| eps(r[0] + a * h[0], r[1] + e * h[1], r[2] + f * h[2]); let e0 = at(0.0, 0.0, 0.0); let q = 0.49;
    if (0..8).all(|k| at(if k & 1 > 0 { q } else { -q }, if k & 2 > 0 { q } else { -q }, if k & 4 > 0 { q } else { -q }) == e0) { return e0; }
    let m = 5; let (mut e, mut p, mut g) = (ZERO, ZERO, [ZERO; 3]); for r in 0..m * m * m { let u = [r % m, (r / m) % m, r / (m * m)].map(|v| (v as f64 + 0.5) / m as f64 - 0.5); let v = at(u[0], u[1], u[2]); e += v; p += v.inv(); for d in 0..3 { g[d] += v * u[d] / h[d]; } }
    let w = 1.0 / (m * m * m) as f64; let (e, p) = (e * w, p * w); let s: f64 = g.iter().map(|v| v.norm_sqr()).sum(); let n2 = if s > 0.0 { g[ax].norm_sqr() / s } else { 0.0 }; let r = (p * n2 + (1.0 - n2) / e).inv();
    if e.re < 1.0 || p.re <= 0.0 || r.re < 1.0 { e0 } else { r }
}

/// One Bloch cell in time. `planes`, `slice` and `all` hold the sums at the working frequency.
struct Cell3<'a> { b: &'a Box3, dt: f64, ph: [c64; 2], pulse: Pulse, src: Vec<(c64, c64)>, which: [Vec<u16>; 3], tab: Vec<[f64; 4]>, pe: Vec<[f64; 3]>, ph_: Vec<[f64; 3]>, e: [Vec<c64>; 3], h: [Vec<c64>; 3], cur: [Vec<c64>; 3], psi: [Vec<c64>; 4],
    mon: [usize; 2], iy: usize, planes: [Vec<[c64; 2]>; 2], last: [Vec<[c64; 2]>; 2], slice: Vec<[c64; 3]>, all: Vec<[c64; 3]> }
impl March for Cell3<'_> {
    fn dt(&self) -> f64 { self.dt }
    fn step(&mut self, n: usize) -> Result<(), String> {
        let s = self.pulse.at((n as f64 + 0.5) * self.dt); let [ex, ey, ez] = &mut self.e; let [hx, hy, hz] = &mut self.h; let [ca, cb, cc] = &mut self.cur; let [p0, p1, p2, p3] = &mut self.psi; let [wa, wb, wc] = &self.which;
        magnetic(self.b, self.dt, self.ph, &self.ph_, [ex, ey, ez], hx, hy, hz, p0, p1); electric(self.b, self.ph, &self.pe, (&self.src, s), [wa, wb, wc], &self.tab, [hx, hy, hz], ex, ey, ez, ca, cb, cc, p2, p3); Ok(())
    }
}
// The two halves of a step. Every array is an argument of its own: that tells the compiler that they do not overlap, and a step takes a third less time.
#[inline(never)] #[allow(clippy::too_many_arguments)]
fn magnetic(b: &Box3, dt: f64, [phx, phy]: [c64; 2], ph: &[[f64; 3]], [ex, ey, ez]: [&[c64]; 3], hxv: &mut [c64], hyv: &mut [c64], hzv: &mut [c64], p0: &mut [c64], p1: &mut [c64]) {
    let [nx, ny, nz] = b.n; let [hx, hy, hz] = b.h; let ps = nx * ny; let id = |i: usize, j: usize, l: usize| (l * ny + j) * nx + i;
    for l in 0..nz { for j in 0..ny { let (row, up) = (id(0, j, l), l + 1 < nz); for i in 0..nx { let c0 = row + i;
        let (exz, eyz) = if up { (ex[c0 + ps], ey[c0 + ps]) } else { (ZERO, ZERO) }; let ip = |f: &[c64]| if i + 1 < nx { f[c0 + 1] } else { f[row] * phx }; let jp = |f: &[c64]| if j + 1 < ny { f[c0 + nx] } else { f[id(i, 0, l)] * phy };
        let (mut a, mut e) = ((exz - ex[c0]) / hz, (eyz - ey[c0]) / hz); let p = &ph[l]; if p[1] != 0.0 { p0[c0] = p0[c0] * p[0] + a * p[1]; a = a * p[2] + p0[c0]; p1[c0] = p1[c0] * p[0] + e * p[1]; e = e * p[2] + p1[c0]; }
        hxv[c0] -= ((jp(ez) - ez[c0]) / hy - e) * dt; hyv[c0] -= (a - (ip(ez) - ez[c0]) / hx) * dt; hzv[c0] -= ((ip(ey) - ey[c0]) / hx - (jp(ex) - ex[c0]) / hy) * dt; } } }
}
#[inline(never)] #[allow(clippy::too_many_arguments)]
fn electric(b: &Box3, [phx, phy]: [c64; 2], pe: &[[f64; 3]], (src, s): (&[(c64, c64)], c64), [wa, wb, wc]: [&[u16]; 3], tab: &[[f64; 4]], [hxv, hyv, hzv]: [&[c64]; 3], ex: &mut [c64], ey: &mut [c64], ez: &mut [c64], ca: &mut [c64], cb: &mut [c64], cc: &mut [c64], p2: &mut [c64], p3: &mut [c64]) {
    let [nx, ny, nz] = b.n; let [hx, hy, hz] = b.h; let ps = nx * ny; let id = |i: usize, j: usize, l: usize| (l * ny + j) * nx + i;
    for l in 0..nz { for j in 0..ny { let row = id(0, j, l); for i in 0..nx { let c0 = row + i;
        let (hxz, hyz) = if l > 0 { (hxv[c0 - ps], hyv[c0 - ps]) } else { (ZERO, ZERO) }; let im = |f: &[c64]| if i > 0 { f[c0 - 1] } else { f[row + nx - 1] * phx.conj() }; let jm = |f: &[c64]| if j > 0 { f[c0 - nx] } else { f[id(i, ny - 1, l)] * phy.conj() };
        let (mut a, mut e) = ((hxv[c0] - hxz) / hz, (hyv[c0] - hyz) / hz); let p = &pe[l]; if p[1] != 0.0 { p2[c0] = p2[c0] * p[0] + a * p[1]; a = a * p[2] + p2[c0]; p3[c0] = p3[c0] * p[0] + e * p[1]; e = e * p[2] + p3[c0]; }
        let (mut rx, mut ry) = ((hzv[c0] - jm(hzv)) / hy - e, a - (hzv[c0] - im(hzv)) / hx); let rz = (hyv[c0] - im(hyv)) / hx - (hxv[c0] - jm(hxv)) / hy; if l == b.ks { let q = src[j * nx + i]; rx += q.0 * s; ry += q.1 * s; }
        let g = |v: &[u16]| &tab[v[c0] as usize]; advance(&mut ex[c0], ca.get_mut(c0), g(wa), rx); advance(&mut ey[c0], cb.get_mut(c0), g(wb), ry); advance(&mut ez[c0], cc.get_mut(c0), g(wc), rz); } } }
}
impl Pulsed for Cell3<'_> {
    fn gather(&mut self, w: c64) -> f64 {
        let [nx, ny, nz] = self.b.n; let ps = nx * ny; let [ex, ey, ez] = &self.e; let mut loud = 0.0f64;
        for (p, l) in self.planes.iter_mut().zip(self.mon) { for (c0, v) in p.iter_mut().enumerate() { let (a, e) = (ex[l * ps + c0], ey[l * ps + c0]); v[0] += a * w; v[1] += e * w; loud = loud.max(a.norm_sqr() + e.norm_sqr()); } }
        for (c0, v) in self.all.iter_mut().enumerate() { v[0] += ex[c0] * w; v[1] += ey[c0] * w; v[2] += ez[c0] * w; } if !self.slice.is_empty() { for l in 0..nz { for i in 0..nx { let c0 = (l * ny + self.iy) * nx + i; let v = &mut self.slice[l * nx + i]; v[0] += ex[c0] * w; v[1] += ey[c0] * w; v[2] += ez[c0] * w; } } } loud
    }
    fn change(&mut self) -> Option<(f64, f64)> { let (mut ch, mut to) = (0.0, 0.0); for (p, q) in self.planes.iter().zip(&self.last) { for (a, e) in p.iter().zip(q) { for d in 0..2 { ch += (a[d] - e[d]).norm_sqr(); to += a[d].norm_sqr(); } } } self.last = self.planes.clone(); Some((ch, to)) }
}
fn march(b: &Box3, k: (f64, f64), j0: [c64; 2], wp: f64, eps: Pick, mon: [usize; 2], iy: usize, full: bool, budget: f64) -> Run {
    let [nx, ny, nz] = b.n; let [hx, hy, hz] = b.h; let n = nx * ny * nz; let dt = 0.95 / (1.0 / (hx * hx) + 1.0 / (hy * hy) + 1.0 / (hz * hz) + wp / 4.0).sqrt();
    let (phx, phy) = (cis(k.0 * hx * nx as f64), cis(k.1 * hy * ny as f64)); let id = |i: usize, j: usize, l: usize| (l * ny + j) * nx + i;
    let seen = |x: f64, y: f64, z: f64, ax: usize| pole(cell(eps, b.h, [x, y, z], ax));
    let mut table: Vec<[f64; 4]> = vec![]; let mut which = [vec![0u16; n], vec![0u16; n], vec![0u16; n]];
    for l in 0..nz { for j in 0..ny { for i in 0..nx { let p = [(i as f64 - nx as f64 / 2.0) * hx, (j as f64 - ny as f64 / 2.0) * hy, b.z0 + l as f64 * hz];
        for (a, w) in which.iter_mut().enumerate() { let mut q = p; q[a] += b.h[a] / 2.0; let m = seen(q[0], q[1], q[2], a); let t = match table.iter().position(|t| *t == m) { Some(t) => t, None => { table.push(m); table.len() - 1 } }; w[id(i, j, l)] = t.min(65535) as u16; } } } }
    let tab: Vec<[f64; 4]> = table.iter().map(|m| factors(*m, dt)).collect(); let disp = tab.iter().any(|m| m[3] != 0.0);
    let (pe, ph_) = (0..nz).map(|l| (around_light(l as f64, nz, b.np, hz, dt), around_light(l as f64 + 0.5, nz, b.np, hz, dt))).unzip();
    let z = || vec![ZERO; n]; let ps = nx * ny;
    let src: Vec<(c64, c64)> = (0..ps).map(|c0| { let (x, y) = (((c0 % nx) as f64 - nx as f64 / 2.0) * hx, ((c0 / nx) as f64 - ny as f64 / 2.0) * hy); (cis(k.0 * (x + hx / 2.0) + k.1 * y) * j0[0], cis(k.0 * x + k.1 * (y + hy / 2.0)) * j0[1]) }).collect();
    let planes = [vec![[ZERO; 2]; ps], vec![[ZERO; 2]; ps]]; let pulse = Pulse { length: 5.0, middle: 25.0 };
    let mut c = Cell3 { b, dt, ph: [phx, phy], pulse, src, which, tab, pe, ph_, e: [z(), z(), z()], h: [z(), z(), z()], cur: if disp { [z(), z(), z()] } else { [vec![], vec![], vec![]] }, psi: std::array::from_fn(|_| z()), mon, iy, last: planes.clone(), planes, slice: if iy < ny { vec![[ZERO; 3]; nx * nz] } else { vec![] }, all: if full { vec![[ZERO; 3]; n] } else { vec![] } };
    let (steps, settled) = listen(&mut c, &Ending { pulse, gather: 0.35, ask: 50.0, weight: Weight::One, wait: 6.0, quiet: 1e-3, same: 1e-5, needed: 2, fade: 200.0, fades: true, most: (budget / n as f64) as usize, reserve: 1.5, strict: false }).unwrap();
    Run { planes: c.planes, slice: c.slice, all: c.all, steps, settled }
}

/// How far a picture or the sample points reach beyond the layers.
fn wanted(sc: &Scene, rq: Option<&FieldRequest>, tap: Option<&Tap>) -> f64 { let a = rq.filter(|r| r.plan.is_none()).map_or(0.0, |r| r.above.max(r.below) * sc.k0); tap.map_or(a, |t| t.z.iter().fold(a, |m, z| m.max(-z).max(z - sc.height))) }

pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    if sc.kind == Kind::Body { return single(sc, set, rq, tap); }
    if sc.kind != Kind::Crossed { return Err("The 3D time-domain solver needs a structure that is periodic in x and y.".into()); }
    if (sc.lattice - PI / 2.0).abs() > 1e-9 { return Err("The 3D time-domain grid is rectangular, so the lattice angle must be 90°.".into()); }
    let mut pad = set.padding.max(0.2) * 2.0 * PI; let np = 20usize; let mut notes = vec![]; let h0 = 2.0 * PI / (sc.max_index().min(4.0) * set.resolution.max(6.0)); let mut h = h0; { let room = ((420_000.0 * h * h / (sc.px * sc.py) - 2.0 * np as f64) * h - sc.height) / 2.0; pad = pad.max((wanted(sc, rq, tap.as_deref()) + 4.0 * h).min(room)); } let count = |h: f64| (sc.px / h) * (sc.py / h) * ((sc.height + 2.0 * pad) / h + 2.0 * np as f64); while count(h) > 420_000.0 { h *= 1.04; }
    if h > h0 { notes.push(format!("The grid was coarsened to {:.1} nm per cell to limit memory and time.", h / sc.k0)); }
    let nx = (sc.px / h).round().max(4.0) as usize; let ny = (sc.py / h).round().max(4.0) as usize; let nk = (sc.height / h).round().max(1.0); let hz = if sc.height > 0.0 && (sc.height / nk / h - 1.0).abs() < 0.4 { sc.height / nk } else { h };
    let pads = (pad / hz).ceil() as usize; let nz = (sc.height / hz).round() as usize + 2 * (pads + np); let bx = Box3 { n: [nx, ny, nz], h: [sc.px / nx as f64, sc.py / ny as f64, hz], z0: -((pads + np) as f64) * hz, np, ks: np + 1 };
    let (e0, kx, ky) = incident(sc); let ct = sc.theta.cos(); let kt = kx.hypot(ky); let (ux, uy) = if kt > 1e-12 { (kx / kt, ky / kt) } else { (1.0, 0.0) }; let (p, s) = ((e0[0] * ux + e0[1] * uy) / ct, (-e0[0] * uy + e0[1] * ux) * ct); let j0 = [p * ux - s * uy, p * uy + s * ux];
    let pick = |x: f64, y: f64, z: f64| -> c64 { sc.eps_in(x, y, z) };
    let wp = sc.layers.iter().flat_map(|l| l.shapes.iter().map(|s| s.eps).chain([l.eps])).chain([sc.sub]).map(|e| pole(e)[2]).fold(0.0, f64::max); let (jr, jt) = (bx.ks + 2, ((sc.height - bx.z0) / hz).round() as usize + 2); let iy = rq.map_or(ny, |r| (((r.y * sc.k0 / sc.py + 0.5).rem_euclid(1.0)) * ny as f64) as usize % ny);
    let project = |v: &[[c64; 2]], m: i32, n: i32| -> [c64; 2] { let g = reciprocal(sc, m, n); let (a, b) = (kx + g.0, ky + g.1); let mut o = [ZERO; 2]; for (c0, e) in v.iter().enumerate() { let (x, y) = (((c0 % nx) as f64 - nx as f64 / 2.0) * bx.h[0], ((c0 / nx) as f64 - ny as f64 / 2.0) * bx.h[1]); o[0] += e[0] * cis(-a * (x + bx.h[0] / 2.0) - b * y); o[1] += e[1] * cis(-a * x - b * (y + bx.h[1] / 2.0)); } o.map(|v| v / (nx * ny) as f64) };
    // Same grid without the structure: a thin column is enough because the field is a single plane wave.
    let thin = Box3 { n: [1, 1, nz], ..bx }; let empty = march(&thin, (kx, ky), j0, wp, &|_, _, _| sc.sup, [jr, jt], 1, false, 4e7);
    let at = |x: f64, y: f64, v: [c64; 2]| [v[0] * cis(kx * (x + bx.h[0] / 2.0) + ky * y), v[1] * cis(kx * x + ky * (y + bx.h[1] / 2.0))];
    let v = empty.planes[0][0]; let i0 = [v[0] * cis(-kx * (-bx.h[0] / 2.0 + bx.h[0] / 2.0) + ky * bx.h[1] / 2.0), v[1] * cis(kx * bx.h[0] / 2.0)];
    let zr = bx.z0 + jr as f64 * hz; let g0 = wave_sqrt(sc.sup - kt * kt); let amp = (i0[0] * e0[0].conj() + i0[1] * e0[1].conj()) / (e0[0].norm_sqr() + e0[1].norm_sqr()) * (-I * g0 * zr).exp();
    let run = march(&bx, (kx, ky), j0, wp, &pick, [jr, jt], iy, tap.is_some() || rq.is_some_and(|r| r.plan.is_some()), 5e8); if run.planes[1].iter().any(|v| !v[0].re.is_finite()) { return Err("The time-domain calculation became unstable.".into()); }
    let refl: Vec<[c64; 2]> = run.planes[0].iter().enumerate().map(|(c0, e)| { let q = at(((c0 % nx) as f64 - nx as f64 / 2.0) * bx.h[0], ((c0 / nx) as f64 - ny as f64 / 2.0) * bx.h[1], i0); [(e[0] - q[0]) / amp, (e[1] - q[1]) / amp] }).collect(); let zt = bx.z0 + jt as f64 * hz - sc.height; let nmax = sc.sup.sqrt().re.max(sc.sub.norm().sqrt().min(5.0)) + kt; let (mm, mn) = ((nmax * sc.px / (2.0 * PI)).ceil() as i32, (nmax * sc.py / (2.0 * PI)).ceil() as i32); let mut amps = vec![];
    for n in -mn..=mn { for m in -mm..=mm { let g = reciprocal(sc, m, n); let k2 = (kx + g.0).powi(2) + (ky + g.1).powi(2); // Both waves are taken back to the surface where they leave. Those that die out in a transparent medium carry no power and stay as they are.
        let back = |e: c64, z: f64| { let q = wave_sqrt(e - k2); if e.im > 1e-9 || q.im == 0.0 { (-I * q * z).exp() } else { ONE } }; let (up, down) = (back(sc.sup, -zr), back(sc.sub, zt));
        amps.push((m, n, project(&refl, m, n).map(|v| v * up), project(&run.planes[1], m, n).map(|v| v / amp * down))); } }
    let mut o = crossed_orders(sc, &amps); o.unknowns = 6 * nx * ny * nz; o.notes.extend(notes); o.notes.push(format!("{} time steps.", run.steps)); if sc.curved_metal() { o.notes.push("Curved metal surfaces are steps on this grid, so they converge slowly. Finite elements follow them better.".into()); } if !run.settled { o.notes.push("The amplitudes had not settled when the step limit was reached.".into()); }
    if !run.all.is_empty() {
        let own = Staggered { at: [-sc.px / 2.0, -sc.py / 2.0, bx.z0], h: bx.h, n: bx.n, e: run.all.iter().map(|v| v.map(|v| v / amp)).collect(), bloch: Some((kx, ky)), hide: [0, 0, np + 2] }; let fill = |t: &mut Tap| for z in &t.z { for y in &t.y { for x in &t.x { t.out.push(own.sample([*x, *y, *z])); } } };
        if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, fill)); } if let Some(t) = tap { fill(t); } return Ok(o);
    }
    if let Some(rq) = rq { o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| { let l = ((z - bx.z0) / hz).round(); for (b, x) in buf.iter_mut().zip(xs) { *b = if l < np as f64 || l >= (nz - np) as f64 { c(f64::NAN) } else { let i = (((x / sc.px + 0.5) * nx as f64) as usize).min(nx - 1); let v = run.slice[l as usize * nx + i].map(|v| v / amp); if rq.component < 3 { v[rq.component] } else { c(v.iter().map(|v| v.norm_sqr()).sum::<f64>().sqrt()) } }; } })); } Ok(o)
}

/// A cell in which the shapes change the medium.
struct Spot { d: usize, i: usize, r: [f64; 3], de: c64, e0: c64, base: c64, /** Index of the exact boundary treatment. */ exact: Option<usize> }
/// Absorbing layer of one axis: place, memory kept, share of the slope that enters.
type Wall = Vec<(usize, f32, f32)>;
/// Scattered field around single objects in time, in short numbers.
struct Alone { n: [usize; 3], hs: [f64; 3], dt: f64, pulse: Pulse, we: Vec<Wall>, wh: Vec<Wall>, pe: Vec<Vec<f32>>, ph: Vec<Vec<f32>>, e: [Vec<f32>; 3], m: [Vec<f32>; 3], cur: [Vec<f32>; 3], disp: bool, list: Vec<Spot>, exact: Vec<(usize, Vec<(usize, usize, f64)>)>, spot_of: std::collections::HashMap<(usize, usize), usize>, which: [Vec<u16>; 3], tab: Vec<[f32; 4]>, /** The medium of whole rows. */ rows: [Vec<Option<u16>>; 3],
    /** Sums at the working frequency: field in the changed cells, curl on the outlines, and the field everywhere. */ spec: Vec<c64>, flow: Vec<c64>, all: Vec<[c64; 3]>, kept: Vec<f32>, /** Area of the pulse. */ sum: f64 }
impl March for Alone {
    fn dt(&self) -> f64 { self.dt }
    fn step(&mut self, k: usize) -> Result<(), String> {
        let n = self.n; let [nx, ny, nz] = n; let id = |i: usize, j: usize, l: usize| (l * ny + j) * nx + i; let step = [1usize, nx, nx * ny]; let dt = self.dt; let dtf = dt as f32; let inv = self.hs.map(|h| (1.0 / h) as f32); let disp = self.disp; let mut buf = vec![0.0f32; nx];
        let Alone { we, wh, pe, ph, e, m, cur, list, exact, spot_of, which, tab, rows, flow, kept, .. } = self; let list = &*list;
        // One row of a curl. Returns false on the walls of the box.
        let row = |f: &[Vec<f32>; 3], d: usize, j: usize, l: usize, up: bool, o: &mut [f32]| -> bool { let (a, b) = ((d + 1) % 3, (d + 2) % 3); for x in [a, b] { let i = [1, j, l][x]; if x > 0 && (if up { i + 1 >= n[x] } else { i == 0 }) { return false; } } let (s, t) = if d == 0 { (0, nx) } else if up { (0, nx - 1) } else { (1, nx) }; o[0] = 0.0; o[nx - 1] = 0.0; let q = id(0, j, l); let (sa, sb) = if up { (0, 0) } else { (step[a], step[b]) }; let (ta, tb) = if up { (step[a], step[b]) } else { (0, 0) };
            let (b1, b0, a1, a0) = (&f[b][q + s + ta..q + t + ta], &f[b][q + s - sa..q + t - sa], &f[a][q + s + tb..q + t + tb], &f[a][q + s - sb..q + t - sb]); let (ra, rb) = (inv[a], inv[b]); for ((((o, b1), b0), a1), a0) in o[s..t].iter_mut().zip(b1).zip(b0).zip(a1).zip(a0) { *o = (b1 - b0) * ra - (a1 - a0) * rb; } true };
        // Memory terms of the absorbing walls.
        let walls = |out: &mut [Vec<f32>; 3], f: &[Vec<f32>; 3], up: bool, w: &Vec<Wall>, psi: &mut Vec<Vec<f32>>, gain: &dyn Fn(usize, usize) -> f32| for a in 0..3 { let (u, v) = ((a + 1) % 3, (a + 2) % 3); let (lo, hi) = if u < v { (u, v) } else { (v, u) }; for (s, (src, dst, sign)) in [(v, u, -1.0f32), (u, v, 1.0)].into_iter().enumerate() { let p = &mut psi[2 * a + s]; let mut x = 0; for (i, q, r) in &w[a] { if if up { i + 1 >= n[a] } else { *i == 0 } { x += n[lo] * n[hi]; continue; } let r = r * inv[a]; let (sp, sm) = if up { (step[a], 0) } else { (0, step[a]) }; for jh in 0..n[hi] { let g0 = i * step[a] + jh * step[hi]; for jl in 0..n[lo] { let g = g0 + jl * step[lo]; let d = f[src][g + sp] - f[src][g - sm]; let v = p[x] * q + d * r; p[x] = if v.abs() < 1e-25 { 0.0 } else { v }; out[dst][g] += sign * v * gain(dst, g); x += 1; } } } } };
        for d in 0..3 { for l in 0..nz { for j in 0..ny { if row(e, d, j, l, true, &mut buf) { let q = id(0, j, l); for (m, c) in m[d][q..q + nx].iter_mut().zip(&buf) { *m -= c * dtf; } } } } } walls(m, e, true, wh, ph, &|_, _| -dtf);
        let t = (k as f64 + 0.5) * dt; let g = self.pulse.size(t); self.sum += g * dt; let w = cis(-t) * g; let drive = |s: &Spot| -> f64 { (-I * s.base * s.e0 * w).re }; let curl = |d: usize, i: usize| -> f32 { let (a, b) = ((d + 1) % 3, (d + 2) % 3); (m[b][i] - m[b][i - step[a]]) * inv[a] - (m[a][i] - m[a][i - step[b]]) * inv[b] };
        // Cells on outlines take their share from the neighbours before anything changes.
        for ((s, links), v) in exact.iter().zip(&mut *kept) { let _ = s; *v = links.iter().map(|(d, i, f)| { let s = &list[spot_of[&(*d, *i)]]; (curl(*d, *i) + drive(s) as f32) * *f as f32 }).sum::<f32>() * dtf; }
        let turn = cis(t) * (2.0 * dt); for ((s, _), f) in exact.iter().zip(&mut *flow) { let s = &list[*s]; *f += turn * curl(s.d, s.i) as f64; }
        for d in 0..3 { for l in 0..nz { for j in 0..ny { if !row(m, d, j, l, false, &mut buf) { continue; } let q = id(0, j, l); let e = &mut e[d][q..q + nx]; match rows[d][l * ny + j] { Some(w) => { let t = tab[w as usize]; if t[3] != 0.0 { for ((e, r), q) in e.iter_mut().zip(&buf).zip(&mut cur[d][q..q + nx]) { *q = *q * t[2] + *e * t[3]; *e = *e * t[0] + (r - *q) * t[1]; } } else { for (e, r) in e.iter_mut().zip(&buf) { *e = *e * t[0] + r * t[1]; } } }
            None => { let w = &which[d][q..q + nx]; if disp { for (((e, r), w), q) in e.iter_mut().zip(&buf).zip(w).zip(&mut cur[d][q..q + nx]) { let t = &tab[*w as usize]; let mut r = *r; if t[3] != 0.0 { *q = *q * t[2] + *e * t[3]; r -= *q; } *e = *e * t[0] + r * t[1]; } } else { for ((e, r), w) in e.iter_mut().zip(&buf).zip(w) { let t = &tab[*w as usize]; *e = *e * t[0] + r * t[1]; } } } } } } }
        walls(e, m, false, we, pe, &|d, g| tab[which[d][g] as usize][1]);
        if g > 1e-14 { for s in list { e[s.d][s.i] += (I * s.de * s.e0 * w).re as f32 * tab[which[s.d][s.i] as usize][1]; } } for ((s, _), v) in exact.iter().zip(&*kept) { let s = &list[*s]; e[s.d][s.i] += v; }
        Ok(())
    }
}
impl Pulsed for Alone {
    fn gather(&mut self, w: c64) -> f64 { let mut loud = 0.0f64; for (v, s) in self.spec.iter_mut().zip(&self.list) { let x = self.e[s.d][s.i] as f64; *v += w * x; loud = loud.max(x.abs()); } for (i, a) in self.all.iter_mut().enumerate() { for d in 0..3 { a[d] += w * self.e[d][i] as f64; } } loud }
}

/// Single objects: the scattered field starts from the currents that the undisturbed light drives in the shapes, and absorbing layers close all sides.
fn single(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let hull = sc.hull().ok_or("Add at least one shape.")?; let half = [sc.px / 2.0, sc.py / 2.0]; if (0..2).any(|d| hull[d].0 < -half[d] * 0.97 || hull[d].1 > half[d] * 0.97) { return Err("The shapes reach the edge of the window. Widen the window.".into()); }
    let np = 10usize; let mut notes = vec![]; let h0 = 2.0 * PI / (sc.max_index().min(4.0) * set.resolution.max(6.0)); let mut h = h0; let need = 0.22 * 2.0 * PI; let pad = (set.padding.max(0.22) * 2.0 * PI).max(wanted(sc, rq, tap.as_deref()) + 2.0 * h); let mut share = 1.0; let budget = 420_000.0;
    // The box covers the window if there is room, otherwise less of it, and only then does the grid become coarser.
    let sides = |s: f64| -> [(f64, f64); 3] { std::array::from_fn(|d| if d == 2 { (-need - (pad - need) * s, sc.height + need + (pad - need) * s) } else { let least = [hull[d].0 - need, hull[d].1 + need]; (least[0] + (-half[d] - least[0]).min(0.0) * s, least[1] + (half[d] - least[1]).max(0.0) * s) }) }; let count = |s: f64, h: f64| sides(s).iter().map(|b| (b.1 - b.0) / h + 2.0 * np as f64).product::<f64>();
    while count(share, h) > budget && share > 0.0 { share = if share < 0.06 { 0.0 } else { share - 0.05 }; } while count(share, h) > budget { h *= 1.03; } if h > h0 * 1.001 { notes.push(format!("The grid was coarsened to {:.1} nm per cell to limit memory and time.", h / sc.k0)); }
    let hz = if sc.height > 0.0 { sc.height / (sc.height / h).round().max(1.0) } else { h }; let hz = if (hz / h - 1.0).abs() < 0.3 { hz } else { h }; let hs = [h, h, hz]; let b = sides(share); let mid = [(hull[0].0 + hull[0].1) / 2.0, (hull[1].0 + hull[1].1) / 2.0, 0.0]; let mut at = [0.0; 3]; let mut n = [0usize; 3]; for d in 0..3 { let lo = ((mid[d] - b[d].0) / hs[d]).ceil() as usize + np; let hi = ((b[d].1 - mid[d]) / hs[d]).ceil() as usize + np; at[d] = mid[d] - lo as f64 * hs[d]; n[d] = lo + hi + 1; }
    let [nx, ny, nz] = n; let total = nx * ny * nz; let id = |i: usize, j: usize, l: usize| (l * ny + j) * nx + i; let bg = flat(sc); let inc = Wave::incident(sc, &bg); let pick = |x: f64, y: f64, z: f64| sc.eps_in(x, y, z); let base = |_: f64, _: f64, z: f64| sc.eps_background(z); let vol = h * h * hz;
    // Media by cell and component, and the cells in which the shapes change them.
    let mut media: Vec<c64> = vec![]; let mut which: [Vec<u16>; 3] = std::array::from_fn(|_| vec![0u16; total]); let mut list: Vec<Spot> = vec![]; let mut index = |e: c64| -> u16 { match media.iter().rposition(|m| *m == e) { Some(i) => i as u16, None => { media.push(e); (media.len() - 1).min(65535) as u16 } } };
    let near = |r: &[f64; 3]| (0..3).all(|d| r[d] > hull[d].0 - hs[d] && r[d] < hull[d].1 + hs[d]); let sharp = sc.objects.iter().map(|o| o.shape.eps).chain(sc.layers.iter().map(|l| l.eps)).chain([sc.sub]).all(|e| e.re >= 1.0 && e.im == 0.0); let mut spot_of: std::collections::HashMap<(usize, usize), usize> = Default::default();
    for l in 0..nz { for d in 0..3 { let z = at[2] + hz * (l as f64 + if d == 2 { 0.5 } else { 0.0 }); let e0 = cell(&base, hs, [0.0, 0.0, z], d); let k0 = index(e0); let level = inc.level(z, sc.eps_background(z)); for j in 0..ny { for i in 0..nx { let mut r = [at[0] + h * i as f64, at[1] + h * j as f64, z]; if d < 2 { r[d] += h / 2.0; } let mut k = k0; if near(&r) { let e = cell(&pick, hs, r, d); if (e - e0).norm() > 1e-12 { k = index(e); spot_of.insert((d, id(i, j, l)), list.len()); list.push(Spot { d, i: id(i, j, l), r, de: e - e0, e0: level[d] * inc.phase(r[0], r[1]), base: e0, exact: None }); } } which[d][id(i, j, l)] = k; } } } }
    // Lossless shapes: the inverse permittivity of a cell on an outline is a full tensor. Components meet at the grid nodes, with equal shares, which keeps the steps stable.
    let mut exact: Vec<(usize, Vec<(usize, usize, f64)>)> = vec![]; if sharp { let mut links: std::collections::BTreeMap<usize, Vec<(usize, usize, f64)>> = Default::default();
        for l in 1..nz - 1 { for j in 1..ny - 1 { for i in 1..nx - 1 { let r = [at[0] + h * i as f64, at[1] + h * j as f64, at[2] + hz * l as f64]; if !near(&r) { continue; } let half = [h / 2.0, h / 2.0, hz / 2.0]; let v = inverse(&pick, std::array::from_fn(|a| r[a] - half[a]), std::array::from_fn(|a| r[a] + half[a])); let g = id(i, j, l);
            for (a, b, m) in [(0, 1, v[0]), (0, 2, v[1]), (1, 2, v[2])] { if m.abs() < 1e-9 { continue; } for p in [g, g - step3(a, nx, ny)] { for q in [g, g - step3(b, nx, ny)] { if let (Some(x), Some(y)) = (spot_of.get(&(a, p)), spot_of.get(&(b, q))) { links.entry(*x).or_default().push((b, q, m * 0.25)); links.entry(*y).or_default().push((a, p, m * 0.25)); } } } } } } }
        for (s, l) in links { list[s].exact = Some(exact.len()); exact.push((s, l)); } }
    let models: Vec<[f64; 4]> = media.iter().map(|e| pole(*e)).collect(); let wp = models.iter().map(|m| m[2]).fold(0.0, f64::max); let dt = if exact.is_empty() { 0.95 } else { 0.85 } / (2.0 / (h * h) + 1.0 / (hz * hz) + wp / 4.0).sqrt();
    let tab: Vec<[f32; 4]> = models.iter().map(|m| factors(*m, dt).map(|v| v as f32)).collect(); let disp = tab.iter().any(|m| m[3] != 0.0);
    let rows: [Vec<Option<u16>>; 3] = std::array::from_fn(|d| which[d].chunks(nx).map(|r| r.iter().all(|v| *v == r[0]).then_some(r[0])).collect());
    // Absorbing layers: only the extra term of the stretched derivative is kept, and only near the walls.
    let wall = |n: usize, h: f64, shift: f64| -> Wall { let d = np as f64 * h; (0..n).filter_map(|i| { let u = i as f64 + shift; let t = (np as f64 - u).max(u - (n - 1 - np) as f64) / np as f64; (t > 0.0).then(|| { let m = memory(28.0 / d * t.min(1.0).powi(3), 1.0, 0.08, dt); (i, m[0] as f32, m[1] as f32) }) }).collect() };
    let walls_at = |shift: f64| -> Vec<Wall> { (0..3).map(|a| wall(n[a], hs[a], shift)).collect() }; let (we, wh) = (walls_at(0.0), walls_at(0.5)); let zero = || vec![0.0f32; total]; let make = |w: &Vec<Wall>| -> Vec<Vec<f32>> { (0..6).map(|k| vec![0.0; w[k / 2].len() * total / n[k / 2]]).collect() };
    let full = tap.is_some() || rq.is_some(); let pulse = Pulse { length: 4.7, middle: 20.0 };
    let mut alone = Alone { n, hs, dt, pulse, pe: make(&we), ph: make(&wh), we, wh, e: [zero(), zero(), zero()], m: [zero(), zero(), zero()], cur: if disp { [zero(), zero(), zero()] } else { [vec![], vec![], vec![]] }, spec: vec![ZERO; list.len()], flow: vec![ZERO; exact.len()], kept: vec![0.0; exact.len()], all: if full { vec![[ZERO; 3]; total] } else { vec![] }, sum: 0.0, disp, list, exact, spot_of, which, tab, rows };
    let (k, settled) = listen(&mut alone, &Ending { pulse, gather: 0.5, ask: 12.0, weight: Weight::Time, wait: 5.0, quiet: 2e-4, same: 0.0, needed: 1, fade: 40.0, fades: false, most: (5e8 / total as f64) as usize, reserve: 0.0, strict: false })?; let Alone { list, spec, flow, all, sum: pulse, .. } = alone;
    if spec.iter().any(|v| !v.re.is_finite()) { return Err("The time-domain calculation became unstable.".into()); } let mut out = Currents::default();
    for (s, v) in spec.iter().zip(&list) { let t = s / pulse + v.e0; // On outlines the displacement follows from the curl of H.
        let p = match v.exact { Some(x) => I * flow[x] / pulse + v.base * v.e0 - v.base * t, None => t * v.de } * vol; let mut m = [ZERO; 3]; m[v.d] = p; out.add(v.r, sc.eps_background(v.r[2]), m); out.absorption += if v.exact.is_some() { 0.0 } else { (t.conj() * p).im }; out.extinction += (v.e0.conj() * p).im; }
    let mut o = finish(sc, &out, 6 * total); o.notes.extend(notes); o.notes.push(format!("{k} time steps.")); if sc.curved_metal() { o.notes.push("Curved metal surfaces are steps on this grid, so they converge slowly. Finite elements follow them better.".into()); } if !settled { o.notes.push("The fields had not died out when the step limit was reached.".into()); }
    if full { let own = Staggered { at, h: hs, n, e: all.into_iter().map(|v| v.map(|v| v / pulse)).collect(), bloch: None, hide: [np + 1; 3] }; let fill = |t: &mut Tap| for z in &t.z { let l = inc.level(*z, sc.eps_background(*z)); for y in &t.y { for x in &t.x { let mut v = own.sample([*x, *y, *z]); let p = inc.phase(*x, *y); for q in 0..6 { v[q] += l[q] * p; } t.out.push(v); } } }; if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, fill)); } if let Some(t) = tap { fill(t); } } Ok(o)
}
fn step3(a: usize, nx: usize, ny: usize) -> usize { [1, nx, nx * ny][a] }
/// Coupling of the components (xy, xz, yz) in the inverse permittivity of a cell.
fn inverse(at: Pick, lo: [f64; 3], hi: [f64; 3]) -> [f64; 3] { let e = crate::elements::average(at, lo, hi); if e[3].norm() + e[4].norm() + e[5].norm() < 1e-12 { return [0.0; 3]; } // e = a(I − nn) + h nn, so its inverse couples with the same direction.
    let m = [[e[0].re, e[3].re, e[4].re], [e[3].re, e[1].re, e[5].re], [e[4].re, e[5].re, e[2].re]]; let co = |a: usize, b: usize, c: usize, d: usize| m[a][b] * m[c][d]; let det = m[0][0] * (co(1, 1, 2, 2) - co(1, 2, 2, 1)) - m[0][1] * (co(1, 0, 2, 2) - co(1, 2, 2, 0)) + m[0][2] * (co(1, 0, 2, 1) - co(1, 1, 2, 0)); [(m[0][2] * m[2][1] - m[0][1] * m[2][2]) / det, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / det] }
