//! What every solver returns, and the quantities derived the same way for all of them.
use crate::{math::*, planar::Planar, scene::*};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Deserialize, Clone, Copy, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Fourier harmonics on each side of the zeroth order.
    pub harmonics: usize,
    /// Horizontal slices per layer with sloped walls.
    pub slices: usize,
    /// Grid cells or mesh elements per wavelength.
    pub resolution: f64,
    /// Thickness of absorbing layers in wavelengths.
    pub pml: f64,
    /// Distance kept between the structure and a boundary, in wavelengths.
    pub padding: f64,
}
impl Default for Settings { fn default() -> Self { Settings { harmonics: 15, slices: 24, resolution: 24.0, pml: 0.8, padding: 0.5 } } }

#[derive(Deserialize, Clone, Copy, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FieldRequest { pub nx: usize, pub nz: usize, pub above: f64, pub below: f64, #[serde(default)] pub y: f64, #[serde(default)] pub component: usize, /** Depth in nm of a horizontal cut through a pattern in x and y. The rows then run along y. */ #[serde(default)] pub plan: Option<f64> }

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Order { pub m: i32, pub n: i32, pub r: f64, pub t: f64, pub angle_r: Option<f64>, pub angle_t: Option<f64>,
    /// Wave vector along the surface, in units of the vacuum one.
    pub k: [f64; 2],
    /// Amplitudes [p real, p imaginary, s real, s imaginary] of the wave that leaves, scaled so that their squares add up to its share of the power.
    #[serde(skip_serializing_if = "Option::is_none")] pub er: Option<[f64; 4]>, #[serde(skip_serializing_if = "Option::is_none")] pub et: Option<[f64; 4]> }
/// p, s and the direction of travel form a right-handed set for every wave, so the two p axes of light straight on and straight back point in opposite directions along the surface.
/// Phases belong to the surface where the wave leaves, at x = y = 0.
pub fn amplitudes(p: c64, s: c64, size: f64) -> [f64; 4] { let (p, s) = (p * size, s * size); [p.re, p.im, s.re, s.im] }
#[derive(Serialize, Clone, Debug)]
pub struct Scattering { pub scattering: f64, pub absorption: f64, pub extinction: f64, pub up: Vec<(f64, f64)>, pub down: Vec<(f64, f64)>,
    /// Extinction that neither the far field nor the absorption explains (single 3D objects).
    #[serde(skip_serializing_if = "Option::is_none")] pub missing: Option<f64>, #[serde(skip_serializing_if = "Option::is_none")] pub sphere: Option<Sphere> }
/// Scattered power in nm² per steradian in all directions: rows run over the polar angle from straight down (0°) to straight up (180°).
#[derive(Serialize, Clone, Debug, Default)]
pub struct Sphere { pub polar: Vec<f64>, pub around: usize, pub values: Vec<f64> }
#[derive(Serialize, Clone, Debug)]
pub struct Field { pub nx: usize, pub nz: usize, pub x0: f64, pub x1: f64, pub z0: f64, pub z1: f64, #[serde(skip)] pub data: Vec<f32> }
#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    pub orders: Vec<Order>,
    pub reflected: Option<f64>, pub transmitted: Option<f64>,
    /// 1 − R − T: whatever the calculation did not find in the orders.
    pub balance: Option<f64>,
    /// Absorption integrated over the material, independent of R and T.
    pub absorbed: Option<f64>,
    /// Transmitted power whose handedness is opposite to that of the incident light, for circular light on a pattern in x and y.
    pub flipped: Option<f64>,
    pub scattering: Option<Scattering>,
    pub unknowns: usize,
    pub notes: Vec<String>,
    pub field: Option<Field>,
}

/// Points at which a solver is asked for all six field components (Ex, Ey, Ez, Hx, Hy, Hz), with H in units of E/Z0. Rows run over x, then y, then z.
pub struct Tap { pub x: Vec<f64>, pub y: Vec<f64>, pub z: Vec<f64>, pub out: Vec<[c64; 6]> }
impl Tap { pub fn new(x: Vec<f64>, y: Vec<f64>, z: Vec<f64>) -> Self { Tap { x, y, z, out: vec![] } } }

pub type Sample = (c64, c64, c64);

impl Outcome {
    /// Sets the power that enters an absorbing substrate.
    pub fn enter(&mut self, t: f64) { self.transmitted = Some(t); self.balance = Some(1.0 - self.reflected.unwrap_or(0.0) - t); }
}
/// Orders with |α_m| resolved from complex amplitudes at the two interfaces.
pub fn grating_orders(sc: &Scene, r: &[c64], t: &[c64], first: i32) -> Outcome {
    let a0 = sc.alpha(); let g = 2.0 * PI / sc.px;
    let flux0 = (sc.p(sc.sup) * wave_sqrt(sc.sup - a0 * a0)).re;
    let ang = |a: f64, e: c64| { let n = e.sqrt(); if n.im.abs() < 1e-9 && a.abs() < n.re { Some((a / n.re).asin() * 180.0 / PI) } else { None } };
    let mut out = Outcome::default();
    for (i, (r, t)) in r.iter().zip(t).enumerate() {
        let m = first + i as i32; let a = a0 + g * m as f64;
        let pr = (sc.p(sc.sup) * wave_sqrt(sc.sup - a * a)).re.max(0.0) / flux0 * r.norm_sqr();
        let pt = (sc.p(sc.sub) * wave_sqrt(sc.sub - a * a)).re.max(0.0) / flux0 * t.norm_sqr();
        let (ar, at) = (ang(a, sc.sup), ang(a, sc.sub));
        if ar.is_some() || at.is_some() || pt > 1e-9 {
            // In TM the amplitudes are those of Hy, which is the index times the p part of the electric field for every wave.
            let wave = |v: c64, power: f64| { let v = if v.norm() > 0.0 { v / v.norm() } else { ZERO }; match sc.pol { Pol::TE => amplitudes(ZERO, v, power.sqrt()), Pol::TM => amplitudes(v, ZERO, power.sqrt()) } };
            out.orders.push(Order { m, n: 0, r: pr, t: pt, angle_r: ar, angle_t: at, k: [a, 0.0], er: ar.map(|_| wave(*r, pr)), et: at.map(|_| wave(*t, pt)) });
        }
    }
    let (rr, tt) = (out.orders.iter().map(|o| o.r).sum::<f64>(), out.orders.iter().map(|o| o.t).sum::<f64>());
    out.reflected = Some(rr); out.transmitted = Some(tt); out.balance = Some(1.0 - rr - tt);
    if sc.sub.im > 1e-9 { out.notes.push("The substrate absorbs, so transmitted power is the power entering the substrate.".into()); }
    out
}

/// Cross sections (nm) and angular pattern (nm/rad) from the scattered field on a box around the objects.
pub fn scattering(sc: &Scene, bg: &Planar, margin: f64, f: &dyn Fn(f64, f64) -> Sample) -> Result<Scattering, String> {
    let (x0, x1, z0, z1) = sc.bounds().ok_or("A finite calculation needs at least one shape.")?;
    let (x0, x1, z0, z1) = (x0 - margin, x1 + margin, z0 - margin, z1 + margin);
    let q = gauss(8);
    // (x, z, weight, normal x, normal z)
    let mut pts = vec![];
    let mut side = |a: f64, b: f64, at: &dyn Fn(f64) -> (f64, f64), nx: f64, nz: f64| {
        let m = ((b - a) / 1.2).ceil().max(1.0) as usize; let h = (b - a) / m as f64;
        for i in 0..m { for (t, w) in &q { let (x, z) = at(a + h * (i as f64 + 0.5 + t / 2.0)); pts.push((x, z, w * h / 2.0, nx, nz)); } }
    };
    side(x0, x1, &|v| (v, z0), 0.0, -1.0);
    side(x0, x1, &|v| (v, z1), 0.0, 1.0);
    let mut cuts = vec![z0]; for l in &sc.layers { for z in [l.z0, l.z0 + l.h] { if z > z0 + 1e-9 && z < z1 - 1e-9 && cuts.last().is_none_or(|c| z > c + 1e-9) { cuts.push(z); } } } cuts.push(z1);
    for w in cuts.windows(2) { side(w[0], w[1], &|v| (x0, v), -1.0, 0.0); side(w[0], w[1], &|v| (x1, v), 1.0, 0.0); }
    gather(sc, bg, pts.into_iter().map(|p| (p, f(p.0, p.1))))
}
/// Position, weight and direction (x, z) of one contribution to the energy flow.
pub type Flow = (f64, f64, f64, f64, f64);
/// The same as `scattering` from any set of points that together catch the flow around the objects: a closed line, or a ring with a smooth weight.
pub fn gather(sc: &Scene, bg: &Planar, points: impl Iterator<Item = (Flow, Sample)>) -> Result<Scattering, String> {
    let (mut fs, mut ft, mut fb) = (0.0, 0.0, 0.0);
    let samples: Vec<(f64, f64, c64, c64, c64, f64, f64)> = points.map(|((x, z, w, nx, nz), (u, ux, uz))| {
        let p = sc.p(sc.eps_background(z)); let dn = ux * nx + uz * nz;
        let (b, bx, bz) = bg.sample(x, z); let (tot, td) = (u + b, dn + bx * nx + bz * nz);
        fs += w * (u.conj() * p * dn).im; ft += w * (tot.conj() * p * td).im; fb += w * (b.conj() * p * (bx * nx + bz * nz)).im;
        (x, z, u, dn, p * w, nx, nz)
    }).collect();
    let n1 = sc.sup.sqrt().re; let flux = sc.p(sc.sup).re * n1 * sc.k0;
    let pattern = |top: bool| -> Vec<(f64, f64)> {
        let e = if top { sc.sup } else { sc.sub }; if e.im > 1e-9 { return vec![]; }
        let k = e.sqrt().re; let p = sc.p(e).re;
        (-89..=89).map(|d| {
            let th = d as f64 * PI / 180.0; let kx = k * th.sin();
            // Reciprocity: the wave that would arrive from this direction weights the scattered field.
            let w = Planar::new(sc, -kx, top);
            let mut s = ZERO;
            for (x, z, u, dn, pw, nx, nz) in &samples { let (v, vx, vz) = w.sample(*x, *z); s += pw * (v * dn - u * (vx * *nx + vz * *nz)); }
            (d as f64, p * k * s.norm_sqr() / (8.0 * PI * k * p * p) / flux)
        }).collect()
    };
    // Flat films and a substrate absorb without the objects too. Only the change belongs to the objects.
    let (csca, cabs) = (fs / flux, (fb - ft) / flux);
    Ok(Scattering { scattering: csca, absorption: cabs, extinction: csca + cabs, up: pattern(true), down: pattern(false), missing: None, sphere: None })
}

/// Sample a field on the requested window; f returns the total field at (x, z).
pub fn field_map(sc: &Scene, rq: &FieldRequest, width: f64, mut row: impl FnMut(f64, &[f64], &mut [c64])) -> Field {
    let (z0, z1) = (-rq.above * sc.k0, sc.height + rq.below * sc.k0);
    let xs: Vec<f64> = (0..rq.nx).map(|i| ((i as f64 + 0.5) / rq.nx as f64 - 0.5) * width).collect();
    let mut data = Vec::with_capacity(rq.nx * rq.nz * 2); let mut buf = vec![ZERO; rq.nx];
    for j in 0..rq.nz {
        let z = z0 + (z1 - z0) * (j as f64 + 0.5) / rq.nz as f64;
        row(z, &xs, &mut buf);
        for v in &buf { data.push(v.re as f32); data.push(v.im as f32); }
    }
    Field { nx: rq.nx, nz: rq.nz, x0: -width / 2.0 / sc.k0, x1: width / 2.0 / sc.k0, z0: z0 / sc.k0, z1: z1 / sc.k0, data }
}
