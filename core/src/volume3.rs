//! Volume integral equation for single objects in uniform surroundings, on a cubic grid.
//!
//! The field of the currents is a convolution, so every solver step costs a few fast Fourier transforms. The Green's function is cut off at a
//! distance larger than the object (Vico, Greengard and Ferrando), which makes its spectrum smooth and exact: no correction of the
//! polarizability is needed, as it is for point dipoles.
use crate::{elements::average, math::*, outcome::*, scene::*, solid::*, tensor::gmres};
use std::f64::consts::PI;

/// Fourier transform of one length whose factors are 2, 3 and 5.
pub struct Fft { n: usize, w: Vec<c64>, order: Vec<usize>, radix: Vec<usize> }
impl Fft {
    pub fn fit(n: usize) -> usize { (n.max(2)..).find(|n| { let mut n = *n; for p in [2, 3, 5] { while n % p == 0 { n /= p; } } n == 1 }).unwrap() }
    pub fn new(n: usize) -> Fft { let mut radix = vec![]; let mut m = n; for p in [5, 3, 4, 2] { while m % p == 0 { radix.push(p); m /= p; } } // Position of every input after the digits are reversed.
        let mut order = vec![0usize]; for p in radix.iter().rev() { let l = order.len(); let step = n / (l * p); let _ = step; let old = order; order = (0..*p).flat_map(|r| old.iter().map(move |o| o * p + r).collect::<Vec<_>>()).collect(); let _ = l; } Fft { n, w: (0..n).map(|k| cis(-2.0 * PI * k as f64 / n as f64)).collect(), order, radix } }
    /// `buf` is scratch space of the same length. The inverse is not scaled.
    pub fn run(&self, v: &mut [c64], buf: &mut [c64], back: bool) {
        let n = self.n; for (b, o) in buf.iter_mut().zip(&self.order) { *b = if back { v[*o].conj() } else { v[*o] }; } let mut l = 1; // Butterflies of growing length l·p; the last radix acts first.
        for &p in self.radix.iter().rev() { let m = l * p; let s = n / m; for start in (0..n).step_by(m) { for k in 0..l { let mut t = [ZERO; 5]; for (r, t) in t.iter_mut().enumerate().take(p) { *t = buf[start + r * l + k] * self.w[r * k * s]; }
            match p { 2 => { buf[start + k] = t[0] + t[1]; buf[start + l + k] = t[0] - t[1]; } 4 => { let (a, b, c0, d) = (t[0] + t[2], t[0] - t[2], t[1] + t[3], t[1] - t[3]); let d = c64::new(d.im, -d.re); buf[start + k] = a + c0; buf[start + l + k] = b + d; buf[start + 2 * l + k] = a - c0; buf[start + 3 * l + k] = b - d; }
                _ => for q in 0..p { let mut s0 = t[0]; for (r, t) in t.iter().enumerate().take(p).skip(1) { s0 += t * self.w[(r * q % p) * (n / p)]; } buf[start + q * l + k] = s0; } } } } l = m; }
        for (v, b) in v.iter_mut().zip(buf.iter()) { *v = if back { b.conj() } else { *b }; }
    }
}
/// Transforms along all three axes. Lines that are known to be empty (forward) or not needed (backward) are skipped: only `keep` cells per axis are used.
struct Cube { n: [usize; 3], keep: [usize; 3], f: [Fft; 3] }
impl Cube {
    fn new(n: [usize; 3], keep: [usize; 3]) -> Cube { Cube { n, keep, f: n.map(Fft::new) } }
    fn run(&self, v: &mut [c64], back: bool) {
        let [nx, ny, nz] = self.n; let [_, ky, kz] = self.keep; let mut buf = vec![ZERO; nx.max(ny).max(nz)]; let mut line = vec![ZERO; ny.max(nz) * 8]; let axes: [usize; 3] = if back { [2, 1, 0] } else { [0, 1, 2] };
        for a in axes { match a {
            0 => for l in 0..kz { for j in 0..ky { let s = (l * ny + j) * nx; self.f[0].run(&mut v[s..s + nx], &mut buf[..nx], back); } },
            // Eight neighbouring lines are copied together, which is kinder to the cache.
            _ => { let (n, step, outer, ostep) = if a == 1 { (ny, nx, kz, nx * ny) } else { (nz, nx * ny, ny, nx) }; for o in 0..outer { for i0 in (0..nx).step_by(8) { let m = 8.min(nx - i0); for k in 0..n { let s = o * ostep + k * step + i0; for q in 0..m { line[q * n + k] = v[s + q]; } } for q in 0..m { self.f[a].run(&mut line[q * n..(q + 1) * n], &mut buf[..n], back); } for k in 0..n { let s = o * ostep + k * step + i0; for q in 0..m { v[s + q] = line[q * n + k]; } } } } } } }
    }
}
const PAIR: [(usize, usize); 6] = [(0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2)];
/// Spectrum of the operator that turns moments into the scattered field, for boxes of n cells, on grids of 2n cells: six parts for E, or three for H.
fn kernel(n: [usize; 3], h: f64, eb: f64, magnetic: bool) -> (Cube, Vec<Vec<c64>>) {
    let reach = n.iter().map(|n| (*n as f64).powi(2)).sum::<f64>().sqrt() * 1.01 * h; let k = eb.sqrt(); let big: [usize; 3] = std::array::from_fn(|a| Fft::fit(n[a] + (reach / h).ceil() as usize + 1)); let two: [usize; 3] = std::array::from_fn(|a| Fft::fit(2 * n[a])); let (from, to) = (Cube::new(big, big), Cube::new(two, two));
    let freq = |i: usize, a: usize| { let m = if 2 * i <= big[a] { i as f64 } else { i as f64 - big[a] as f64 }; 2.0 * PI * m / (big[a] as f64 * h) }; let phase = (I * k * reach).exp(); let vol = h * h * h; let count = big.iter().product::<usize>() as f64;
    let spec = |q2: f64| -> c64 { let s = q2.sqrt(); let d = q2 - eb; if d.abs() < 1e-7 { let l = reach; return I * l / (2.0 * k) + (ONE - (I * 2.0 * k * l).exp()) * (1.0 / (4.0 * k * k)); } let sinc = if s < 1e-9 { reach } else { (s * reach).sin() / s }; (ONE - phase * (c((s * reach).cos()) - I * k * sinc)) / d };
    let own = [(0, 0), (1, 1), (2, 2)]; let list = if magnetic { &own[..] } else { &PAIR[..] }.iter().map(|(a, b)| { let mut v = vec![ZERO; big.iter().product()]; for l in 0..big[2] { for j in 0..big[1] { for i in 0..big[0] { let q = [freq(i, 0), freq(j, 1), freq(l, 2)]; let half = [2 * i == big[0], 2 * j == big[1], 2 * l == big[2]]; let q2 = q[0] * q[0] + q[1] * q[1] + q[2] * q[2]; let f = if magnetic { if half[*a] { 0.0 } else { q[*a] } } else if a == b { 1.0 - q[*a] * q[*a] / eb } else if half[*a] || half[*b] { 0.0 } else { -q[*a] * q[*b] / eb }; v[(l * big[1] + j) * big[0] + i] = spec(q2) * f; } } }
        from.run(&mut v, true); let mut w = vec![ZERO; two.iter().product()]; let put = |i: usize, a: usize| -> Option<usize> { if i < n[a] { Some(i) } else if i > two[a] - n[a] { Some(big[a] - (two[a] - i)) } else { None } };
        for l in 0..two[2] { for j in 0..two[1] { for i in 0..two[0] { if let (Some(x), Some(y), Some(z)) = (put(i, 0), put(j, 1), put(l, 2)) { w[(l * two[1] + j) * two[0] + i] = v[(z * big[1] + y) * big[0] + x] / (count * vol); } } } } to.run(&mut w, false); let s = 1.0 / two.iter().product::<usize>() as f64; for w in &mut w { *w *= s; } w }).collect();
    (Cube::new(two, n), list)
}
/// Field of the moments p. With the three parts for H this is the cross product of the wave vector and the vector potential, so H never sees the jumps of E.
fn convolve(cube: &Cube, g: &[Vec<c64>], p: &[c64], n: [usize; 3]) -> Vec<c64> {
    let m = n[0] * n[1] * n[2]; let two = cube.n; let mut s: Vec<Vec<c64>> = (0..3).map(|d| { let mut v = vec![ZERO; two.iter().product()]; for l in 0..n[2] { for j in 0..n[1] { let (a, b) = ((l * n[1] + j) * n[0] + d * m, (l * two[1] + j) * two[0]); v[b..b + n[0]].copy_from_slice(&p[a..a + n[0]]); } } cube.run(&mut v, false); v }).collect();
    let [a, b, c0] = &mut s[..] else { unreachable!() }; for i in 0..a.len() { let (x, y, z) = (a[i], b[i], c0[i]); if g.len() == 3 { a[i] = g[1][i] * z - g[2][i] * y; b[i] = g[2][i] * x - g[0][i] * z; c0[i] = g[0][i] * y - g[1][i] * x; continue; } a[i] = g[0][i] * x + g[3][i] * y + g[4][i] * z; b[i] = g[3][i] * x + g[1][i] * y + g[5][i] * z; c0[i] = g[4][i] * x + g[5][i] * y + g[2][i] * z; }
    let mut o = vec![ZERO; 3 * m]; for (d, v) in s.iter_mut().enumerate() { cube.run(v, true); for l in 0..n[2] { for j in 0..n[1] { let (a, b) = ((l * n[1] + j) * n[0] + d * m, (l * two[1] + j) * two[0]); o[a..a + n[0]].copy_from_slice(&v[b..b + n[0]]); } } } o
}
pub fn uniform_surroundings(sc: &Scene) -> Result<f64, String> { let same = |e: c64| (e - sc.sup).norm() < 1e-9; if sc.sup.im.abs() > 1e-9 || sc.layers.iter().any(|l| !same(l.eps)) || !same(sc.sub) { return Err("This method needs the same transparent material all around the object. Set the layers and the substrate to the material of the superstrate.".into()); } Ok(sc.sup.re) }

pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let eb = uniform_surroundings(sc)?; let hull = sc.hull().ok_or("Add at least one shape.")?; let mut notes = vec![]; let size: [f64; 3] = std::array::from_fn(|d| hull[d].1 - hull[d].0); let mut h = 2.0 * PI / (sc.max_index().min(6.0) * set.resolution.max(5.0)); let small = size.iter().copied().fold(f64::MAX, f64::min); h = h.min(small / 4.0);
    let count = |h: f64| size.map(|s| (s / h).ceil() as usize + 1); let h0 = h; while count(h).iter().product::<usize>() > 45_000 { h *= 1.03; } if h > h0 * 1.001 { notes.push(format!("The cells were enlarged to {:.1} nm to limit memory and time.", h / sc.k0)); }
    let n = count(h); let m = n[0] * n[1] * n[2]; let start: [f64; 3] = std::array::from_fn(|d| (hull[d].0 + hull[d].1) / 2.0 - h * (n[d] as f64 - 1.0) / 2.0); let at = |i: usize| -> [f64; 3] { [start[0] + h * (i % n[0]) as f64, start[1] + h * (i / n[0] % n[1]) as f64, start[2] + h * (i / (n[0] * n[1])) as f64] };
    // Contrast of each cell: a full tensor on the surface of a shape.
    let eps = |x: f64, y: f64, z: f64| sc.eps_in(x, y, z); let vol = h * h * h; let chi: Vec<[c64; 6]> = (0..m).map(|i| { let r = at(i); let e = average(&eps, r.map(|v| v - h / 2.0), r.map(|v| v + h / 2.0)); [e[0] - eb, e[1] - eb, e[2] - eb, e[3], e[4], e[5]] }).collect(); let used: Vec<usize> = (0..m).filter(|i| chi[*i].iter().any(|v| v.norm() > 1e-12)).collect(); let k = used.len(); if k == 0 { return Err("Add at least one shape.".into()); }
    let act = |e: &[c64]| -> Vec<c64> { let mut o = vec![ZERO; 3 * k]; for (q, i) in used.iter().enumerate() { let (x, y, z) = (e[*i], e[m + i], e[2 * m + i]); let c0 = &chi[*i]; o[q] = c0[0] * x + c0[3] * y + c0[4] * z; o[k + q] = c0[3] * x + c0[1] * y + c0[5] * z; o[2 * k + q] = c0[4] * x + c0[5] * y + c0[2] * z; } o }; let spread = |p: &[c64]| -> Vec<c64> { let mut o = vec![ZERO; 3 * m]; for d in 0..3 { for (q, i) in used.iter().enumerate() { o[d * m + i] = p[d * k + q]; } } o };
    let inc = Wave::incident(sc, &flat(sc)); let mut e0 = vec![ZERO; 3 * m]; for i in 0..m { let r = at(i); let l = inc.level(r[2], sc.sup); let p = inc.phase(r[0], r[1]); for d in 0..3 { e0[d * m + i] = l[d] * p; } }
    let (cube, g) = kernel(n, h, eb, false); let g: Vec<Vec<c64>> = g.into_iter().map(|v| v.into_iter().map(|v| v * vol).collect()).collect(); let b = act(&e0); let (p, steps, left) = gmres(&b, 1e-5, 600, 24_000_000, |v| { let mut o = act(&convolve(&cube, &g, &spread(v), n)); for o in &mut o { *o = -*o; } o }); if !left.is_finite() { return Err("The iterative solver failed.".into()); }
    let all = spread(&p); let mut e = convolve(&cube, &g, &all, n); for (e, b) in e.iter_mut().zip(&e0) { *e += b; } let mut cur = Currents::default(); for i in &used { let q = [all[*i] * vol, all[m + i] * vol, all[2 * m + i] * vol]; for d in 0..3 { cur.absorption += (e[d * m + i].conj() * q[d]).im; cur.extinction += (e0[d * m + i].conj() * q[d]).im; } cur.add(at(*i), sc.sup, q); }
    let mut o = finish(sc, &cur, 3 * k); o.notes.extend(notes); o.notes.push(format!("{steps} solver steps.")); if sc.objects.iter().any(|o| o.shape.eps.re < 0.0) { o.notes.push("Metals converge slowly with cubic cells. Boundary elements are the better choice for them.".into()); } if left > 1e-4 { o.notes.push(format!("The solver stopped with a remaining error of {left:.1e}.")); }
    // The picture needs a box around the object: one more convolution on a coarser grid if the window is large, for E and one for H.
    let fill = |t: &mut Tap| { let span = |v: &Vec<f64>, d: usize| { let (a, b) = v.iter().fold((start[d], start[d] + h * (n[d] - 1) as f64), |s, v| (s.0.min(*v), s.1.max(*v))); (((start[d] - a) / h).ceil() as usize + 2, ((b - start[d]) / h).ceil() as usize + 3) };
        let w = [span(&t.x, 0), span(&t.y, 1), span(&t.z, 2)]; let mut c0 = 1usize; while w.iter().map(|w| (w.0 + w.1) / c0 + 6).product::<usize>() > 160_000 { c0 += 1; } let hc = h * c0 as f64; let lo: [usize; 3] = w.map(|w| w.0.div_ceil(c0) + 1); let nn: [usize; 3] = std::array::from_fn(|d| lo[d] + w[d].1.div_ceil(c0) + 2); let s: [f64; 3] = std::array::from_fn(|d| start[d] - hc * lo[d] as f64 + (hc - h) / 2.0); let mm = nn[0] * nn[1] * nn[2]; let mut q = vec![ZERO; 3 * mm];
        for i in &used { let (a, b, d) = (i % n[0] / c0 + lo[0], i / n[0] % n[1] / c0 + lo[1], i / (n[0] * n[1]) / c0 + lo[2]); let j = (d * nn[1] + b) * nn[0] + a; for d in 0..3 { q[d * mm + j] += all[d * m + i] / (c0 * c0 * c0) as f64; } } let f = [false, true].map(|magnetic| { let (cube, g) = kernel(nn, hc, eb, magnetic); let mut f = convolve(&cube, &g, &q, nn); for v in &mut f { *v *= hc * hc * hc; } f });
        let own = Centred { at: s, h: hc, n: nn, f: &f }; for z in &t.z { let l = inc.level(*z, sc.sup); for y in &t.y { for x in &t.x { let mut v = own.sample([*x, *y, *z]); let p = inc.phase(*x, *y); for d in 0..6 { v[d] += l[d] * p; } t.out.push(v); } } } };
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, fill)); } if let Some(t) = tap { fill(t); } Ok(o)
}
/// E and H at the centres of cubic cells.
struct Centred<'a> { at: [f64; 3], h: f64, n: [usize; 3], f: &'a [Vec<c64>; 2] }
impl Centred<'_> {
    fn sample(&self, r: [f64; 3]) -> [c64; 6] {
        let n = self.n; let m = n[0] * n[1] * n[2]; let u: [f64; 3] = std::array::from_fn(|d| (r[d] - self.at[d]) / self.h); if (0..3).any(|d| u[d] < 1.0 || u[d] > n[d] as f64 - 2.0) { return [c(f64::NAN); 6]; } let i: [usize; 3] = u.map(|v| v as usize); let t: [f64; 3] = std::array::from_fn(|d| u[d] - i[d] as f64); let mut o = [ZERO; 6];
        for k in 0..8 { let mut j = i; let mut w = 1.0; for d in 0..3 { if k >> d & 1 > 0 { j[d] += 1; w *= t[d]; } else { w *= 1.0 - t[d]; } } let q = (j[2] * n[1] + j[1]) * n[0] + j[0]; for d in 0..3 { o[d] += self.f[0][d * m + q] * w; o[3 + d] += self.f[1][d * m + q] * w; } } o
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn transforms_match_the_sum() { for n in [2usize, 6, 12, 20, 45, 60] { let v: Vec<c64> = (0..n).map(|i| c64::new((i * i % 7) as f64, (i % 5) as f64)).collect(); let mut a = v.clone(); let mut b = vec![ZERO; n]; let f = Fft::new(n); f.run(&mut a, &mut b, false); for k in 0..n { let s: c64 = (0..n).map(|i| v[i] * cis(-2.0 * PI * (i * k) as f64 / n as f64)).sum(); assert!((s - a[k]).norm() < 1e-9, "{n} {k}"); } f.run(&mut a, &mut b, true); for i in 0..n { assert!((a[i] / n as f64 - v[i]).norm() < 1e-10); } } }
}
