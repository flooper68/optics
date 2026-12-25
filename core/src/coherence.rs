//! A grating with one thick layer, calculated with and without interference inside that layer.
//!
//! The parts above and below the thick layer stay coherent. Three results are compared: one exact
//! thickness, the average over a normal distribution of thicknesses, and the limit in which light
//! forgets its phase on every pass. In that limit two orders with equal kz still interfere, because
//! every thickness delays them by the same amount.
use crate::{fourier::{scatter_layers, Scattering}, math::*, outcome::Settings, scene::*};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// `layer` is the position of the thick layer, counted from the top; `spread` the standard deviation of its thickness in nm.
#[derive(Deserialize)]
pub struct Request { pub scene: SceneInput, #[serde(default)] pub settings: Settings, pub layer: usize, pub spread: f64, /** Also calculate p and s light together, with their correlation. */ #[serde(default)] pub polarized: bool }
/// Each triple holds the coherent, the averaged and the incoherent value.
#[derive(Serialize, Clone, Debug)]
pub struct Channel { pub m: i32, pub r: [f64; 3], pub t: [f64; 3] }
/// Power of an order for p light and for s light, then the real and imaginary part of the mean of rp rs*. The amplitudes are those of `Order::er` and `Order::et`.
pub type Pair = [f64; 4];
#[derive(Serialize, Clone, Debug)]
pub struct Polarized { pub m: i32, pub r: [Pair; 3], pub t: [Pair; 3] }
#[derive(Serialize, Clone, Debug)]
pub struct Reply { pub reflected: [f64; 3], pub transmitted: [f64; 3], pub orders: Vec<Channel>, /** Reflected and transmitted power of each pass of the incoherent sum. */ pub passes: Vec<(f64, f64)>, pub thicknesses: usize, pub notes: Vec<String>, #[serde(skip_serializing_if = "Vec::is_empty")] pub polarized: Vec<Polarized> }

pub fn solve(q: &Request) -> Result<Reply, String> {
    let sc = q.scene.resolve()?; if sc.kind != Kind::Grating { return Err("Coherence is calculated for gratings and flat layers only.".into()); }
    let thick = q.scene.layers.get(q.layer).filter(|l| l.thickness > 0.0).ok_or("Choose a layer that has a thickness.")?;
    if !thick.shapes.is_empty() { return Err("The thick layer must be uniform, without shapes.".into()); }
    if !(q.spread >= 0.0 && 3.0 * q.spread < thick.thickness) { return Err("The layer must be thicker than three times its spread.".into()); }
    let top = q.scene.layers[..q.layer].iter().map(|l| l.thickness).sum::<f64>() * sc.k0; let at = sc.layers.iter().enumerate().filter(|(_, l)| (l.z0 - top).abs() < 1e-6 * (1.0 + top)).min_by(|(_, a), (_, b)| { let f = |l: &Layer| (l.h - thick.thickness * sc.k0).abs() + (l.z0 - top).abs(); f(a).total_cmp(&f(b)) }).map(|v| v.0).ok_or("Choose a layer that has a thickness.")?; let e = sc.layers[at].eps; let height = sc.layers[at].h;
    if e.re <= 0.0 || e.im > 1e-3 * e.re { return Err("The thick layer must be transparent. In an absorbing layer reflected and transmitted light cannot be separated this way.".into()); }
    let n = 2 * q.settings.harmonics + 1; let mid = q.settings.harmonics; let kx: Vec<f64> = (0..n).map(|j| sc.alpha() + 2.0 * PI / sc.px * (j as f64 - mid as f64)).collect();
    if [sc.sup, e, sc.sub].iter().any(|m| kx.iter().any(|k| (m - k * k).norm() < 1e-10)) { return Err("An order leaves exactly along the surface. Change the wavelength or the angle slightly.".into()); }
    let g: Vec<c64> = kx.iter().map(|k| wave_sqrt(e - k * k)).collect(); let flux = |m: c64| -> Vec<f64> { kx.iter().map(|k| (sc.p(m) * wave_sqrt(m - k * k)).re.max(0.0)).collect() };
    let travels: Vec<bool> = kx.iter().map(|k| k * k < e.re).collect(); if !travels[mid] { return Err("Light must be able to travel in the thick layer. Reduce the angle.".into()); }
    let (a, b) = (scatter_layers(&sc, &q.settings, &sc.layers[..at], sc.sup, e)?, scatter_layers(&sc, &q.settings, &sc.layers[at + 1..], e, sc.sub)?);
    let (ft, fb) = (flux(sc.sup), flux(sc.sub)); let f0 = ft[mid]; let column = |m: &CMat| -> Vec<c64> { (0..n).map(|i| m[(i, mid)]).collect() };

    // One exact thickness: solve for the waves that go down just below the upper part.
    let wave = |a: &Scattering, b: &Scattering, h: f64| -> (Vec<c64>, Vec<c64>) {
        let x: Vec<c64> = g.iter().map(|g| (I * g * h).exp()).collect(); let round = row_scale(&x, &col_scale(&b.r, &x));
        let down = to_vec(&crate::math::solve(&(&eye(n) - &(&a.rb * &round)), &col(&column(&a.t)))); let up = mul_vec(&a.tb, &mul_vec(&round, &down)); let first = column(&a.r);
        let out = mul_vec(&b.t, &down.iter().zip(&x).map(|(v, x)| v * x).collect::<Vec<_>>());
        ((0..n).map(|i| first[i] + up[i]).collect(), out)
    };
    let coherent = |h: f64| -> (Vec<f64>, Vec<f64>) { let (u, d) = wave(&a, &b, h); ((0..n).map(|i| u[i].norm_sqr() * ft[i] / f0).collect(), (0..n).map(|i| d[i].norm_sqr() * fb[i] / f0).collect()) };
    let single = coherent(height);
    // The phase of a round trip may move by half a radian between neighbouring thicknesses.
    let sigma = q.spread * sc.k0; let wanted = (2.0 * e.re.sqrt() * 6.0 * sigma / 0.5).ceil() as usize; let samples = if sigma > 0.0 { wanted.clamp(21, 801) } else { 1 };
    // With more fringes than samples, equal steps could hit the same phase every time. Steps of the golden ratio cannot.
    let place = |i: usize| if wanted <= 801 { (i as f64 + 0.5) / samples as f64 } else { ((i as f64 + 0.5) * 0.618_033_988_749_894_9).fract() };
    let weights: Vec<(f64, f64)> = (0..samples).map(|i| { let z = -3.0 + 6.0 * place(i); (height + z * sigma, (-z * z / 2.0).exp()) }).collect();
    let mean = if sigma == 0.0 { single.clone() } else {
        let (mut r, mut t, mut sum) = (vec![0.0; n], vec![0.0; n], 0.0);
        for (h, w) in &weights { let p = coherent(*h); sum += w; for j in 0..n { r[j] += w * p.0[j]; t[j] += w * p.1[j]; } }
        (r.iter().map(|v| v / sum).collect(), t.iter().map(|v| v / sum).collect())
    };
    let powers = |v: &Vec<c64>| -> Vec<f64> { v.iter().map(|v| v.re).collect() };
    let lost = incoherent((&a, &b), (&a, &b), &kx, &g, &travels, height, mid); let lost = (powers(&lost.0), powers(&lost.1), lost.2);
    let passes = lost.2.iter().map(|(r, t)| ((0..n).map(|i| r[i] * ft[i] / f0).sum(), (0..n).map(|i| t[i] * fb[i] / f0).sum())).collect();
    let lost: (Vec<f64>, Vec<f64>) = ((0..n).map(|i| lost.0[i] * ft[i] / f0).collect(), (0..n).map(|i| lost.1[i] * fb[i] / f0).collect());

    let mut notes = vec![]; if q.scene.layers.iter().any(|l| !l.shapes.is_empty()) && [mid as f64 + 1.0, -(mid as f64) - 1.0].iter().any(|m| (sc.alpha() + 2.0 * PI / sc.px * m).abs() < sc.sup.re.max(e.re).max(sc.sub.re).sqrt()) { notes.push("Some orders that carry power are left out. Raise the harmonics.".into()); }
    if (0..n).any(|i| !travels[i] && (-2.0 * g[i].im * height).exp() > 1e-4) { notes.push("Light that does not travel still reaches across this layer. The incoherent result ignores it.".into()); }
    let sum = |v: [&Vec<f64>; 3]| v.map(|v| v.iter().sum::<f64>()); let (r, t) = ([&single.0, &mean.0, &lost.0], [&single.1, &mean.1, &lost.1]);
    if r.iter().chain(&t).any(|v| v.iter().any(|v| !v.is_finite())) { return Err("The calculation became numerically unstable. Reduce the harmonics.".into()); }
    let polarized = if !q.polarized { vec![] } else {
        // Hy is the index times the p part of the electric field, so its flux gives the same amplitudes as for single orders.
        let mut set = vec![]; for pol in [Pol::TM, Pol::TE] { let mut v = sc.clone(); v.pol = pol; let (x, y) = (scatter_layers(&v, &q.settings, &v.layers[..at], v.sup, e)?, scatter_layers(&v, &q.settings, &v.layers[at + 1..], e, v.sub)?);
            let flux = |m: c64| -> Vec<f64> { kx.iter().map(|k| (v.p(m) * wave_sqrt(m - k * k)).re.max(0.0)).collect() }; let (u, d) = (flux(v.sup), flux(v.sub)); let f = u[mid]; set.push((x, y, u.iter().map(|x| (x / f).sqrt()).collect::<Vec<_>>(), d.iter().map(|x| (x / f).sqrt()).collect::<Vec<_>>())); }
        let (p, s) = (&set[0], &set[1]); let mut sum = vec![[[0.0; 4]; 2]; n]; let mut one = sum.clone(); let mut all = 0.0;
        let add = |to: &mut Vec<[Pair; 2]>, h: f64, w: f64| { let (x, y) = (wave(&p.0, &p.1, h), wave(&s.0, &s.1, h)); for i in 0..n { for (k, u, v) in [(0, x.0[i] * p.2[i], y.0[i] * s.2[i]), (1, x.1[i] * p.3[i], y.1[i] * s.3[i])] { let c = u * v.conj(); for (j, z) in [u.norm_sqr(), v.norm_sqr(), c.re, c.im].into_iter().enumerate() { to[i][k][j] += w * z; } } } };
        add(&mut one, height, 1.0); if sigma == 0.0 { sum = one.clone(); all = 1.0; } else { for (h, w) in &weights { add(&mut sum, *h, *w); all += w; } }
        let go = |a: (&Scattering, &Scattering), b: (&Scattering, &Scattering)| incoherent(a, b, &kx, &g, &travels, height, mid); let (pp, ss, ps) = (go((&p.0, &p.1), (&p.0, &p.1)), go((&s.0, &s.1), (&s.0, &s.1)), go((&p.0, &p.1), (&s.0, &s.1)));
        (0..n).filter(|i| ft[*i] > 0.0 || fb[*i] > 0.0).map(|i| { let (c, d) = (ps.0[i] * p.2[i] * s.2[i], ps.1[i] * p.3[i] * s.3[i]);
            Polarized { m: i as i32 - mid as i32, r: [one[i][0], sum[i][0].map(|v| v / all), [pp.0[i].re * p.2[i].powi(2), ss.0[i].re * s.2[i].powi(2), c.re, c.im]], t: [one[i][1], sum[i][1].map(|v| v / all), [pp.1[i].re * p.3[i].powi(2), ss.1[i].re * s.3[i].powi(2), d.re, d.im]] } }).collect()
    };
    Ok(Reply { polarized, reflected: sum(r), transmitted: sum(t), passes, thicknesses: samples, notes, orders: (0..n).filter(|i| ft[*i] > 0.0 || fb[*i] > 0.0).map(|i| Channel { m: i as i32 - mid as i32, r: r.map(|v| v[i]), t: t.map(|v| v[i]) }).collect() })
}

/// Orders above and below, and the powers of each of the first passes through the thick layer.
type Lost = (Vec<c64>, Vec<c64>, Vec<(Vec<f64>, Vec<f64>)>);
/// Mean of u v* for every outgoing order of two calculations u and v, when only products of equal-kz orders survive a pass through the thick layer.
/// With the same calculation twice these are the powers. With p and s light it is their correlation: both travel through the layer equally fast.
fn incoherent((a, b): (&Scattering, &Scattering), (a2, b2): (&Scattering, &Scattering), kx: &[f64], g: &[c64], travels: &[bool], height: f64, mid: usize) -> Lost {
    let n = kx.len(); let pairs: Vec<(usize, usize)> = (0..n).flat_map(|i| (0..n).map(move |j| (i, j))).filter(|(i, j)| travels[*i] && travels[*j] && (kx[*i].powi(2) - kx[*j].powi(2)).abs() < 1e-12).collect();
    let own: Vec<(usize, usize)> = (0..n).map(|i| (i, i)).collect(); let pass: Vec<c64> = pairs.iter().map(|(i, _)| c((-2.0 * g[*i].im * height).exp())).collect();
    let lift = |s: &CMat, s2: &CMat, out: &[(usize, usize)]| Mat::from_fn(out.len(), pairs.len(), |r, k| { let ((i, j), (u, v)) = (out[r], pairs[k]); s[(i, u)] * s2[(j, v)].conj() * pass[k] });
    let first: Vec<c64> = pairs.iter().map(|(i, j)| a.t[(*i, mid)] * a2.t[(*j, mid)].conj()).collect(); let below = lift(&b.r, &b2.r, &pairs); let round = &lift(&a.rb, &a2.rb, &pairs) * &below;
    // Light trapped by total reflection never enters, so channels that nothing feeds are left out: they would make the system singular.
    let mut fed: Vec<bool> = first.iter().map(|v| v.norm() > 1e-24).collect();
    for _ in 0..pairs.len() { for j in 0..pairs.len() { if fed[j] { for i in 0..pairs.len() { fed[i] |= round[(i, j)].norm() > 1e-24; } } } }
    let ids: Vec<usize> = (0..pairs.len()).filter(|i| fed[*i]).collect(); let mut down = vec![ZERO; pairs.len()];
    if !ids.is_empty() { let m = Mat::from_fn(ids.len(), ids.len(), |i, j| (if i == j { ONE } else { ZERO }) - round[(ids[i], ids[j])]); let x = to_vec(&crate::math::solve(&m, &col(&ids.iter().map(|i| first[*i]).collect::<Vec<_>>()))); for (i, v) in ids.iter().zip(x) { down[*i] = v; } }
    let (rise, fall) = (&lift(&a.tb, &a2.tb, &own) * &below, lift(&b.t, &b2.t, &own)); let (up, out) = (mul_vec(&rise, &down), mul_vec(&fall, &down)); let real = |v: Vec<c64>| -> Vec<f64> { v.iter().map(|v| v.re).collect() }; let direct: Vec<c64> = (0..n).map(|i| a.r[(i, mid)] * a2.r[(i, mid)].conj()).collect();
    let mut wave = first; let mut passes = vec![(real(direct.clone()), vec![0.0; n])]; for _ in 0..7 { passes.push((real(mul_vec(&rise, &wave)), real(mul_vec(&fall, &wave)))); wave = mul_vec(&round, &wave); }
    ((0..n).map(|i| direct[i] + up[i]).collect(), out, passes)
}
