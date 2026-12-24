//! Flat layers: the matrices of the calculation, the field and absorption with depth, and the bands of a repeated group.
//!
//! Amplitudes are tangential electric fields, so matrices match Fresnel's formulas in the admittance form.
use crate::{math::*, planar::Planar, scene::*};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

type Pair = (f64, f64);
type Matrix = [c64; 4];
fn pair(z: c64) -> Pair { (z.re, z.im) }
fn pairs(m: &Matrix) -> [Pair; 4] { m.map(pair) }
fn finite(m: &Matrix) -> bool { m.iter().all(|z| z.re.is_finite() && z.im.is_finite()) }
fn times(a: &Matrix, b: &Matrix) -> Matrix { [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]] }
fn flat(sc: &Scene) -> Result<(), String> { if sc.layers.iter().any(|l| !l.shapes.is_empty()) { Err("This works on layers without shapes.".into()) } else { Ok(()) } }
/// Normal wave number in units of k0 and the optical admittance, for tangential electric amplitudes.
fn admittance(sc: &Scene, e: c64) -> (c64, c64) { let a = sc.alpha(); let q = wave_sqrt(e - a * a); let q = if q.norm() < 1e-9 { c(1e-9) } else { q }; (q, if sc.pol == Pol::TE { q } else { e / q }) }

#[derive(Deserialize)] pub struct Request { pub scene: SceneInput }
/// `layer` is the position in the request, or null for an interface; interface i lies above layer i.
#[derive(Serialize)] pub struct Step { pub layer: Option<usize>, pub interface: Option<usize>, pub transfer: Option<[Pair; 4]>, pub scattering: [Pair; 4] }
#[derive(Serialize)] pub struct Part { pub layer: usize, pub top: f64, pub bottom: f64, pub absorbed: f64, pub phase: f64 }
#[derive(Serialize)]
pub struct Reply {
    pub steps: Vec<Step>, /** Product of all transfer matrices; null when it leaves the range of numbers. */ pub product: Option<[Pair; 4]>, pub largest: f64,
    pub direct: Option<(Pair, Pair)>, pub r: Pair, pub t: Pair, pub reflected: f64, pub transmitted: f64,
    /** Depth in nm and |E|² over that of the incident wave. */ pub depth: Vec<(f64, f64)>, pub parts: Vec<Part>,
}
pub fn solve(q: &Request) -> Result<Reply, String> {
    let sc = q.scene.resolve()?; flat(&sc)?; let ids: Vec<usize> = (0..q.scene.layers.len()).filter(|i| q.scene.layers[*i].thickness > 0.0).collect();
    let media: Vec<(c64, c64)> = [sc.sup].into_iter().chain(sc.layers.iter().map(|l| l.eps)).chain([sc.sub]).map(|e| admittance(&sc, e)).collect();
    let mut steps = vec![]; let mut product: Matrix = [ONE, ZERO, ZERO, ONE];
    for i in 0..media.len() - 1 {
        let y = media[i + 1].1 / media[i].1; let (a, b) = ((ONE + y) * 0.5, (ONE - y) * 0.5); let (m, r) = ([a, b, b, a], b / a); product = times(&product, &m);
        steps.push(Step { layer: None, interface: Some(i), transfer: Some(pairs(&m)), scattering: pairs(&[r, ONE - r, a.inv(), -r]) });
        if i < sc.layers.len() { let x = I * media[i + 1].0 * sc.layers[i].h; let (p, back) = (x.exp(), (-x).exp()); let m = [back, ZERO, ZERO, p]; product = times(&product, &m);
            steps.push(Step { layer: Some(ids[i]), interface: None, transfer: finite(&m).then(|| pairs(&m)), scattering: pairs(&[ZERO, p, p, ZERO]) }); }
    }
    let ok = finite(&product) && product[0].norm() > 0.0; let direct = ok.then(|| (pair(product[2] / product[0]), pair(product[0].inv())));
    let pl = Planar::new(&sc, sc.alpha(), true); let te = sc.pol == Pol::TE; let q0 = wave_sqrt(sc.sup - sc.alpha().powi(2)); let (p0, inside) = (sc.p(sc.sup) * q0, wave_sqrt(sc.sub - sc.alpha().powi(2)) * sc.p(sc.sub)); if p0.re <= 0.0 { return Err("The incident light does not reach the layers.".into()); }
    let electric = |z: f64, e: c64| { let (u, d) = pl.depth(z); if te { u.norm_sqr() } else { ((sc.alpha() * u).norm_sqr() + d.norm_sqr()) / e.norm_sqr() * sc.sup.re } };
    let flux = |z: f64, e: c64| { let (u, d) = pl.depth(z); (u.conj() * sc.p(e) * d).im / p0.re };
    let mut depth = vec![]; let margin = PI / sc.sup.sqrt().re; let mut line = |a: f64, b: f64, e: c64| { let n = (((b - a) * e.norm().sqrt() / 0.08).ceil() as usize).clamp(8, 400); let gap = (b - a) * 1e-9; for i in 0..=n { let z = a + gap + (b - a - 2.0 * gap) * i as f64 / n as f64; depth.push((z / sc.k0, electric(z, e))); } };
    line(-margin, 0.0, sc.sup); let mut parts = vec![];
    for (i, l) in sc.layers.iter().enumerate() { let g = l.h * 1e-9; line(l.z0, l.z0 + l.h, l.eps); parts.push(Part { layer: ids[i], top: l.z0 / sc.k0, bottom: (l.z0 + l.h) / sc.k0, phase: (media[i + 1].0 * l.h).re, absorbed: if l.eps.im == 0.0 { 0.0 } else { (flux(l.z0 + g, l.eps) - flux(l.z0 + l.h - g, l.eps)).max(0.0) } }); }
    line(sc.height, sc.height + margin.min(12.0), sc.sub);
    let (r, t) = if te { (pl.r, pl.t) } else { (-pl.r, pl.t * inside / p0) };
    Ok(Reply { steps, product: ok.then(|| pairs(&product)), largest: product.iter().map(|z| z.norm()).fold(0.0, |a, b| if b.is_nan() { f64::INFINITY } else { a.max(b) }).min(f64::MAX), direct, r: pair(r), t: pair(t), reflected: pl.r.norm_sqr(), transmitted: pl.t.norm_sqr() * inside.re / p0.re, depth, parts })
}

