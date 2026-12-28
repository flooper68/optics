//! One description of a problem, one differential equation, and methods that can be swapped.
//!
//! - [`Problem`]: shapes, materials, sources, probes and what to record. It says nothing about how it is solved.
//! - [`equation::Equation`]: the differential equation. It is the only part that knows the physics.
//! - A method answers one kind of question about an equation: `waves`, `spread`, `tone` or `still`. Methods that march in time implement [`Stepper`]. The solvers for light in time use the same loop, layers and materials: [`clock`], [`layer`], [`pole`].
//! - A room has its own description, [`room::Building`], because walls, weather and a thermostat are no shapes in a box. It shares the loop in time and the energy account.
//! - Shared by all: the grid with cells of different size, metal that cuts cells, probes, the loop in time, the energy account and the recording.
//!
//! A new equation is a line in [`equation::EQUATIONS`]. A new method, or a trained network that replaces one, is a line in [`crate::methods::METHODS`].
pub mod clock; pub mod coil; pub mod currents; pub mod equation; pub mod fields; pub mod layer; pub mod magnet; pub mod mesh; pub mod metal; mod pieces; pub mod pole; pub mod problem; pub mod record; pub mod room; pub mod shape; pub mod slope; pub mod slot; pub mod spread; pub mod still; pub mod sun; pub mod tone; pub mod views; pub mod volume; pub mod waves;
pub use problem::*; pub use record::*;
use clock::{run, March, Watch}; use fields::Fields;

/// A quantity that lives in space.
#[derive(Clone, Copy, PartialEq, Eq, Debug, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Quantity { /** V/m */ Electric, /** Tesla */ Magnetic, /** Potential or temperature, in the first of the three numbers. */ Value, /** Current density in a material, A/m². */ Current }

/// Something that marches in time and keeps its state in [`Fields`].
///
/// `show` is called before a field is read, for methods that do not need it for the next step.
pub trait Stepper: March { fn fields(&self) -> &Fields; fn show(&mut self) {} fn energy(&mut self) -> Energy; }

/// Solves a whole problem at once.
pub fn solve(p: &Problem) -> Result<Report, String> { let mut run = crate::methods::start(p)?; run.advance(usize::MAX)?; Ok(run.report) }

/// A calculation that goes on in pieces, with what it recorded so far.
pub struct Run { pub report: Report, going: Option<Going> }
struct Going { /** Whether a probe reads the field itself. */ looks: bool, p: Problem, s: Box<dyn Stepper>, steps: usize, moments: Vec<f64>, next: usize }
impl Run {
    pub fn new(p: &Problem, s: impl Stepper + 'static) -> Result<Run, String> {
        let dt = s.dt(); let mut moments: Vec<f64> = p.frames.as_ref().map(|f| f.times.clone()).unwrap_or_default(); moments.sort_by(f64::total_cmp);
        Ok(Run { report: Report::new(p, &s.fields().mesh, dt), going: Some(Going { looks: p.probes.iter().any(|q| !matches!(q, Probe::Force { .. } | Probe::Torque { .. } | Probe::Heat {} | Probe::Resistance { .. } | Probe::Inductance { .. } | Probe::Source { .. })), p: p.clone(), steps: if p.scan.is_empty() { (p.duration / dt - 1e-9).ceil() as usize } else { p.scan.len() }, moments, next: 0, s: Box::new(s) }) })
    }
    /// A result that needed no march.
    pub fn done(report: Report) -> Run { Run { report, going: None } }
    /// Goes on for at most this many steps. Returns the share that is done.
    pub fn advance(&mut self, most: usize) -> Result<f64, String> {
        let Some(Going { looks, p, s, steps, moments, next }) = &mut self.going else { return Ok(1.0) }; let first = self.report.steps; let (watch, out) = (Watch::start(), &mut self.report); let (steps, every) = (*steps, p.every.max(1));
        if most > 0 && first < steps { out.steps = run(&mut **s, first, |s, n, now| {
            let (read, store) = (n % every == 0, *next < moments.len() && now >= moments[*next]); if store || (read && *looks) { s.show(); }
            if read { out.times.push(now); for (k, q) in p.probes.iter().enumerate() { out.probes[k].values.push(s.fields().probe(q)); } }
            if p.energy > 0 && n % p.energy == 0 { out.energy.push((now, s.energy())); }
            while *next < moments.len() && now >= moments[*next] { if let Some(f) = &p.frames { out.take(f, now, s.fields()); } *next += 1; }
            if n % 500 == 1 && out.probes.iter().any(|q| q.values.last().is_some_and(|v| !v.is_finite())) { return Err(format!("The calculation became unstable at step {n}.")); }
            Ok(n < steps && n - first < most)
        })?; }
        out.seconds += watch.seconds(); if out.steps >= steps { self.going = None; Ok(1.0) } else { Ok(out.steps as f64 / steps as f64) }
    }
}
