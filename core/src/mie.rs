//! Light scattering by any number of spheres, with or without coatings, in a uniform medium: the superposition T-matrix method.
//!
//! Every sphere scatters outgoing multipoles. The waves that reach a sphere are read off on its surface and expanded again,
//! so no addition theorem is needed. The result is exact up to the number of multipoles.
use crate::{math::*, outcome::*, scene::*, solid::*};
use faer::prelude::*;
use std::f64::consts::PI;

/// Spherical Bessel (and Hankel) functions of order 0..=n with (ρ z)'/ρ.
fn radial(n: usize, z: c64, out: bool) -> Vec<(c64, c64)> {
    let mut f = if out { let e = (I * z).exp() / z; let mut f = vec![-I * e, -e * (ONE + I / z)]; for k in 1..=n { let v = f[k] * ((2 * k + 1) as f64) / z - f[k - 1]; f.push(v); } f }
        else { let m = n + 20 + (z.norm() * 1.4) as usize; let mut f = vec![ZERO; m + 2]; f[m] = c(1e-120); for k in (1..=m).rev() { f[k - 1] = f[k] * ((2 * k + 1) as f64) / z - f[k + 1]; if f[k - 1].norm() > 1e100 { for v in &mut f[k - 1..] { *v *= 1e-120; } } } let (s0, s1) = (z.sin() / z, (z.sin() / z - z.cos()) / z); let q = if s0.norm() > s1.norm() { s0 / f[0] } else { s1 / f[1] }; f.iter().map(|v| v * q).collect() };
    let d: Vec<c64> = (0..=n).map(|k| if k == 0 { f[0] / z - f[1] } else { f[k - 1] - f[k] * k as f64 / z }).collect(); f.truncate(n + 1); f.into_iter().zip(d).collect()
}
/// Normalized Y and its two surface derivatives (∂θ, ∂φ/sinθ) for all orders up to n; index n² − 1 + n + m, starting at n = 1.
fn harmonics(n: usize, ct: f64, ph: f64) -> Vec<[c64; 3]> {
    let st = (1.0 - ct * ct).max(1e-24).sqrt(); let mut o = vec![[ZERO; 3]; n * (n + 2)]; let mut diag = (1.0 / (4.0 * PI)).sqrt();
    for m in 0..=n { if m > 0 { diag *= -((2 * m + 1) as f64 / (2 * m) as f64).sqrt() * st; } let (mut a, mut b) = (0.0, diag); let e = cis(m as f64 * ph);
        for l in m..=n { if l > m { let (l2, m2) = ((l * l) as f64, (m * m) as f64); let q = ((4.0 * l2 - 1.0) / (l2 - m2)).sqrt(); let r = (((l - 1) * (l - 1)) as f64 - m2) / (4.0 * ((l - 1) * (l - 1)) as f64 - 1.0); let v = q * (ct * b - if l - 1 > m { r.sqrt() * a } else { 0.0 }); a = b; b = v; }
            if l == 0 { continue; } let lower = if l > m { a } else { 0.0 }; let dt = (l as f64 * ct * b - (((2 * l + 1) as f64 / (2 * l - 1) as f64) * ((l * l - m * m) as f64)).sqrt() * lower) / st; let (y, t, p) = (e * b, e * dt, I * e * (m as f64 * b / st)); let at = l * l - 1 + l; o[at + m] = [y, t, p]; if m > 0 { let s = if m % 2 == 0 { 1.0 } else { -1.0 }; o[at - m] = [y.conj() * s, t.conj() * s, p.conj() * s]; } } }
    o
}
fn orders_of(n: usize) -> impl Iterator<Item = (usize, usize)> { (1..=n).flat_map(|l| (0..2 * l + 1).map(move |m| (l, l * l - 1 + m))) }
type V3 = [c64; 3];
fn frame(ct: f64, ph: f64) -> [[f64; 3]; 3] { let st = (1.0 - ct * ct).max(0.0).sqrt(); let (s, co) = ph.sin_cos(); [[st * co, st * s, ct], [ct * co, ct * s, -st], [-s, co, 0.0]] }
/// Field of multipoles (magnetic a, electric b) at a point relative to their centre: E and H.
fn field(co: &[(c64, c64)], n: usize, k: c64, r: [f64; 3], out: bool) -> [c64; 6] {
    let d = (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]).sqrt().max(1e-9); let (ct, ph) = ((r[2] / d).clamp(-1.0, 1.0), r[1].atan2(r[0])); let z = radial(n, k * d, out); let y = harmonics(n, ct, ph); let rho = k * d; let (mut e, mut h) = ([ZERO; 3], [ZERO; 3]);
    for (l, i) in orders_of(n) { let (a, b) = co[i]; let [y0, t, p] = y[i]; let (f, g) = z[l]; let q = (l * (l + 1)) as f64;
        // M = z ∇Y × r, N = l(l+1) z/ρ Y r̂ + (ρz)'/ρ r∇Y.
        let m = [ZERO, f * p, -f * t]; let nn = [f / rho * q * y0, g * t, g * p]; for x in 0..3 { e[x] += a * m[x] + b * nn[x]; h[x] += a * nn[x] + b * m[x]; } }
    let f = frame(ct, ph); let mut o = [ZERO; 6]; for x in 0..3 { for v in 0..3 { o[v] += e[x] * f[x][v]; o[3 + v] += -I * k * h[x] * f[x][v]; } } o
}
struct Ball { at: [f64; 3], /** Radius and permittivity of each shell, from the inside out. */ shells: Vec<(f64, c64)> }
/// For one order and type: outgoing amplitude per unit incoming wave, and the amplitudes (regular, outgoing) in every shell.
fn response(b: &Ball, n: usize, k: c64, electric: bool) -> Vec<(c64, Vec<(c64, c64)>)> {
    let pair = |z: (c64, c64), q: c64| if electric { (z.1, z.0 * q) } else { (z.0, z.1 * q) }; // Tangential E and H, which are continuous.
    let zs: Vec<_> = b.shells.iter().enumerate().map(|(i, (r, e))| { let q = e.sqrt(); let next = b.shells.get(i + 1).map_or(k, |s| s.1.sqrt()); [radial(n, q * *r, false), radial(n, q * *r, true), radial(n, next * *r, false), radial(n, next * *r, true)] }).collect();
    (0..=n).map(|l| { if l == 0 { return (ZERO, vec![]); } let mut co = vec![(ONE, ZERO)]; let mut last = (ONE, ZERO);
        for (i, z) in zs.iter().enumerate() { let q = b.shells[i].1.sqrt(); let next = b.shells.get(i + 1).map_or(k, |s| s.1.sqrt()); let (j, h) = (pair(z[0][l], q), pair(z[1][l], q)); let (u, v) = (last.0 * j.0 + last.1 * h.0, last.0 * j.1 + last.1 * h.1); let (j, h) = (pair(z[2][l], next), pair(z[3][l], next)); let d = j.0 * h.1 - j.1 * h.0; last = ((u * h.1 - v * h.0) / d, (j.0 * v - j.1 * u) / d); co.push(last); }
        let s = last.0.inv(); (last.1 * s, co.iter().map(|(a, b)| (a * s, b * s)).collect()) }).collect()
}
/// Regular multipoles of a wave given on a sphere of radius r.
struct Reader { n: usize, pts: Vec<([f64; 3], [[f64; 3]; 3], Vec<[c64; 3]>, f64)>, z: Vec<(c64, c64)>, k: c64, r: f64 }
impl Reader {
    fn new(n: usize, k: c64, r: f64) -> Reader { let m = 2 * n + 3; let pts = gauss(n + 2).into_iter().flat_map(|(ct, w)| (0..m).map(move |j| { let ph = 2.0 * PI * j as f64 / m as f64; let f = frame(ct, ph); (f[0].map(|v| v * r), f, harmonics(n, ct, ph), w * 2.0 * PI / m as f64) })).collect(); Reader { n, pts, z: radial(n, k * r, false), k, r } }
    fn read(&self, f: &dyn Fn([f64; 3]) -> [c64; 6]) -> Vec<(c64, c64)> {
        let mut acc = vec![[ZERO; 6]; self.n * (self.n + 2)]; for (p, fr, y, w) in &self.pts { let v = f(*p); let sph = |o: usize| -> V3 { std::array::from_fn(|x| (0..3).map(|d| v[o + d] * fr[x][d]).sum()) }; let (e, h) = (sph(0), sph(3).map(|v| I * v / self.k)); for (i, [y0, t, p]) in y.iter().enumerate() { let a = &mut acc[i]; for (o, g) in [(0, &e), (3, &h)] { a[o] += y0.conj() * g[0] * *w; a[o + 1] += (t.conj() * g[1] + p.conj() * g[2]) * *w; a[o + 2] += (p.conj() * g[1] - t.conj() * g[2]) * *w; } } }
        let rho = self.k * self.r; let mut o = vec![(ZERO, ZERO); acc.len()]; for (l, i) in orders_of(self.n) { let q = (l * (l + 1)) as f64; let (f, g) = self.z[l]; let a = &acc[i]; let radial = f / rho * q; let norm = c(radial.norm_sqr() + q * (f.norm_sqr() + g.norm_sqr())); let fit = |r: c64, t: c64, m: c64| (r * radial.conj() + t * g.conj() + m * f.conj()) / norm; o[i] = (fit(a[3], a[4], a[2]), fit(a[0], a[1], a[5])); } o
    }
}
fn balls(sc: &Scene) -> Result<(Vec<Ball>, c64), String> {
    let base = sc.sup; sc.homogeneous().then_some(()).ok_or("Multipoles of spheres need the same medium everywhere around them. Use the same material for the layers, the substrate and the surroundings.")?; let mut o: Vec<Ball> = vec![];
    for b in &sc.objects { let q = &b.shape; let r = b.h / 2.0; if q.profile != Profile::Ellipse || q.plan != Plan::Ellipse || (q.wb - b.h).abs() > 1e-6 * b.h || (q.db - b.h).abs() > 1e-6 * b.h || q.skew.abs() > 1e-9 { return Err("This method covers spheres: a round shape with equal width, depth and height.".into()); }
        let at = [q.x, q.y, b.z0 + r]; let gap = |s: &Ball| (0..3).map(|d| (s.at[d] - at[d]).powi(2)).sum::<f64>().sqrt();
        if let Some(s) = o.iter_mut().find(|s| gap(s) < 1e-6 * r) { if r >= s.shells[0].0 { return Err("Put the core after the shell in the list, so that it lies inside.".into()); } s.shells.insert(0, (r, q.eps)); continue; }
        if o.iter().any(|s| gap(s) < (s.shells.last().unwrap().0 + r) * (1.0 - 1e-9)) { return Err("Spheres overlap. They may touch, or share one centre as core and shell.".into()); } o.push(Ball { at, shells: vec![(r, q.eps)] }); }
    if o.is_empty() { return Err("Add at least one sphere.".into()); } Ok((o, base))
}
pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let (list, base) = balls(sc)?; if base.im > 1e-9 { return Err("The medium around the spheres must not absorb.".into()); } let k = base.sqrt(); let bg = flat(sc); let inc = Wave::incident(sc, &bg); let big = list.iter().map(|b| b.shells.last().unwrap().0).fold(0.0, f64::max); let x = (k.re * big).max(0.3); let mut n = (x + 4.05 * x.cbrt() + 2.0).ceil() as usize; let mut notes = vec![];
    // Close spheres couple through high orders.
    if list.len() > 1 { let mut tight = f64::MAX; for i in 0..list.len() { for j in 0..i { let d = (0..3).map(|q| (list[i].at[q] - list[j].at[q]).powi(2)).sum::<f64>().sqrt(); let (a, b) = (list[i].shells.last().unwrap().0, list[j].shells.last().unwrap().0); tight = tight.min((d - a - b) / a.min(b)); } } n += if tight < 0.05 { 10 } else if tight < 0.3 { 5 } else { 2 }; if tight < 0.05 { notes.push("Spheres almost touch, which needs many multipoles. Check the result with another setting.".to_string()); } } n = n.max(set.harmonics.min(40)); let limit = (2600.0 / (2 * list.len()) as f64).sqrt() as usize; if n > limit.max(3) { if list.len() > 1 { n = limit.max(3); notes.push("The number of multipoles was limited to keep the memory small.".into()); } }
    let nm = n * (n + 2); let size = 2 * nm; let resp: Vec<_> = list.iter().map(|b| (response(b, n, k, false), response(b, n, k, true))).collect(); let light = |r: [f64; 3]| -> [c64; 6] { let p = inc.phase(r[0], r[1]); inc.level(r[2], base).map(|v| v * p) }; let add = |a: [f64; 3], b: [f64; 3]| [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    let readers: Vec<Reader> = list.iter().map(|b| Reader::new(n, k, b.shells.last().unwrap().0)).collect(); let drive: Vec<Vec<(c64, c64)>> = list.iter().zip(&readers).map(|(b, r)| r.read(&|p| light(add(p, b.at)))).collect(); let lord: Vec<usize> = orders_of(n).map(|v| v.0).collect();
    // Unknowns: the wave that reaches each sphere. Its own response feeds the others.
    let reach: Vec<Vec<(c64, c64)>> = if list.len() == 1 { drive.clone() } else {
        let total = size * list.len(); let mut m = eye(total);
        for (i, a) in list.iter().enumerate() { for (j, b) in list.iter().enumerate() { if i == j { continue; } let off = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
            // All outgoing multipoles of sphere i on the surface of sphere j at once.
            let r = &readers[j]; let pts: Vec<_> = r.pts.iter().map(|(p, ..)| { let q = add(*p, off); let d = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt(); let (ct, ph) = (q[2] / d, q[1].atan2(q[0])); (radial(n, k * d, true), harmonics(n, ct, ph), frame(ct, ph), k * d) }).collect();
            for s in 0..nm { let l = lord[s]; let vals: Vec<([c64; 3], [c64; 3])> = pts.iter().map(|(z, y, f, rho)| { let [y0, t, p] = y[s]; let (u, g) = z[l]; let mm = [ZERO, u * p, -u * t]; let nn = [u / rho * (l * (l + 1)) as f64 * y0, g * t, g * p]; let cart = |v: [c64; 3]| -> [c64; 3] { std::array::from_fn(|d| (0..3).map(|x| v[x] * f[x][d]).sum()) }; (cart(mm), cart(nn)) }).collect();
                let q = r.read_values(&vals); for (row, (mm, mn)) in q.iter().enumerate() { let (tm, te) = (resp[i].0[l].0, resp[i].1[l].0); // M → (mm, mn), N → (mn, mm).
                    m[(j * size + row, i * size + s)] -= tm * mm; m[(j * size + nm + row, i * size + s)] -= tm * mn; m[(j * size + row, i * size + nm + s)] -= te * mn; m[(j * size + nm + row, i * size + nm + s)] -= te * mm; } } } }
        let mut rhs = vec![]; for d in &drive { rhs.extend(d.iter().map(|v| v.0)); rhs.extend(d.iter().map(|v| v.1)); } let x = to_vec(&m.partial_piv_lu().solve(&col(&rhs))); (0..list.len()).map(|i| (0..nm).map(|s| (x[i * size + s], x[i * size + nm + s])).collect()).collect() };
    let gone: Vec<Vec<(c64, c64)>> = reach.iter().zip(&resp).map(|(r, t)| r.iter().enumerate().map(|(s, (p, q))| (p * t.0[lord[s]].0, q * t.1[lord[s]].0)).collect()).collect(); let kr = k.re; let mut absorbed = 0.0;
    for (r, g) in reach.iter().zip(&gone) { for s in 0..nm { let q = (lord[s] * (lord[s] + 1)) as f64; let f = |a: c64, p: c64| a.norm_sqr() + (a * p.conj()).re; absorbed -= q * (f(g[s].0, r[s].0) + f(g[s].1, r[s].1)); } }
    let far = |u: [f64; 3]| -> [c64; 3] { let (ct, ph) = (u[2].clamp(-1.0, 1.0), u[1].atan2(u[0])); let y = harmonics(n, ct, ph); let f = frame(ct, ph); let mut o = [ZERO; 3]; for (b, g) in list.iter().zip(&gone) { let p = cis(-kr * (u[0] * b.at[0] + u[1] * b.at[1] + u[2] * b.at[2])) / kr; let (mut t, mut q) = (ZERO, ZERO); for s in 0..nm { let l = lord[s]; let w = [ONE, -I, -ONE, I][(l + 1) % 4]; let [_, yt, yp] = y[s]; let (a, b) = g[s]; t += w * (a * yp + I * b * yt); q += w * (-a * yt + I * b * yp); } for d in 0..3 { o[d] += p * (t * f[1][d] + q * f[2][d]); } } o };
    let e0 = inc.level(0.0, base); let (st, ct) = sc.theta.sin_cos(); let fwd = far([st * sc.phi.cos(), st * sc.phi.sin(), ct]); let ext = 4.0 * PI / kr * (0..3).map(|d| e0[d].conj() * fwd[d]).sum::<c64>().im; let unit = 1.0 / (sc.k0 * sc.k0);
    let s = patterns(sc, ext * unit, absorbed.max(0.0) / (kr * kr) * unit, &|th, ph, up| { let (s, co) = th.sin_cos(); far([s * ph.cos(), s * ph.sin(), if up { -co } else { co }]).iter().map(|v| v.norm_sqr()).sum::<f64>() * unit });
    let mut o = Outcome { scattering: Some(s), unknowns: size * list.len(), notes, ..Default::default() }; o.notes.push(format!("Multipoles up to order {n}."));
    let show = |t: &mut Tap| for z in &t.z { for y in &t.y { for x in &t.x { let r = [*x, *y, *z]; let rel = |b: &Ball| [r[0] - b.at[0], r[1] - b.at[1], r[2] - b.at[2]]; let inside = list.iter().position(|b| { let q = rel(b); q.iter().map(|v| v * v).sum::<f64>().sqrt() < b.shells.last().unwrap().0 });
        t.out.push(match inside { Some(i) => { let b = &list[i]; let q = rel(b); let d = q.iter().map(|v| v * v).sum::<f64>().sqrt(); let j = b.shells.iter().position(|s| d < s.0).unwrap(); let pick = |out: bool| -> Vec<(c64, c64)> { (0..nm).map(|s| { let l = lord[s]; let (a, e) = (resp[i].0[l].1[j], resp[i].1[l].1[j]); (reach[i][s].0 * if out { a.1 } else { a.0 }, reach[i][s].1 * if out { e.1 } else { e.0 }) }).collect() }; let kk = b.shells[j].1.sqrt(); let mut v = field(&pick(false), n, kk, q, false); if j > 0 { let w = field(&pick(true), n, kk, q, true); for d in 0..6 { v[d] += w[d]; } } v }
            None => { let mut v = light(r); for (b, g) in list.iter().zip(&gone) { let w = field(g, n, k, rel(b), true); for d in 0..6 { v[d] += w[d]; } } v } }); } } };
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, show)); } if let Some(t) = tap { show(t); } Ok(o)
}
impl Reader {
    /// Expansion of a pure outgoing M wave given with its partner N = curl M / k: amplitudes of M and N waves.
    fn read_values(&self, v: &[([c64; 3], [c64; 3])]) -> Vec<(c64, c64)> { let it = std::cell::Cell::new(0); self.read(&|_| { let i = it.get(); it.set(i + 1); let (m, n) = &v[i]; let f = -I * self.k; [m[0], m[1], m[2], f * n[0], f * n[1], f * n[2]] }) }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn functions_match_tables() {
        // Abramowitz & Stegun, table 10.1: j_2(1), y_1(1).
        let (j, h) = (radial(3, c(1.0), false), radial(3, c(1.0), true)); assert!((j[2].0.re - 0.0620350520113739).abs() < 1e-14, "{:?}", j[2].0); assert!((h[1].0.im + 1.381773290676036).abs() < 1e-13, "{:?}", h[1].0);
        let mut s = vec![0.0; 24]; for (x, w) in gauss(8) { for k in 0..11 { for (s, y) in s.iter_mut().zip(harmonics(4, x, 2.0 * PI * k as f64 / 11.0)) { *s += (y[1].norm_sqr() + y[2].norm_sqr()) * w * 2.0 * PI / 11.0; } } }
        for (l, i) in orders_of(4) { assert!((s[i] - (l * (l + 1)) as f64).abs() < 1e-10, "l {l}: {}", s[i]); }
    }
}
