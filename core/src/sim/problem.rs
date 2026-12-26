//! What is to be solved, in SI units, without any word about how.
use super::{equation::{Equation, Operator}, mesh::Mesh, shape::Shape, Quantity};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Problem {
    /// How it is solved, and which equation. Without a name, each method takes its usual equation.
    pub method: String,
    #[serde(default)] pub equation: Option<String>,
    pub space: Space,
    /// Ideal metal. Its shapes may touch and overlap.
    #[serde(default)] pub metal: Vec<Shape>,
    #[serde(default)] pub sources: Vec<Source>,
    /// Materials, for equations with a slope. Where they overlap, the last one counts; the rest is empty space.
    #[serde(default)] pub fill: Vec<Fill>,
    /// Parts whose value is held, and parts that supply something, such as a radiator.
    #[serde(default)] pub held: Vec<Held>,
    #[serde(default)] pub supply: Vec<Supply>,
    /// Value everywhere at the start.
    #[serde(default)] pub start: f64,
    /// Length of a step in seconds, for methods that can choose it.
    #[serde(default)] pub step: f64,
    #[serde(default)] pub probes: Vec<Probe>,
    #[serde(default)] pub duration: f64,
    /// Probes are read every so many steps, and the energy account is made every so many steps (0: never).
    #[serde(default = "one")] pub every: usize,
    #[serde(default)] pub energy: usize,
    #[serde(default)] pub frames: Option<Frames>,
    /// Share of the largest stable time step.
    #[serde(default = "safe")] pub pace: f64,
}
impl Problem {
    /// Refuses probes that the equation or the sources do not have.
    pub fn check(&self, e: &Equation) -> Result<(), String> {
        for q in &self.probes { match q {
            Probe::Value { .. } if e.operator == Operator::Curl => return Err(format!("The equation “{}” has no value on the nodes to probe.", e.name)),
            Probe::Source { number } if *number >= self.sources.len() => return Err(format!("There is no source {number} to probe.")), _ => {} } } Ok(())
    }
    /// Refuses parts of a problem that a method would leave out without a word. `uses` names what it can take.
    pub fn only(&self, uses: &[&str]) -> Result<(), String> {
        let has = [("metal", !self.metal.is_empty()), ("sources", !self.sources.is_empty()), ("fill", !self.fill.is_empty()), ("held", !self.held.is_empty()), ("supply", !self.supply.is_empty()), ("start", self.start != 0.0), ("step", self.step != 0.0), ("duration", self.duration != 0.0), ("pace", self.pace != safe()), ("energy", self.energy > 0)];
        match has.iter().find(|(name, on)| *on && !uses.contains(name)) { Some((name, _)) => Err(format!("The method “{}” does not use “{name}”.", self.method)), None => Ok(()) }
    }
    /// Sets the values of the held nodes at a moment and returns what the supplies give to each node.
    pub fn held(&self, m: &Mesh, fixed: &mut [bool], x: &mut [f64], slack: f64, now: f64) -> Vec<f64> {
        let n = m.nodes(); let mut give = vec![0.0; x.len()]; if self.held.is_empty() && self.supply.is_empty() { return give; } let mut sums = vec![0.0; self.supply.len()]; let mut who = vec![];
        for l in 0..n[2] { for j in 0..n[1] { for i in 0..n[0] { let r = [m.at[0][i], m.at[1][j], m.at[2][l]]; let g = (l * n[1] + j) * n[0] + i; for h in &self.held { if h.shape.holds(r, slack) { fixed[g] = true; x[g] = h.value.value(now); } } for (k, s) in self.supply.iter().enumerate() { if !fixed[g] && s.shape.holds(r, slack) { let v = m.dual(0, i) * m.dual(1, j) * m.dual(2, l); sums[k] += v; who.push((g, k, v)); } } } } }
        for (g, k, v) in who { give[g] += self.supply[k].total.value(now) * v / sums[k]; } give
    }
}
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Fill { pub shape: Shape, /** For heat: J/(m³·K). */ #[serde(default)] pub hold: f64, /** For heat: W/(m·K). */ pub pass: f64 }
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Held { pub shape: Shape, pub value: Signal }
/// `total` is spread evenly over the shape, for heat in watts.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Supply { pub shape: Shape, pub total: Signal }
fn one() -> usize { 1 }
fn safe() -> f64 { 0.8 }

/// The box and how finely it is divided. Cells grow by at most `growth` from one to the next.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Space {
    pub from: [f64; 3], pub to: [f64; 3],
    /// Largest cell anywhere.
    pub cell: f64,
    #[serde(default = "growth")] pub growth: f64,
    /// Ranges of one axis with smaller cells: axis, start, end, cell. Their ends fall exactly on grid lines.
    #[serde(default)] pub fine: Vec<(usize, f64, f64, f64)>,
    /// What the six sides do, in the order −x, +x, −y, +y, −z, +z. Without it: open for waves, metal for equations with a slope.
    #[serde(default)] pub sides: Option<[Side; 6]>,
    /// Cells in the layer that swallows waves at an open side.
    #[serde(default = "layer")] pub layer: usize,
}
fn growth() -> f64 { 1.2 }
fn layer() -> usize { 10 }
#[derive(Clone, Copy, PartialEq, Eq, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Side { /** Waves leave. For equations with a slope, the box goes on for the cells of the layer, and the value is held at 0 there. */ Open, /** Ideal metal, or a value held at 0. */ Metal, /** Nothing passes, for equations with a slope. */ Closed }