/// Layers `first..first + count` repeated without end, at the present angle.
#[derive(Deserialize)] pub struct RepeatRequest { pub scene: SceneInput, pub first: usize, pub count: usize, pub wavelengths: Vec<f64> }
/// `phase` runs from 0 to 1 in units of π per repeat; `decay` is the loss of amplitude per repeat as an exponent.
#[derive(Serialize)] pub struct RepeatReply { pub period: f64, pub phase: Vec<Option<f64>>, pub decay: Vec<Option<f64>>, pub gaps: Vec<Gap>, /** Absorption leaves no sharp gaps. */ pub lossy: bool }
/// A gap cut by the end of the range has an open end.
#[derive(Serialize)] pub struct Gap { pub from: f64, pub to: f64, pub open: (bool, bool) }
pub fn repeat(q: &RepeatRequest) -> Result<RepeatReply, String> {
    let layers = q.scene.layers.get(q.first..q.first + q.count).filter(|l| !l.is_empty() && l.iter().all(|l| l.shapes.is_empty())).ok_or("Choose a group of layers without shapes.")?; let period: f64 = layers.iter().map(|l| l.thickness).sum(); if period <= 0.0 { return Err("The repeated group has no thickness.".into()); }
    if q.wavelengths.len() < 2 { return Err("Choose a range of wavelengths.".into()); }
    let sine = (q.scene.theta * PI / 180.0).sin(); let at = |w: f64| q.scene.materials.iter().map(|(k, m)| (k.clone(), m.eps(w))).collect::<std::collections::HashMap<_, _>>();
    // Half the trace of the characteristic matrix is the cosine of the phase per repeat.
    let trace = |w: f64| -> Result<(c64, bool), String> {
        let eps = at(w); let get = |id: &str| eps.get(id).cloned().ok_or_else(|| format!("Unknown material “{id}”."))?; let sup = get(&q.scene.superstrate)?; let a2 = sup.re * sine * sine; let mut m: Matrix = [ONE, ZERO, ZERO, ONE]; let mut lossy = false;
        for l in layers { let e = get(&l.material)?; lossy |= e.im > 0.0; let k = wave_sqrt(e - a2); let k = if k.norm() < 1e-9 { c(1e-9) } else { k }; let y = if q.scene.polarization == Pol::TE { k } else { e / k }; let f = k * (2.0 * PI * l.thickness / w); m = times(&m, &[f.cos(), I * f.sin() / y, I * f.sin() * y, f.cos()]); }
        Ok(((m[0] + m[3]) * 0.5, lossy))
    };
    let rows: Vec<Option<(c64, bool)>> = q.wavelengths.iter().map(|w| trace(*w).ok()).collect(); if rows.iter().all(|r| r.is_none()) { trace(q.wavelengths[0])?; }
    let lossy = rows.iter().flatten().any(|r| r.1); let bloch = |x: c64| { if x.im.abs() < 1e-12 && x.re.abs() <= 1.0 { return (x.re.acos(), 0.0); } /* The larger of the two solutions, because the other one is a difference of nearly equal numbers. */ let s = I * (ONE - x * x).sqrt(); let k = -I * (if (x + s).norm() > (x - s).norm() { x + s } else { x - s }).ln(); let k = if k.im < 0.0 { -k } else { k }; ((k.re.abs()).min(PI), k.im) };
    let solved: Vec<Option<(f64, f64)>> = rows.iter().map(|r| r.map(|r| bloch(r.0))).collect(); let mut gaps: Vec<Gap> = vec![]; let mut open: Option<(f64, bool)> = None; let excess = |w: f64| trace(w).map_or(0.0, |x| x.0.re.abs() - 1.0);
    if !lossy { for i in 0..rows.len() {
        let stop = rows[i].is_some_and(|r| r.0.re.abs() > 1.0); let w = q.wavelengths[i];
        let edge = || { let (mut a, mut b) = (q.wavelengths[i - 1], w); let sign = excess(a) > 0.0; for _ in 0..60 { let m = (a + b) / 2.0; if (excess(m) > 0.0) == sign { a = m } else { b = m } } (a + b) / 2.0 };
        let known = i > 0 && rows[i - 1].is_some() && rows[i].is_some();
        match (stop, open) { (true, None) => open = Some(if known { (edge(), false) } else { (w, true) }), (false, Some(s)) => { let e = if known { (edge(), false) } else { (q.wavelengths[i - 1], true) }; gaps.push(Gap { from: s.0, to: e.0, open: (s.1, e.1) }); open = None; } _ => {} }
    } if let Some(s) = open { gaps.push(Gap { from: s.0, to: *q.wavelengths.last().unwrap(), open: (s.1, true) }); } }
    Ok(RepeatReply { period, phase: solved.iter().map(|v| v.map(|v| v.0 / PI)).collect(), decay: solved.iter().map(|v| v.map(|v| v.1)).collect(), gaps, lossy })
}
