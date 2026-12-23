//! Fields in space: all six components on a grid, and the powers and energies made from them.
//!
//! Three kinds of light are possible. A plane wave needs one solution. A beam is the coherent sum of
//! many plane waves, so its complex fields are added. For a layer of uneven thickness every thickness
//! has its own solution, and only the squared quantities are averaged.
use crate::{crossed::{self, Rule}, fourier::{self, Variant}, math::*, outcome::*, scene::*};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// `radius` is where the amplitude has fallen to 1/e on the surface, in vacuum wavelengths. `part` of `parts` picks every n-th plane wave, so that several workers can share one beam.
#[derive(Deserialize, Clone, Copy, Debug)]
pub struct Beam { pub radius: f64, pub samples: usize, #[serde(default)] pub part: usize, #[serde(default = "one")] pub parts: usize }
fn one() -> usize { 1 }
#[derive(Deserialize, Clone, Copy, Debug)]
pub struct Average { pub layer: usize, pub spread: f64 }
/// Angles in degrees with their weights. The weights add up to 1, so the amplitude in the middle of the beam is 1.
pub fn spectrum(sc: &SceneInput, b: &Beam) -> Result<(Vec<(f64, f64)>, bool), String> {
    if !(0.5..=20.0).contains(&b.radius) { return Err("The beam radius must be between 0.5 and 20 wavelengths.".into()); } if !(11..=401).contains(&b.samples) { return Err("Use between 11 and 401 plane waves for a beam.".into()); }
    let n = sc.eps(&sc.superstrate)?.sqrt().re; let (kw, mid) = (2.0 * PI * b.radius, n * sc.theta.to_radians().sin()); let (span, limit) = (6.0 / kw, n * 88f64.to_radians().sin()); let (lo, hi) = ((mid - span).max(-limit), (mid + span).min(limit));
    if hi <= lo { return Err("No part of this beam travels towards the structure.".into()); }
    let amp = |k: f64| (-((k - mid) * kw / 2.0).powi(2)).exp(); let all: Vec<(f64, f64)> = (0..b.samples).map(|i| { let k = lo + (i as f64 + 0.5) * (hi - lo) / b.samples as f64; ((k / n).asin().to_degrees(), amp(k)) }).collect(); let sum: f64 = all.iter().map(|v| v.1).sum();
    let cut = (lo > mid - span && amp(lo) > 1e-3) || (hi < mid + span && amp(hi) > 1e-3); Ok((all.into_iter().map(|(a, w)| (a, w / sum)).collect(), cut))
}
pub const CUT: &str = "Part of this beam would arrive at more than 88° and is left out, so its profile is not an exact Gaussian. Use a wider beam or a smaller angle.";

const FLAT: &str = "A beam is calculated for gratings, flat layers and ridges only, not for structures in three dimensions.";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request { pub scene: SceneInput, /** For structures in three dimensions. */ #[serde(default)] pub method: Option<String>, #[serde(default)] pub settings: Settings, /** Samples along x, y and z. */ pub size: [usize; 3], /** Window in nm: x and y are full widths. */ pub width: f64, pub depth: f64, pub from: f64, pub to: f64, #[serde(default)] pub beam: Option<Beam>, #[serde(default)] pub average: Option<Average> }
#[derive(Serialize, Clone, Debug)]
pub struct Arrow { pub m: i32, pub n: i32, pub up: bool, pub power: f64, pub direction: [f64; 3] }
#[derive(Serialize, Clone, Debug)]
pub struct Reply { pub size: [usize; 3], pub width: f64, pub depth: f64, pub from: f64, pub to: f64, /** Largest size of each quantity. */ pub peaks: Vec<f64>, /** Samples without a stored energy. */ pub undefined: usize, pub incident: [f64; 3], pub arrows: Vec<Arrow>, pub solutions: usize, pub notes: Vec<String> }
/// |E|², |H|², |S|, Sz, energy, absorption, the squared components of E and H, then S as three more grids.
pub const QUANTITIES: usize = 12;

fn index_at(sc: &Scene, x: f64, y: f64, z: f64) -> c64 {
    if sc.kind == Kind::Crossed { let (s, c) = sc.lattice.sin_cos(); let j = (y / (sc.py * s) + 0.5).floor(); let (x, y) = (x - j * sc.py * c, y - j * sc.py * s); return sc.eps_in(x - (x / sc.px + 0.5).floor() * sc.px, y, z); }
    if sc.kind == Kind::Body { return sc.eps_in(x, y, z); } sc.eps_at(if sc.kind == Kind::Finite { x } else { x - (x / sc.px + 0.5).floor() * sc.px }, z)
}
fn solve_one(sc: &Scene, method: Option<&str>, set: &Settings, tap: &mut Tap) -> Result<Outcome, String> { match (sc.kind, method) { (Kind::Body, m) => crate::api::three(sc, m.unwrap_or("fem"), set, None, Some(tap)), (Kind::Crossed, Some(m)) => crate::api::three(sc, m, set, None, Some(tap)), (Kind::Crossed, None) => crossed::solve_tapped(sc, Rule::Zigzag, set, None, Some(tap)).or_else(|_| { tap.out.clear(); crossed::solve_tapped(sc, Rule::Normal, set, None, Some(tap)) }), (Kind::Finite, _) => fourier::solve_tapped(sc, Variant::Aperiodic, set, None, Some(tap)), (Kind::Grating, _) => fourier::solve_tapped(sc, Variant::Li, set, None, Some(tap)) } }

pub fn solve(q: &Request) -> Result<(Reply, Vec<f32>), String> {
    let [nx, ny, nz] = q.size; let count = nx * ny * nz; if q.size.iter().any(|n| *n < 1) || nx < 2 || nz < 2 || count > 1_000_000 { return Err("The grid of the volume must have between 4 and 1,000,000 samples.".into()); }
    if !(q.width > 0.0 && q.depth > 0.0 && q.to > q.from) { return Err("The window of the volume is empty.".into()); } if q.beam.is_some() && q.average.is_some() { return Err("Choose either a beam or a spread of thicknesses.".into()); }
    let sc = q.scene.resolve()?; let method = q.method.as_deref(); if q.beam.is_some() && sc.kind.solid() { return Err(FLAT.into()); }
    let k0 = sc.k0; let mut notes = vec![]; let place = |n: usize, a: f64, b: f64| -> Vec<f64> { (0..n).map(|i| (a + (b - a) * (i as f64 + 0.5) / n as f64) * k0).collect() };
    let xs = place(nx, -q.width / 2.0, q.width / 2.0); let ys = if ny == 1 { vec![0.0] } else { place(ny, -q.depth / 2.0, q.depth / 2.0) }; let (from, mut to) = (q.from, q.to); let mut from = from;
    let single = q.beam.is_none() && !q.average.is_some_and(|a| a.spread > 0.0); let mut central = if single { None } else { let mut t = Tap::new(vec![0.0], vec![0.0], vec![-0.1]); Some(solve_one(&sc, method, &q.settings, &mut t)?) }; let mut solutions = 1;
    // E² of the incident light: the amplitude is Ey for TE, Hy for TM and the whole vector for patterns.
    let n0 = sc.sup.re; let e_ref = if !sc.kind.solid() && sc.pol == Pol::TM { 1.0 / n0 } else { 1.0 }; let (h_ref, flux) = (n0 * e_ref, n0.sqrt() * e_ref);
    // Twelve quadratic numbers per point: |E|² and |H|² by component and the energy flow.
    let mut sums = vec![[0f64; 9]; count];
    let mut add = |out: &[[c64; 6]], w: f64| for (s, f) in sums.iter_mut().zip(out) { for k in 0..6 { s[k] += w * f[k].norm_sqr(); } for k in 0..3 { let (a, b) = ((k + 1) % 3, (k + 2) % 3); s[6 + k] += w * (f[a] * f[b + 3].conj() - f[b] * f[a + 3].conj()).re; } };
    if let Some(b) = &q.beam {
        let (waves, cut) = spectrum(&q.scene, b)?; let mut total = vec![[ZERO; 6]; count]; solutions = waves.len(); if cut { notes.push(CUT.into()); }
        for (angle, w) in waves { let mut one = q.scene.clone(); one.theta = angle; let mut t = Tap::new(xs.clone(), ys.clone(), place(nz, from, to)); solve_one(&one.resolve()?, method, &q.settings, &mut t)?; for (a, v) in total.iter_mut().zip(&t.out) { for k in 0..6 { a[k] += v[k] * w; } } }
        add(&total, 1.0);
    } else if let Some(a) = q.average.filter(|a| a.spread > 0.0) {
        let l = q.scene.layers.get(a.layer).ok_or("Choose a layer that has a thickness.")?; if !l.shapes.is_empty() { return Err("The thick layer must be uniform, without shapes.".into()); } if 3.0 * a.spread >= l.thickness { return Err("The layer must be thicker than three times its spread.".into()); }
        let e = q.scene.eps(&l.material)?; let samples = ((2.0 * e.sqrt().re * 6.0 * a.spread * k0 / 0.5).ceil() as usize).clamp(21, 801); solutions = samples;
        // The window is attached to the side with the grating, so it must stop before the boundary that moves.
        let top: f64 = q.scene.layers[..a.layer].iter().map(|l| l.thickness).sum(); let hangs = q.scene.layers[a.layer + 1..].iter().any(|l| !l.shapes.is_empty()) && !q.scene.layers[..a.layer].iter().any(|l| !l.shapes.is_empty());
        let edge = l.thickness - 3.0 * a.spread; if hangs { from = from.max(top + 3.0 * a.spread) } else { to = to.min(top + edge) } if to <= from { return Err("The window lies behind the boundary that moves. Show the side with the grating.".into()); }
        let list: Vec<(f64, f64)> = (0..samples).map(|i| { let z = -3.0 + 6.0 * (i as f64 + 0.5) / samples as f64; (z * a.spread, (-z * z / 2.0).exp()) }).collect(); let sum: f64 = list.iter().map(|v| v.1).sum();
        for (d, w) in list { let mut one = q.scene.clone(); one.layers[a.layer].thickness += d; let shift = if hangs { d } else { 0.0 }; let mut t = Tap::new(xs.clone(), ys.clone(), place(nz, from + shift, to + shift)); solve_one(&one.resolve()?, method, &q.settings, &mut t)?; add(&t.out, w / sum); }
        notes.push(format!("Average of {samples} thicknesses. Squared fields and energy flow are averaged, not amplitudes."));
    } else { let mut t = Tap::new(xs.clone(), ys.clone(), place(nz, from, to)); central = Some(solve_one(&sc, method, &q.settings, &mut t)?); add(&t.out, 1.0); } let central = central.unwrap(); notes.extend(central.notes.iter().cloned()); if sums.iter().all(|s| !s[0].is_finite()) { return Err("The fields became numerically unstable. Reduce the harmonics.".into()); }

    // Stored energy in a transparent medium follows ε − λ dε/dλ. Neighbouring wavelengths may lie outside a table.
    let near = |d: f64| { let mut s = q.scene.clone(); s.wavelength += d; s.resolve().ok() }; let sides = (near(-0.5), near(0.5)); let zs = place(nz, from, to); let mut data = vec![0f32; (QUANTITIES + 3) * count]; let mut undefined = 0; let mut peaks = vec![0f64; QUANTITIES];
    for (i, s) in sums.iter().enumerate() {
        let (x, y, z) = (xs[i % nx], ys[i / nx % ny], zs[i / (nx * ny)]); let e = index_at(&sc, x, y, z); let (ee, hh) = (s[0] + s[1] + s[2], s[3] + s[4] + s[5]);
        let slope = match &sides { (Some(a), Some(b)) => { let at = |s: &Scene| index_at(s, x * s.k0 / k0, y * s.k0 / k0, z * s.k0 / k0).re; at(b) - at(a) } _ => f64::NAN }; let store = if e.im < 1e-12 { e.re - q.scene.wavelength * slope } else { f64::NAN };
        let v = [ee / e_ref, hh / h_ref, (s[6] * s[6] + s[7] * s[7] + s[8] * s[8]).sqrt() / flux, s[8] / flux, if store > 0.0 { (store * ee + hh) / (2.0 * h_ref) } else { undefined += 1; f64::NAN }, 1000.0 * k0 * e.im * ee / flux, s[0] / e_ref, s[1] / e_ref, s[2] / e_ref, s[3] / h_ref, s[4] / h_ref, s[5] / h_ref];
        for (k, v) in v.iter().enumerate() { if v.is_infinite() || (v.is_nan() && k != 4 && ee.is_finite()) { return Err("The fields became numerically unstable. Reduce the harmonics.".into()); } if v.abs() > peaks[k] { peaks[k] = v.abs(); } data[k * count + i] = *v as f32; } for k in 0..3 { data[(QUANTITIES + k) * count + i] = (s[6 + k] / flux) as f32; }
    }
    let (kx, ky) = if sc.kind.solid() { let (_, a, b) = crossed::incident(&sc); (a, b) } else { (sc.alpha(), 0.0) }; let way = |x: f64, y: f64, e: c64, up: bool| { let n = e.re.sqrt(); let z = (e.re - x * x - y * y).max(0.0).sqrt() / n; [x / n, y / n, if up { -z } else { z }] };
    let arrows = central.orders.iter().flat_map(|o| { let g = if sc.kind == Kind::Crossed { crossed::reciprocal(&sc, o.m, o.n) } else { (2.0 * PI / sc.px * o.m as f64, 0.0) }; let (x, y) = (kx + g.0, ky + g.1); let mut v = vec![]; if o.angle_r.is_some() { v.push(Arrow { m: o.m, n: o.n, up: true, power: o.r, direction: way(x, y, sc.sup, true) }); } if o.angle_t.is_some() { v.push(Arrow { m: o.m, n: o.n, up: false, power: o.t, direction: way(x, y, sc.sub, false) }); } v }).collect();
    Ok((Reply { size: q.size, width: q.width, depth: q.depth, from, to, peaks, undefined, incident: way(kx, ky, sc.sup, false), arrows, solutions, notes }, data))
}

/// The picture of a beam in one cross-section, for any method: the pictures of its plane waves, added over `periods` cells to each side.
pub fn beam_picture(scene: &SceneInput, b: &Beam, periods: usize, run: &dyn Fn(&SceneInput) -> Result<Outcome, String>) -> Result<Outcome, String> {
    if scene.kind.solid() { return Err(FLAT.into()); }
    let (waves, cut) = spectrum(scene, b)?; let cells = if scene.kind == Kind::Finite { 1 } else { 2 * periods + 1 }; let n = scene.eps(&scene.superstrate)?.sqrt().re; let turn = 2.0 * PI / scene.wavelength * scene.period; let mut out = run(scene)?; let mut total: Option<(Field, Vec<c64>)> = None;
    for (angle, w) in waves.iter().skip(b.part).step_by(b.parts.max(1)) {
        let mut one = scene.clone(); one.theta = *angle; let f = run(&one)?.field.ok_or("This method returned no field.")?; let (nx, nz) = (f.nx, f.nz); let phase = n * angle.to_radians().sin() * turn;
        let (_, sum) = total.get_or_insert_with(|| (Field { nx: nx * cells, x0: f.x0 - (cells / 2) as f64 * scene.period, x1: f.x1 + (cells / 2) as f64 * scene.period, data: vec![], ..f.clone() }, vec![ZERO; nx * cells * nz]));
        for cell in 0..cells { let p = cis(phase * (cell as f64 - (cells / 2) as f64)) * *w; for j in 0..nz { for i in 0..nx { let k = 2 * (j * nx + i); sum[j * nx * cells + cell * nx + i] += p * c64::new(f.data[k] as f64, f.data[k + 1] as f64); } } }
    }
    let (mut f, sum) = total.ok_or("This part of the beam is empty.")?; f.data = sum.iter().flat_map(|v| [v.re as f32, v.im as f32]).collect(); out.field = Some(f); if cut { out.notes.push(CUT.into()); } Ok(out)
}
