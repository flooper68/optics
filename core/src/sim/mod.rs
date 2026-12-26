//! One description of a problem, one differential equation, and methods that can be swapped.
//!
//! - [`Problem`]: shapes, materials, sources, probes and what to record. It says nothing about how it is solved.
//! - [`equation::Equation`]: the differential equation. It is the only part that knows the physics.
//! - A method answers one kind of question about an equation: `waves`, `spread` or `still`. Methods that march in time implement [`Stepper`].
//! - Shared by all: the grid with cells of different size, metal that cuts cells, probes, the loop in time, the energy account and the recording.
//!
//! A new equation is a line in [`equation::EQUATIONS`]. A new method, or a trained network that replaces one, is a line in [`METHODS`].
pub mod equation; pub mod fields; pub mod mesh; pub mod metal; pub mod problem; pub mod record; pub mod shape; pub mod slope; pub mod spread; pub mod still; pub mod waves;
pub use problem::*; pub use record::*;
use equation::Equation; use fields::Fields;

/// A quantity that lives in space.
#[derive(Clone, Copy, PartialEq, Eq, Debug, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Quantity { /** V/m */ Electric, /** Tesla */ Magnetic, /** Potential or temperature, in the first of the three numbers. */ Value }

/// Something that marches in time and keeps its state in [`Fields`].
pub trait Stepper {
    fn fields(&self) -> &Fields;
    /// Length of one step in seconds.
    fn dt(&self) -> f64;
    /// Goes from step `n` to `n + 1`.
    fn step(&mut self, n: usize) -> Result<(), String>;
    fn energy(&mut self) -> Energy;
}

pub type Method = fn(&Problem, &Equation) -> Result<Report, String>;
/// Every method, by the name that a problem uses, with the equation that it takes when the problem names none.
pub const METHODS: &[(&str, &str, Method)] = &[("waves", "maxwell", |p, e| march(p, waves::Waves::new(p, e)?)), ("spread", "heat", |p, e| march(p, spread::Spread::new(p, e)?)), ("still", "potential", still::solve)];

pub fn solve(p: &Problem) -> Result<Report, String> {
    let (_, usual, m) = METHODS.iter().find(|(n, ..)| *n == p.method).ok_or_else(|| format!("There is no method “{}”.", p.method))?; let e = equation::equation(p.equation.as_deref().unwrap_or(usual))?;
    for q in &p.probes { match q {
        Probe::Value { .. } if e.operator == equation::Operator::Curl => return Err(format!("The equation “{}” has no value on the nodes to probe.", e.name)),
        Probe::Source { number } if *number >= p.sources.len() => return Err(format!("There is no source {number} to probe.")), _ => {} } }
    m(p, &e)
}

/// The loop in time that all marching methods share.
pub fn march<S: Stepper>(p: &Problem, mut s: S) -> Result<Report, String> {
    let begun = std::time::Instant::now(); let dt = s.dt(); let steps = (p.duration / dt - 1e-9).ceil() as usize; let every = p.every.max(1);
    let mut out = Report::new(p, &s.fields().mesh, dt); let mut frames: Vec<f64> = p.frames.as_ref().map(|f| f.times.clone()).unwrap_or_default(); frames.sort_by(f64::total_cmp); let mut next = 0;
    for n in 0..steps {
        s.step(n)?; let now = (n + 1) as f64 * dt;
        if (n + 1) % every == 0 { out.times.push(now); for (k, q) in p.probes.iter().enumerate() { out.probes[k].values.push(s.fields().probe(q)); } }
        if p.energy > 0 && (n + 1) % p.energy == 0 { out.energy.push((now, s.energy())); }
        while next < frames.len() && now >= frames[next] { if let Some(f) = &p.frames { out.take(f, now, &s); } next += 1; }
        if n % 500 == 0 && out.probes.iter().any(|q| q.values.last().is_some_and(|v| !v.is_finite())) { return Err(format!("The calculation became unstable at step {n}.")); }
    }
    out.steps = steps; out.seconds = begun.elapsed().as_secs_f64(); Ok(out)
}
