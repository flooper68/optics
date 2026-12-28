//! Method `tone`: currents that a coil with alternating current drives in a material, once everything has settled. It is `spread` for one frequency: the same grid and the same edges, but no steps in time.
//!
//! All currents turn with exp(iωt), and one equation gives their size and their delay at once: f / holds + iω · answer(f) = −iω · drive, up to a gradient.
//! What the coil notices is the voltage that these currents make in it. It follows from the potential of the coil itself at the places of the currents: Z = iω Σ f · drive, for one ampere.
//! Its real part is the resistance that the material adds, and belongs to the heat in it. The rest is the change of the inductance.
//!
//! With a flaw in the material, the same grid is solved a second time without it. The small difference between the two is what an instrument looks for.
use super::{clock::March, coil::Coil, currents::Currents, equation::Equation, fields::Fields, magnet::{Body, Magnet}, problem::*, record::Energy, Stepper};
use num_complex::Complex64 as C;
use std::f64::consts::PI;

/// The only magnet of the problem: a coil that stands still.
pub(super) fn coil(p: &Problem) -> Result<&Coil, String> { match &p.magnets[..] { [Magnet { body: Body::Coil(c), turn: None }] => { c.check()?; Ok(c) } _ => Err(format!("The method “{}” needs one coil that does not turn.", p.method)) } }
/// 2π times the frequency.
pub(super) fn turning(c: &Coil) -> Result<f64, String> { match c.current { Signal::Wave { turns, .. } if turns > 0.0 => Ok(2.0 * PI * turns), _ => Err("The current in the coil must be a wave.".into()) } }
/// Where the coil stands, one place after the other.
pub(super) fn places(p: &Problem, c: &Coil) -> Result<Vec<[f64; 3]>, String> { if p.scan.is_empty() { return Ok(vec![c.center]); } if p.every > 1 { return Err("A scan gives a value for each of its places. Leave out “every”.".into()); } Ok(p.scan.clone()) }

/// Whether a point of the winding lies in the material or in a flaw of it. A thin body can lie between these points, but the cells show it ([`Currents::meets`]).
fn sunk(p: &Problem, c: &Coil) -> bool {
    let (inner, outer, half) = (c.inner + 1e-9 * c.outer, (1.0 - 1e-9) * c.outer, c.length / 2.0 - 1e-9 * c.outer);
    (0..5 * 5 * 48).any(|k| { let (r, z) = (inner + (outer - inner) * (k % 5) as f64 / 4.0, half * ((k / 5 % 5) as f64 / 2.0 - 1.0)); let (s, t) = (2.0 * PI * (k / 25) as f64 / 48.0).sin_cos(); let at = [c.center[0] + r * t, c.center[1] + r * s, c.center[2] + z]; p.fill.iter().rfind(|f| f.shape.holds(at, 0.0)).is_some_and(|f| f.hold > 0.0 || f.flaw) })
}

pub struct Tone { with: Currents, without: Option<Currents>, places: Vec<[f64; 3]>, coil: Coil, omega: f64, /** Of a step in time. */ dt: f64, scan: bool, flow: Vec<C>, own: [C; 2] }
impl Tone {
    pub fn new(p: &Problem, eq: &Equation) -> Result<Tone, String> {
        if !eq.quiet() { return Err("The method “tone” needs the equation for currents.".into()); } if p.energy > 0 { return Err("The method “tone” keeps no account of the energy. Leave out “energy”.".into()); } p.flaws()?; let c = coil(p)?.clone(); let omega = turning(&c)?; let scan = !p.scan.is_empty(); if scan && (p.duration > 0.0 || p.step > 0.0) { return Err("A scan has no steps in time. Leave out “duration” and “step”.".into()); } if !scan && !(p.step > 0.0) { return Err("The method “tone” needs a scan, or the length of a step to show the settled currents over time.".into()); }
        let wants = p.probes.iter().any(|q| matches!(q, Probe::Resistance { flaw: true } | Probe::Inductance { flaw: true })); let mut clean = p.clone(); for i in 0..clean.fill.len() { if clean.fill[i].flaw { clean.fill[i].hold = clean.fill[..i].iter().rfind(|s| s.shape.holds(p.fill[i].shape.middle(), 0.0)).map_or(0.0, |s| s.hold); } }
        let (with, without) = (Currents::new(p, eq)?, if wants { Some(Currents::new(&clean, eq)?) } else { None }); let places = places(p, &c)?;
        if places.iter().any(|a| { let c = Coil { center: *a, ..c.clone() }; sunk(p, &c) || with.meets(&c) || without.as_ref().is_some_and(|o| o.meets(&c)) }) { return Err("The coil must not stand inside the material.".into()); }
        let mut s = Tone { with, without, places, coil: c, omega, dt: if scan { 1.0 } else { p.step }, scan, flow: vec![], own: Default::default() }; if !scan { s.solve(0)?; } Ok(s)
    }
    fn solve(&mut self, place: usize) -> Result<(), String> {
        self.coil.center = self.places[place]; let z; (self.flow, z) = self.with.tone(self.omega, &self.coil)?; self.own[0] = z; if let Some(o) = &mut self.without { self.own[1] = z - o.tone(self.omega, &self.coil)?.1; } Ok(())
    }
}
impl March for Tone {
    fn dt(&self) -> f64 { self.dt }
    /// In a scan, each step is the next place, at the moment when the current in the coil is largest.
    fn step(&mut self, n: usize) -> Result<(), String> { let now = if self.scan { self.solve(n)?; 0.0 } else { (n + 1) as f64 * self.dt }; self.with.settle(&self.flow, self.omega, now, &self.coil, self.own.map(|z| [z.re, z.im / self.omega])); Ok(()) }
}
impl Stepper for Tone {
    fn fields(&self) -> &Fields { self.with.fields() }
    fn show(&mut self) { self.with.show(); }
    fn energy(&mut self) -> Energy { Energy::default() }
}