/// How a source changes in time.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "lowercase", deny_unknown_fields)]
pub enum Signal {
    Steady(f64),
    /// Goes from 0 to `value` and stays. `rise` is the time from 10 % to 90 %; the middle is at `at`.
    Step { value: f64, rise: f64, at: f64 },
    /// A short pulse with this largest value and this standard deviation.
    Pulse { value: f64, width: f64, at: f64 },
}
impl Signal {
    pub fn value(&self, t: f64) -> f64 { match *self { Signal::Steady(v) => v, Signal::Step { value, rise, at } => value * 0.5 * (1.0 + erf((t - at) / rise * 1.8123876048736465)), Signal::Pulse { value, width, at } => value * (-0.5 * ((t - at) / width).powi(2)).exp() } }
}
/// Error function, to about 1e-15 (series near zero, continued fraction outside).
pub fn erf(x: f64) -> f64 {
    let a = x.abs(); if a > 6.0 { return x.signum(); }
    if a < 2.5 { let (mut t, mut s) = (a, a); for n in 1..80 { t *= -a * a / n as f64; s += t / (2 * n + 1) as f64; } return x.signum() * s * 2.0 / std::f64::consts::PI.sqrt(); }
    let mut f = 0.0; for n in (1..60).rev() { f = n as f64 / 2.0 / (a + f); } x.signum() * (1.0 - (-a * a).exp() / std::f64::consts::PI.sqrt() / (a + f))
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "lowercase", deny_unknown_fields)]
pub enum Source {
    /// A voltage behind a resistor that joins two pieces of metal along one axis. `half` is half the width of its square cross-section;
    /// 0 is a single line, whose thickness is that of the grid. Every grid line in the bar carries its share of the resistor. A positive voltage
    /// pushes the current along the positive axis. With 0 volts it is a plain resistor. A side of the box that is metal counts as metal.
    Circuit { axis: usize, from: [f64; 3], to: f64, #[serde(default)] half: f64, ohm: f64, volt: Signal },
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase", deny_unknown_fields)]
pub enum Probe {
    /// Value on the node closest to a point: potential or temperature.
    Value { at: [f64; 3] },
    /// Work per charge along a line parallel to an axis, from `from` to the coordinate `to`: the potential at the start minus the one at the end.
    Voltage { axis: usize, from: [f64; 3], to: f64 },
    /// One component of a field at a point, mixed from the middles of the eight cells around it. Keep one free cell of distance to metal, where the field is zero.
    Field { quantity: Quantity, axis: usize, at: [f64; 3] },
    /// Current along `axis` through the rectangle around `at` with these half widths in the two other axes (in the order x, y, z), from the magnetic field on its edge.
    Current { axis: usize, at: [f64; 3], half: [f64; 2] },
    /// Current through a source, by its number.
    Source { number: usize },
    /// Charge on the metal inside a box, from the electric field just outside the grid planes closest to its faces. The faces must not cut metal.
    Charge { from: [f64; 3], to: [f64; 3] },
}

/// Fields to keep at chosen moments, in the middle of every cell that holds one of the points of the raster.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Frames { pub times: Vec<f64>, pub quantities: Vec<Quantity>, pub x: Vec<f64>, pub y: Vec<f64>, pub z: Vec<f64> }
