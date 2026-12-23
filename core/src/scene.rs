//! The structure every solver receives. Lengths arrive in nm and are stored multiplied by k0,
//! so the free-space wavenumber is 1 inside the solvers. z increases from superstrate to substrate.
use crate::{material::Material, math::*};
use serde::Deserialize;
use std::{collections::HashMap, f64::consts::PI};

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Kind { Grating, Finite, Crossed }
#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
pub enum Pol { TE, TM }
#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Profile { Trapezoid, Ellipse, Sine }
#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Plan { Rectangle, Ellipse, Diamond }

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SceneInput {
    pub kind: Kind,
    /// Period along x, or the width of the computed window for a finite structure.
    pub period: f64,
    #[serde(default)] pub period_y: f64,
    /// Angle between the lattice vectors in degrees.
    #[serde(default = "ninety")] pub lattice_angle: f64,
    pub superstrate: String,
    pub substrate: String,
    pub layers: Vec<LayerInput>,
    pub materials: HashMap<String, Material>,
    pub wavelength: f64,
    #[serde(default)] pub theta: f64,
    #[serde(default)] pub phi: f64,
    #[serde(default)] pub psi: f64,
    #[serde(default = "te")] pub polarization: Pol,
    /// Circular light on a pattern in x and y: s follows p by a quarter period. ψ is then ignored.
    #[serde(default)] pub circular: bool,
}
fn ninety() -> f64 { 90.0 }
fn te() -> Pol { Pol::TE }
#[derive(Deserialize, Clone, Debug)]
pub struct LayerInput { pub thickness: f64, pub material: String, #[serde(default)] pub shapes: Vec<ShapeInput> }
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ShapeInput {
    pub material: String,
    pub profile: Profile,
    #[serde(default)] pub x: f64,
    #[serde(default)] pub y: f64,
    /// Full width at the bottom of the layer (full axis for an ellipse, one hump for a sine).
    pub width: f64,
    #[serde(default)] pub top_width: f64,
    /// Horizontal offset of the top centre from the bottom centre.
    #[serde(default)] pub skew: f64,
    #[serde(default)] pub depth: f64,
    #[serde(default)] pub top_depth: f64,
    #[serde(default = "rect")] pub plan: Plan,
}
fn rect() -> Plan { Plan::Rectangle }

#[derive(Clone, Debug)]
pub struct Shape { pub x: f64, pub y: f64, pub wt: f64, pub wb: f64, pub skew: f64, pub dt: f64, pub db: f64, pub profile: Profile, pub plan: Plan, pub eps: c64 }
#[derive(Clone, Debug)]
pub struct Layer { pub z0: f64, pub h: f64, pub eps: c64, pub shapes: Vec<Shape> }
#[derive(Clone, Debug)]
pub struct Scene {
    pub kind: Kind, pub k0: f64, pub px: f64, pub py: f64, pub lattice: f64,
    pub sup: c64, pub sub: c64, pub layers: Vec<Layer>, pub height: f64,
    pub theta: f64, pub phi: f64, pub psi: f64, pub pol: Pol, pub circular: bool,
}

/// An interval of one shape at relative depth s, with the slope of both walls.
#[derive(Clone, Copy, Debug)]
pub struct Span { pub l: f64, pub r: f64, pub dl: f64, pub dr: f64 }
impl Shape {
    /// Relative width and its derivative with respect to s for the profile, between top (s = 0) and bottom (s = 1).
    fn factor(&self, s: f64, top: f64, bottom: f64) -> (f64, f64) {
        match self.profile {
            Profile::Trapezoid => (top + (bottom - top) * s, bottom - top),
            Profile::Ellipse => { let q = (1.0 - (2.0 * s - 1.0).powi(2)).max(0.0).sqrt(); (bottom * q, bottom * 2.0 * (1.0 - 2.0 * s) / q.max(1e-9)) }
            Profile::Sine => { let u = (1.0 - 2.0 * s).clamp(-1.0, 1.0); (bottom * u.acos() / PI, bottom * 2.0 / (PI * (1.0 - u * u).max(1e-18).sqrt())) }
        }
    }
    pub fn span(&self, s: f64, h: f64) -> Option<Span> {
        let (w, dw) = self.factor(s, self.wt, self.wb);
        if w <= 0.0 { return None; }
        let (cx, dc) = (self.x + self.skew * (1.0 - s), -self.skew);
        Some(Span { l: cx - w / 2.0, r: cx + w / 2.0, dl: (dc - dw / 2.0) / h, dr: (dc + dw / 2.0) / h })
    }
    /// Plan extents (centre x, width x, width y) at relative depth s.
    pub fn plan_at(&self, s: f64) -> (f64, f64, f64) {
        (self.x + self.skew * (1.0 - s), self.factor(s, self.wt, self.wb).0, self.factor(s, self.dt, self.db).0)
    }
    pub fn vertical(&self) -> bool { self.profile == Profile::Trapezoid && self.wt == self.wb && self.skew == 0.0 && self.dt == self.db }
}
/// One horizontal cut: materials between sorted breakpoints; `slope` is dx/dz of each interface.
#[derive(Clone, Debug)]
pub struct Cut { pub x: Vec<f64>, pub eps: Vec<c64>, pub slope: Vec<f64> }

impl Layer {
    /// Slice boundaries in relative depth. Curved outlines get thinner slices where they are nearly horizontal.
    pub fn slices(&self, n: usize) -> Vec<f64> {
        let curved = self.shapes.iter().any(|s| s.profile != Profile::Trapezoid);
        (0..=n).map(|i| { let t = i as f64 / n as f64; if curved { (1.0 - (PI * t).cos()) / 2.0 } else { t } }).collect()
    }
    /// Representative depth inside a slice.
    pub fn middle(&self, a: f64, b: f64) -> f64 {
        if self.shapes.iter().any(|s| s.profile != Profile::Trapezoid) { let f = |v: f64| (1.0 - 2.0 * v).clamp(-1.0, 1.0).acos(); (1.0 - ((f(a) + f(b)) / 2.0).cos()) / 2.0 } else { (a + b) / 2.0 }
    }
    pub fn vertical(&self) -> bool { self.shapes.iter().all(|s| s.vertical()) }
    /// Cut through [-width/2, width/2]. `x` has the domain ends as first and last entries;
    /// `slope` belongs to the interior breakpoints.
    pub fn cut(&self, s: f64, width: f64, periodic: bool) -> Cut {
        let half = width / 2.0;
        let shifts: &[f64] = if periodic { &[-1.0, 0.0, 1.0] } else { &[0.0] };
        let spans: Vec<(Span, c64)> = self.shapes.iter().filter_map(|q| q.span(s, self.h).map(|v| (v, q.eps)))
            .flat_map(|(v, e)| shifts.iter().map(move |k| (Span { l: v.l + k * width, r: v.r + k * width, ..v }, e))).collect();
        let mut b: Vec<(f64, f64)> = spans.iter().flat_map(|(v, _)| [(v.l, v.dl), (v.r, v.dr)]).filter(|v| v.0 > -half && v.0 < half).collect();
        b.sort_by(|a, b| a.0.total_cmp(&b.0));
        let mut x = vec![-half]; let mut eps: Vec<c64> = vec![]; let mut slope = vec![];
        let at = |p: f64| spans.iter().rev().find(|(v, _)| p > v.l && p < v.r).map_or(self.eps, |v| v.1);
        for (p, d) in b.into_iter().chain([(half, 0.0)]) {
            let last = *x.last().unwrap();
            if p - last < 1e-12 * width { continue; }
            let e = at((p + last) / 2.0);
            if eps.last() == Some(&e) { *x.last_mut().unwrap() = p; *slope.last_mut().unwrap() = d; }
            else { eps.push(e); x.push(p); slope.push(d); }
        }
        *x.last_mut().unwrap() = half;
        slope.pop();
        Cut { x, eps, slope }
    }
}
impl Cut {
    pub fn at(&self, x: f64) -> c64 { self.eps[(self.x.partition_point(|b| *b <= x).max(1) - 1).min(self.eps.len() - 1)] }
}

impl SceneInput {
    pub fn eps(&self, id: &str) -> Result<c64, String> {
        self.materials.get(id).ok_or_else(|| format!("Unknown material “{id}”."))?.eps(self.wavelength).map_err(|e| format!("{id}: {e}"))
    }
    pub fn resolve(&self) -> Result<Scene, String> {
        if !(self.wavelength > 0.0 && self.period > 0.0) { return Err("Wavelength and period must be positive.".into()); }
        if self.theta.abs() >= 89.9 { return Err("The angle of incidence must stay below 89.9°.".into()); }
        let k0 = 2.0 * PI / self.wavelength; let rad = PI / 180.0;
        let sup = self.eps(&self.superstrate)?;
        if sup.im > 1e-9 { return Err("The superstrate must not absorb: incident power is undefined in an absorbing medium.".into()); }
        let mut z = 0.0; let mut layers = vec![];
        for l in &self.layers {
            if l.thickness < 0.0 { return Err("Layer thickness cannot be negative.".into()); }
            if l.thickness == 0.0 { continue; }
            let mut shapes = vec![];
            for s in &l.shapes {
                if s.width < 0.0 || s.top_width < 0.0 { return Err("Shape widths cannot be negative.".into()); }
                shapes.push(Shape { x: s.x * k0, y: s.y * k0, wt: s.top_width * k0, wb: s.width * k0, skew: s.skew * k0, dt: s.top_depth * k0, db: s.depth * k0, profile: s.profile, plan: s.plan, eps: self.eps(&s.material)? });
            }
            layers.push(Layer { z0: z, h: l.thickness * k0, eps: self.eps(&l.material)?, shapes });
            z += l.thickness * k0;
        }
        Ok(Scene { kind: self.kind, k0, px: self.period * k0, py: if self.period_y > 0.0 { self.period_y } else { self.period } * k0, lattice: self.lattice_angle * rad,
            sup: c(sup.re), sub: self.eps(&self.substrate)?, layers, height: z, theta: self.theta * rad, phi: self.phi * rad, psi: self.psi * rad, pol: self.polarization, circular: self.circular })
    }
}
impl Scene {
    pub fn alpha(&self) -> f64 { self.sup.sqrt().re * self.theta.sin() }
    pub fn periodic(&self) -> bool { self.kind != Kind::Finite }
    /// Coefficient p of ∇·(p∇u) + q u = 0 for this polarization.
    pub fn p(&self, e: c64) -> c64 { if self.pol == Pol::TE { ONE } else { e.inv() } }
    pub fn q(&self, e: c64) -> c64 { if self.pol == Pol::TE { e } else { ONE } }
    pub fn layer_at(&self, z: f64) -> Option<&Layer> { self.layers.iter().find(|l| z >= l.z0 && z < l.z0 + l.h) }
    /// Permittivity without the shapes.
    pub fn eps_background(&self, z: f64) -> c64 { if z < 0.0 { self.sup } else if z >= self.height { self.sub } else { self.layer_at(z).map_or(self.sub, |l| l.eps) } }
    pub fn eps_at(&self, x: f64, z: f64) -> c64 {
        let Some(l) = self.layer_at(z) else { return self.eps_background(z) };
        let shifts: &[f64] = if self.periodic() { &[-1.0, 0.0, 1.0] } else { &[0.0] };
        l.shapes.iter().rev().find(|q| q.span((z - l.z0) / l.h, l.h).is_some_and(|v| shifts.iter().any(|k| x + k * self.px > v.l && x + k * self.px < v.r))).map_or(l.eps, |q| q.eps)
    }
    /// Bounding box of all shapes (finite structures).
    pub fn bounds(&self) -> Option<(f64, f64, f64, f64)> {
        let mut b: Option<(f64, f64, f64, f64)> = None;
        for l in &self.layers { for q in &l.shapes { for i in 0..=40 {
            if let Some(v) = q.span(i as f64 / 40.0, l.h) {
                let t = b.get_or_insert((v.l, v.r, l.z0, l.z0 + l.h));
                *t = (t.0.min(v.l), t.1.max(v.r), t.2.min(l.z0), t.3.max(l.z0 + l.h));
            }
        } } }
        b
    }
    /// All media equal outside the shapes: needed by free-space Green-function methods.
    pub fn homogeneous(&self) -> bool { let e = self.sup; (self.sub - e).norm() < 1e-9 && self.layers.iter().all(|l| (l.eps - e).norm() < 1e-9) }
    pub fn max_index(&self) -> f64 { self.layers.iter().flat_map(|l| l.shapes.iter().map(|s| s.eps).chain([l.eps])).chain([self.sup, self.sub]).map(|e| e.norm().sqrt()).fold(1.0, f64::max) }
}
