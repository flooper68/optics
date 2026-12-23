//! Three-dimensional finite differences in time for one cell of a crossed grating.
//! Complex Bloch fields on a staggered grid, one sheet source, amplitudes at the working frequency.
use crate::{crossed::*, grid::time_model, math::*, outcome::*, scene::*};
use std::f64::consts::PI;

struct Box3 { n: [usize; 3], h: [f64; 3], z0: f64, np: usize, ks: usize }
type Pick<'a> = &'a dyn Fn(f64, f64, f64) -> c64;
/// Fields on the two monitor planes (Ex, Ey interleaved by plane) and, on request, one vertical slice.
struct Run { planes: [Vec<[c64; 2]>; 2], slice: Vec<[c64; 3]>, steps: usize, settled: bool }

fn march(b: &Box3, k: (f64, f64), j0: [c64; 2], wp: f64, eps: Pick, mon: [usize; 2], iy: usize, budget: f64) -> Run {
    let [nx, ny, nz] = b.n; let [hx, hy, hz] = b.h; let n = nx * ny * nz; let dt = 0.95 / (1.0 / (hx * hx) + 1.0 / (hy * hy) + 1.0 / (hz * hz) + wp / 4.0).sqrt();
    let (phx, phy) = (cis(k.0 * hx * nx as f64), cis(k.1 * hy * ny as f64)); let id = |i: usize, j: usize, l: usize| (l * ny + j) * nx + i;
    let coef = |m: [f64; 4]| { let d = m[0] / dt + m[1] / 2.0; let q = 1.0 + m[3] * dt / 2.0; [(m[0] / dt - m[1] / 2.0) / d, 1.0 / d, (1.0 - m[3] * dt / 2.0) / q, m[2] * dt / q] };
    // Averaged permittivity seen by one field component, from samples in the cell around it.
    let seen = |x: f64, y: f64, z: f64, ax: usize| -> [f64; 4] {
        let at = |a: f64, e: f64, f: f64| eps(x + a * hx, y + e * hy, z + f * hz); let e0 = at(0.0, 0.0, 0.0); let q = 0.49;
        if (0..8).all(|k| at(if k & 1 > 0 { q } else { -q }, if k & 2 > 0 { q } else { -q }, if k & 4 > 0 { q } else { -q }) == e0) { return time_model(e0); }
        let m = 5; let (mut e, mut p, mut g) = (ZERO, ZERO, [ZERO; 3]); for r in 0..m * m * m { let u = [r % m, (r / m) % m, r / (m * m)].map(|v| (v as f64 + 0.5) / m as f64 - 0.5); let v = at(u[0], u[1], u[2]); e += v; p += v.inv(); for d in 0..3 { g[d] += v * u[d] / b.h[d]; } }
        let w = 1.0 / (m * m * m) as f64; let (e, p) = (e * w, p * w); let s: f64 = g.iter().map(|v| v.norm_sqr()).sum(); let n2 = if s > 0.0 { g[ax].norm_sqr() / s } else { 0.0 }; let r = (p * n2 + (1.0 - n2) / e).inv();
        if e.re < 1.0 || p.re <= 0.0 || r.re < 1.0 { time_model(e0) } else { time_model(r) }
    };
    let mut table: Vec<[f64; 4]> = vec![]; let mut which = [vec![0u16; n], vec![0u16; n], vec![0u16; n]];
    for l in 0..nz { for j in 0..ny { for i in 0..nx { let p = [(i as f64 - nx as f64 / 2.0) * hx, (j as f64 - ny as f64 / 2.0) * hy, b.z0 + l as f64 * hz];
        for (a, w) in which.iter_mut().enumerate() { let mut q = p; q[a] += b.h[a] / 2.0; let m = seen(q[0], q[1], q[2], a); let t = match table.iter().position(|t| *t == m) { Some(t) => t, None => { table.push(m); table.len() - 1 } }; w[id(i, j, l)] = t.min(65535) as u16; } } } }
    let tab: Vec<[f64; 4]> = table.iter().map(|m| coef(*m)).collect(); let disp = tab.iter().any(|m| m[3] != 0.0);
    let d = b.np as f64 * hz; let pml = |k: f64| { let t = (((b.np as f64 - k).max(k - (nz - b.np) as f64)) * hz / d).max(0.0).powi(3); let (s, kp, a) = (32.0 / d * t, 1.0 + 4.0 * t, 0.1); let q = (-(s / kp + a) * dt).exp(); [q, if s > 0.0 { s / (s + kp * a) / kp * (q - 1.0) } else { 0.0 }, 1.0 / kp] };
    let (pe, ph): (Vec<[f64; 3]>, Vec<[f64; 3]>) = (0..nz).map(|l| (pml(l as f64), pml(l as f64 + 0.5))).unzip();
    let z = || vec![ZERO; n]; let (mut ex, mut ey, mut ez, mut hxv, mut hyv, mut hzv) = (z(), z(), z(), z(), z(), z()); let mut cur = if disp { [z(), z(), z()] } else { [vec![], vec![], vec![]] };
    let ps = nx * ny; let mut psi: [Vec<c64>; 4] = std::array::from_fn(|_| vec![ZERO; ps * nz]);
    let src: Vec<(c64, c64)> = (0..ps).map(|c0| { let (x, y) = (((c0 % nx) as f64 - nx as f64 / 2.0) * hx, ((c0 / nx) as f64 - ny as f64 / 2.0) * hy); (cis(k.0 * (x + hx / 2.0) + k.1 * y) * j0[0], cis(k.0 * x + k.1 * (y + hy / 2.0)) * j0[1]) }).collect();
    let mut planes = [vec![[ZERO; 2]; ps], vec![[ZERO; 2]; ps]]; let mut slice = if iy < ny { vec![[ZERO; 3]; nx * nz] } else { vec![] }; let mut last = planes.clone();
    let (tau, t0, fade) = (5.0, 25.0, 200.0); let every = ((0.35 / dt) as usize).max(1); let check = ((50.0 / dt) as usize).max(1); let max = (budget / n as f64) as usize; let (mut end, mut calm, mut step, mut peak, mut recent) = (f64::INFINITY, 0, 0usize, 0.0f64, 0.0f64);
    let upd = |f: &mut c64, cu: Option<&mut c64>, m: &[f64; 4], r: c64| { let mut r = r; if let Some(q) = cu { *q = *q * m[2] + *f * m[3]; r -= *q; } *f = *f * m[0] + r * m[1]; };
    loop {
        for l in 0..nz { for j in 0..ny { let (row, up) = (id(0, j, l), l + 1 < nz); for i in 0..nx { let c0 = row + i;
            let (exz, eyz) = if up { (ex[c0 + ps], ey[c0 + ps]) } else { (ZERO, ZERO) }; let ip = |f: &[c64]| if i + 1 < nx { f[c0 + 1] } else { f[row] * phx }; let jp = |f: &[c64]| if j + 1 < ny { f[c0 + nx] } else { f[id(i, 0, l)] * phy };
            let (mut a, mut e) = ((exz - ex[c0]) / hz, (eyz - ey[c0]) / hz); let p = &ph[l]; if p[1] != 0.0 { psi[0][c0] = psi[0][c0] * p[0] + a * p[1]; a = a * p[2] + psi[0][c0]; psi[1][c0] = psi[1][c0] * p[0] + e * p[1]; e = e * p[2] + psi[1][c0]; }
            hxv[c0] -= ((jp(&ez) - ez[c0]) / hy - e) * dt; hyv[c0] -= (a - (ip(&ez) - ez[c0]) / hx) * dt; hzv[c0] -= ((ip(&ey) - ey[c0]) / hx - (jp(&ex) - ex[c0]) / hy) * dt; } } }
        let t = (step as f64 + 0.5) * dt; let s = cis(-(t - t0)) * (-0.5 * ((t - t0) / tau).powi(2)).exp();
        for l in 0..nz { for j in 0..ny { let row = id(0, j, l); for i in 0..nx { let c0 = row + i;
            let (hxz, hyz) = if l > 0 { (hxv[c0 - ps], hyv[c0 - ps]) } else { (ZERO, ZERO) }; let im = |f: &[c64]| if i > 0 { f[c0 - 1] } else { f[row + nx - 1] * phx.conj() }; let jm = |f: &[c64]| if j > 0 { f[c0 - nx] } else { f[id(i, ny - 1, l)] * phy.conj() };
            let (mut a, mut e) = ((hxv[c0] - hxz) / hz, (hyv[c0] - hyz) / hz); let p = &pe[l]; if p[1] != 0.0 { psi[2][c0] = psi[2][c0] * p[0] + a * p[1]; a = a * p[2] + psi[2][c0]; psi[3][c0] = psi[3][c0] * p[0] + e * p[1]; e = e * p[2] + psi[3][c0]; }
            let (mut rx, mut ry) = ((hzv[c0] - jm(&hzv)) / hy - e, a - (hzv[c0] - im(&hzv)) / hx); let rz = (hyv[c0] - im(&hyv)) / hx - (hxv[c0] - jm(&hxv)) / hy; if l == b.ks { let q = src[j * nx + i]; rx += q.0 * s; ry += q.1 * s; }
            let [ca, cb, cc] = &mut cur; let g = |v: &Vec<u16>| &tab[v[c0] as usize]; upd(&mut ex[c0], ca.get_mut(c0), g(&which[0]), rx); upd(&mut ey[c0], cb.get_mut(c0), g(&which[1]), ry); upd(&mut ez[c0], cc.get_mut(c0), g(&which[2]), rz); } } }
        step += 1; let now = step as f64 * dt;
        if step % every == 0 { let w = cis(now) * if now < end { 1.0 } else { (0.5 + 0.5 * (PI * (now - end) / fade).cos()).max(0.0) }; for (p, l) in planes.iter_mut().zip(mon) { for (c0, v) in p.iter_mut().enumerate() { let (a, e) = (ex[l * ps + c0], ey[l * ps + c0]); v[0] += a * w; v[1] += e * w; recent = recent.max(a.norm_sqr() + e.norm_sqr()); } } if !slice.is_empty() { for l in 0..nz { for i in 0..nx { let c0 = id(i, iy, l); let v = &mut slice[l * nx + i]; v[0] += ex[c0] * w; v[1] += ey[c0] * w; v[2] += ez[c0] * w; } } } }
        if now > end + fade { break; }
        if step % check == 0 && end.is_infinite() { peak = peak.max(recent); let (mut ch, mut to) = (0.0, 0.0); for (p, q) in planes.iter().zip(&last) { for (a, e) in p.iter().zip(q) { for d in 0..2 { ch += (a[d] - e[d]).norm_sqr(); to += a[d].norm_sqr(); } } } last = planes.clone();
            calm = if now > t0 + 6.0 * tau && recent < 1e-3 * peak && ch < 1e-5 * to { calm + 1 } else { 0 }; if calm >= 2 || now > max as f64 * dt - 1.5 * fade { end = now; } recent = 0.0; }
    }
    Run { planes, slice, steps: step, settled: calm >= 2 }
}

pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    if sc.kind != Kind::Crossed { return Err("The 3D time-domain solver needs a structure that is periodic in x and y.".into()); }
    if (sc.lattice - PI / 2.0).abs() > 1e-9 { return Err("The 3D time-domain grid is rectangular, so the lattice angle must be 90°.".into()); }
    let pad = set.padding.max(0.2) * 2.0 * PI; let np = 20usize; let mut notes = vec![]; let h0 = 2.0 * PI / (sc.max_index().min(4.0) * set.resolution.max(6.0)); let mut h = h0; let count = |h: f64| (sc.px / h) * (sc.py / h) * ((sc.height + 2.0 * pad) / h + 2.0 * np as f64); while count(h) > 420_000.0 { h *= 1.04; }
    if h > h0 { notes.push(format!("The grid was coarsened to {:.1} nm per cell to limit memory and time.", h / sc.k0)); }
    let nx = (sc.px / h).round().max(4.0) as usize; let ny = (sc.py / h).round().max(4.0) as usize; let nk = (sc.height / h).round().max(1.0); let hz = if sc.height > 0.0 && (sc.height / nk / h - 1.0).abs() < 0.4 { sc.height / nk } else { h };
    let pads = (pad / hz).ceil() as usize; let nz = (sc.height / hz).round() as usize + 2 * (pads + np); let bx = Box3 { n: [nx, ny, nz], h: [sc.px / nx as f64, sc.py / ny as f64, hz], z0: -((pads + np) as f64) * hz, np, ks: np + 1 };
    let (e0, kx, ky) = incident(sc); let ct = sc.theta.cos(); let kt = kx.hypot(ky); let (ux, uy) = if kt > 1e-12 { (kx / kt, ky / kt) } else { (1.0, 0.0) }; let (p, s) = ((e0[0] * ux + e0[1] * uy) / ct, (-e0[0] * uy + e0[1] * ux) * ct); let j0 = [p * ux - s * uy, p * uy + s * ux];
    let cuts = |z: f64| -> c64 { sc.eps_background(z) }; let pick = |x: f64, y: f64, z: f64| -> c64 { let Some(l) = sc.layer_at(z) else { return cuts(z) }; if l.shapes.is_empty() { l.eps } else { let q = (z - l.z0) / l.h; let mut e = l.eps; for s in &l.shapes { let (cx, w, d) = s.plan_at(q); if w <= 0.0 || d <= 0.0 { continue; } let (mut u, mut v) = (x - cx, y - s.y); u -= (u / sc.px).round() * sc.px; v -= (v / sc.py).round() * sc.py; let (u, v) = ((2.0 * u / w).abs(), (2.0 * v / d).abs()); if match s.plan { Plan::Rectangle => u < 1.0 && v < 1.0, Plan::Ellipse => u * u + v * v < 1.0, Plan::Diamond => u + v < 1.0 } { e = s.eps; } } e } };
    let wp = sc.layers.iter().flat_map(|l| l.shapes.iter().map(|s| s.eps).chain([l.eps])).chain([sc.sub]).map(|e| time_model(e)[2]).fold(0.0, f64::max); let (jr, jt) = (bx.ks + 2, ((sc.height - bx.z0) / hz).round() as usize + 2); let iy = rq.map_or(ny, |r| (((r.y * sc.k0 / sc.py + 0.5).rem_euclid(1.0)) * ny as f64) as usize % ny);
    let project = |v: &[[c64; 2]], m: i32, n: i32| -> [c64; 2] { let g = reciprocal(sc, m, n); let (a, b) = (kx + g.0, ky + g.1); let mut o = [ZERO; 2]; for (c0, e) in v.iter().enumerate() { let (x, y) = (((c0 % nx) as f64 - nx as f64 / 2.0) * bx.h[0], ((c0 / nx) as f64 - ny as f64 / 2.0) * bx.h[1]); o[0] += e[0] * cis(-a * (x + bx.h[0] / 2.0) - b * y); o[1] += e[1] * cis(-a * x - b * (y + bx.h[1] / 2.0)); } o.map(|v| v / (nx * ny) as f64) };
    // Same grid without the structure: a thin column is enough because the field is a single plane wave.
    let thin = Box3 { n: [1, 1, nz], ..bx }; let empty = march(&thin, (kx, ky), j0, wp, &|_, _, _| sc.sup, [jr, jt], 1, 4e7);
    let at = |x: f64, y: f64, v: [c64; 2]| [v[0] * cis(kx * (x + bx.h[0] / 2.0) + ky * y), v[1] * cis(kx * x + ky * (y + bx.h[1] / 2.0))];
    let v = empty.planes[0][0]; let i0 = [v[0] * cis(-kx * (-bx.h[0] / 2.0 + bx.h[0] / 2.0) + ky * bx.h[1] / 2.0), v[1] * cis(kx * bx.h[0] / 2.0)];
    let zr = bx.z0 + jr as f64 * hz; let g0 = wave_sqrt(sc.sup - kt * kt); let amp = (i0[0] * e0[0].conj() + i0[1] * e0[1].conj()) / (e0[0].norm_sqr() + e0[1].norm_sqr()) * (-I * g0 * zr).exp();
    let run = march(&bx, (kx, ky), j0, wp, &pick, [jr, jt], iy, 5e8); if run.planes[1].iter().any(|v| !v[0].re.is_finite()) { return Err("The time-domain calculation became unstable.".into()); }
    let refl: Vec<[c64; 2]> = run.planes[0].iter().enumerate().map(|(c0, e)| { let q = at(((c0 % nx) as f64 - nx as f64 / 2.0) * bx.h[0], ((c0 / nx) as f64 - ny as f64 / 2.0) * bx.h[1], i0); [(e[0] - q[0]) / amp, (e[1] - q[1]) / amp] }).collect(); let zt = bx.z0 + jt as f64 * hz - sc.height; let nmax = sc.sup.sqrt().re.max(sc.sub.norm().sqrt().min(5.0)) + kt; let (mm, mn) = ((nmax * sc.px / (2.0 * PI)).ceil() as i32, (nmax * sc.py / (2.0 * PI)).ceil() as i32); let mut amps = vec![];
    for n in -mn..=mn { for m in -mm..=mm { let g = reciprocal(sc, m, n); let k2 = (kx + g.0).powi(2) + (ky + g.1).powi(2); let r = project(&refl, m, n); let mut t = project(&run.planes[1], m, n).map(|v| v / amp); if sc.sub.im > 1e-9 { let f = (-I * wave_sqrt(sc.sub - k2) * zt).exp(); t = t.map(|v| v * f); } amps.push((m, n, r, t)); } }
    let mut o = crossed_orders(sc, &amps); o.unknowns = 6 * nx * ny * nz; o.notes.extend(notes); o.notes.push(format!("{} time steps.", run.steps)); if !run.settled { o.notes.push("The amplitudes had not settled when the step limit was reached.".into()); }
    if let Some(rq) = rq { o.field = Some(field_map(sc, rq, sc.px, |z, xs, buf| { let l = ((z - bx.z0) / hz).round(); for (b, x) in buf.iter_mut().zip(xs) { *b = if l < np as f64 || l >= (nz - np) as f64 { c(f64::NAN) } else { let i = (((x / sc.px + 0.5) * nx as f64) as usize).min(nx - 1); let v = run.slice[l as usize * nx + i].map(|v| v / amp); if rq.component < 3 { v[rq.component] } else { c(v.iter().map(|v| v.norm_sqr()).sum::<f64>().sqrt()) } }; } })); } Ok(o)
}
