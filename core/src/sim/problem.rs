//! What is to be solved, in SI units, without any word about how.
use super::{equation::{Equation, Operator}, magnet::Magnet, mesh::Mesh, shape::Shape, Quantity};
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
    /// Magnets and coils that drive currents in the materials around them.
    #[serde(default)] pub magnets: Vec<Magnet>,
    /// Materials, for equations that spread. Where they overlap, the last one counts; the rest is empty space.
    #[serde(default)] pub fill: Vec<Fill>,
    /// Parts whose value is held, and parts that supply something, such as a radiator.
    #[serde(default)] pub held: Vec<Held>,
    #[serde(default)] pub supply: Vec<Supply>,
    /// Value everywhere at the start.
    #[serde(default)] pub start: f64,
    /// Length of a step in seconds, for methods that can choose it.
    #[serde(default)] pub step: f64,
    /// Places of the middle of a coil, one after the other. It goes so slowly that its movement does not matter, and each place is solved by itself.
    #[serde(default)] pub scan: Vec<[f64; 3]>,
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
    /// Points along one axis with their share of the length. They stop at the ends of every shape, so that blocks count exactly. `many` of them fit into the whole length.
    pub fn points(&self, a: usize, lo: f64, hi: f64, many: f64) -> Vec<(f64, f64)> {
        let mut cuts = vec![lo, hi]; for s in &self.fill { let b = s.shape.bounds(); for x in [b.0[a], b.1[a]] { if x > lo && x < hi { cuts.push(x); } } } cuts.sort_by(f64::total_cmp); let whole = hi - lo;
        cuts.windows(2).filter(|w| w[1] - w[0] > 1e-9 * whole).flat_map(|w| { let n = (many * (w[1] - w[0]) / whole - 1e-6).ceil() as usize; let (h, from) = ((w[1] - w[0]) / n as f64, w[0]); (0..n).map(move |i| (from + (i as f64 + 0.5) * h, h / whole)) }).collect()
    }
    /// The middle of the material in a block, weighted by how well it conducts.
    pub fn middle(&self, lo: [f64; 3], hi: [f64; 3]) -> Option<[f64; 3]> {
        let p: [Vec<(f64, f64)>; 3] = std::array::from_fn(|a| self.points(a, lo[a], hi[a], 6.0)); let (mut sum, mut middle) = (0.0, [0.0; 3]);
        for (x, wx) in &p[0] { for (y, wy) in &p[1] { for (z, wz) in &p[2] { let r = [*x, *y, *z]; let c = wx * wy * wz * self.fill.iter().rfind(|s| s.shape.holds(r, 0.0)).map_or(0.0, |s| s.hold); sum += c; for a in 0..3 { middle[a] += c * r[a]; } } } } (sum > 0.0).then(|| middle.map(|m| m / sum))
    }
    /// How well the bars of one line conduct, and the middle of the material in each. The bars follow one another along an axis from plane to plane, and reach from `lo` to `hi` across it. None: a bar without material.
    ///
    /// Blocks count exactly, round shapes from 6 × 6 × 6 points. A bar that ends in empty space counts with its share of material, which is what a curved surface needs.
    /// But where material begins again behind a gap that no whole bar fits into, the emptiest bar is taken out. Otherwise current would run across the gap.
    /// `shut` names bars that are already taken out for another reason. A gap with such a bar is closed to the current as it is.
    pub fn line(&self, along: usize, planes: &[f64], lo: [f64; 3], hi: [f64; 3], shut: &dyn Fn(usize) -> bool) -> Vec<Option<(f64, [f64; 3])>> {
        let reach: Vec<_> = self.fill.iter().map(|s| s.shape.bounds()).collect(); let (u, v) = ((along + 1) % 3, (along + 2) % 3);
        let points = |a: usize, lo: f64, hi: f64| self.points(a, lo, hi, 6.0);
        let real: Vec<bool> = self.fill.iter().zip(&reach).map(|(s, b)| s.hold > 0.0 && [u, v].iter().all(|a| b.1[*a] > lo[*a] && b.0[*a] < hi[*a])).collect(); let mut out = vec![None; planes.len() - 1]; if !real.contains(&true) { return out; }
        // Only the shapes that reach the line.
        let close: Vec<_> = self.fill.iter().zip(&reach).filter(|(_, b)| [u, v].iter().all(|a| b.1[*a] >= lo[*a] && b.0[*a] <= hi[*a])).map(|(s, _)| s).collect();
        // Slices of all bars in a row: bar, share of its length, and the material with its middle. Then every gap between two slices with material.
        let (pu, pv) = (points(u, lo[u], hi[u]), points(v, lo[v], hi[v])); let mut slices: Vec<(usize, f64, f64, [f64; 3])> = vec![];
        for (i, w) in planes.windows(2).enumerate() { if !real.iter().zip(&reach).any(|(r, b)| *r && b.1[along] > w[0] && b.0[along] < w[1]) { slices.push((i, 1.0, 0.0, [0.0; 3])); continue; }
            for (x, wx) in points(along, w[0], w[1]) { let (mut sum, mut middle) = (0.0, [0.0; 3]); for (y, wy) in &pu { for (z, wz) in &pv { let mut r = [0.0; 3]; r[along] = x; r[u] = *y; r[v] = *z; let c = wx * wy * wz * close.iter().rfind(|s| s.shape.holds(r, 0.0)).map_or(0.0, |s| s.hold); sum += c; for a in 0..3 { middle[a] += c * r[a]; } } } slices.push((i, wx, sum, middle)); } }
        let full: Vec<usize> = (0..slices.len()).filter(|k| slices[*k].2 > 0.0).collect(); let mut open = vec![false; out.len()];
        for g in full.windows(2).filter(|g| g[1] > g[0] + 1) { let mut empty: Vec<(usize, f64)> = vec![]; for s in &slices[g[0] + 1..g[1]] { match empty.last_mut() { Some(e) if e.0 == s.0 => e.1 += s.1, _ => empty.push((s.0, s.1)) } } if empty.iter().any(|e| shut(e.0)) { continue; } open[empty.iter().fold((0, 0.0), |m, e| if e.1 > m.1 + 1e-9 { *e } else { m }).0] = true; }
        for (i, o) in out.iter_mut().enumerate() { if open[i] || shut(i) { continue; } let (mut sum, mut middle) = (0.0, [0.0; 3]); for s in slices.iter().filter(|s| s.0 == i) { sum += s.2; for a in 0..3 { middle[a] += s.3[a]; } } if sum > 0.0 { *o = Some((sum, middle.map(|m| m / sum))); } }
        out
    }
    /// Refuses probes that the equation or the sources do not have.
    pub fn check(&self, e: &Equation) -> Result<(), String> {
        for q in &self.probes { if let Probe::Voltage { axis, .. } | Probe::Field { axis, .. } | Probe::Current { axis, .. } | Probe::Force { axis } | Probe::Torque { axis, .. } = q { if *axis > 2 { return Err("A probe needs an axis: 0, 1 or 2.".into()); } } }
        for q in &self.probes { match q {
            Probe::Value { .. } if e.operator == Operator::Curl => return Err(format!("The equation “{}” has no value on the nodes to probe.", e.name)),
            Probe::Source { number } if *number >= self.sources.len() => return Err(format!("There is no source {number} to probe.")),
            Probe::Force { .. } | Probe::Torque { .. } | Probe::Heat {} | Probe::Resistance { .. } | Probe::Inductance { .. } | Probe::Field { quantity: Quantity::Current, .. } if !e.quiet() => return Err(format!("The equation “{}” has no currents in a material, and so no force, torque, heat, current density or change of a coil to probe.", e.name)),
            Probe::Voltage { .. } | Probe::Charge { .. } | Probe::Field { quantity: Quantity::Electric, .. } if e.quiet() => return Err(format!("The equation “{}” knows the electric field only inside a material. Probe the current density.", e.name)), _ => {} } }
        if let Some(f) = &self.frames { let bad = |q: &Quantity| match q { Quantity::Current => !e.quiet(), Quantity::Electric => e.quiet(), Quantity::Value => e.operator == Operator::Curl, Quantity::Magnetic => false }; if let Some(q) = f.quantities.iter().find(|q| bad(q)) { return Err(format!("The equation “{}” has no field “{q:?}” to store.", e.name)); } }
        if self.probes.iter().any(|q| matches!(q, Probe::Resistance { .. } | Probe::Inductance { .. })) && !["tone", "slot"].contains(&self.method.as_str()) { return Err("Only the methods “tone” and “slot” know what a coil notices.".into()); }
        if self.fill.iter().any(|s| s.flaw) && !["tone", "slot"].contains(&self.method.as_str()) { return Err("Only the methods “tone” and “slot” take a flaw. Leave out “flaw” for an empty place.".into()); }
        for s in &self.fill { if e.operator == Operator::Slope && s.pass.is_none() { return Err("A material needs “pass”.".into()); } if e.quiet() && s.pass.is_some() { return Err("Magnetic materials are not possible yet: leave out “pass”.".into()); } } Ok(())
    }
    /// Refuses a flaw that conducts or that does not lie inside one material.
    pub fn flaws(&self) -> Result<(), String> {
        for (i, s) in self.fill.iter().enumerate().filter(|(_, s)| s.flaw) { let (lo, hi) = s.shape.bounds(); let slack = 1e-9 * (0..3).map(|a| hi[a] - lo[a]).fold(0.0, f64::max); let below = |r: [f64; 3]| self.fill[..i].iter().rposition(|o| o.shape.holds(r, slack)); let own = below(s.shape.middle());
            if s.hold != 0.0 || own.is_none_or(|k| self.fill[k].hold <= 0.0 || self.fill[k].flaw) || (0..8).any(|k| below(std::array::from_fn(|a| if k >> a & 1 == 1 { hi[a] } else { lo[a] })) != own) { return Err("A flaw is an empty place inside one material.".into()); } }
        if self.probes.iter().any(|q| matches!(q, Probe::Resistance { flaw: true } | Probe::Inductance { flaw: true })) && !self.fill.iter().any(|s| s.flaw) { return Err("There is no flaw whose effect could be probed.".into()); } Ok(())
    }
    /// Refuses parts of a problem that a method would leave out without a word. `uses` names what it can take.
    pub fn only(&self, uses: &[&str]) -> Result<(), String> {
        let has = [("metal", !self.metal.is_empty()), ("sources", !self.sources.is_empty()), ("magnets", !self.magnets.is_empty()), ("fill", !self.fill.is_empty()), ("held", !self.held.is_empty()), ("supply", !self.supply.is_empty()), ("start", self.start != 0.0), ("step", self.step != 0.0), ("duration", self.duration != 0.0), ("pace", self.pace != safe()), ("energy", self.energy > 0), ("scan", !self.scan.is_empty())];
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
pub struct Fill { pub shape: Shape, /** For heat: J/(m³·K). For currents: S/m. */ #[serde(default)] pub hold: f64, /** For heat: W/(m·K). */ #[serde(default)] pub pass: Option<f64>,
    /** An empty place inside a material whose effect is wanted. The methods `tone` and `slot` compare with the same material without it. */ #[serde(default)] pub flaw: bool }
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
    /// Goes up and down so many times a second, and starts at its largest value.
    Wave { value: f64, turns: f64 },
}
impl Signal {
    pub fn value(&self, t: f64) -> f64 { match *self { Signal::Steady(v) => v, Signal::Step { value, rise, at } => value * 0.5 * (1.0 + erf((t - at) / rise * 1.8123876048736465)), Signal::Pulse { value, width, at } => value * (-0.5 * ((t - at) / width).powi(2)).exp(), Signal::Wave { value, turns } => value * (2.0 * std::f64::consts::PI * turns * t).cos() } }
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
    /// Push of the magnets on all materials together, in newton.
    Force { axis: usize },
    /// Turning push about a line through `around` along an axis, in newton metres.
    Torque { axis: usize, around: [f64; 3] },
    /// Heat in all materials, in watts.
    Heat {},
    /// What the material adds to the resistance of the coil, in ohm. With `flaw`: only what the flaw changes.
    Resistance { #[serde(default)] flaw: bool },
    /// The same for its inductance, in henry.
    Inductance { #[serde(default)] flaw: bool },
}

/// Fields to keep at chosen moments, in the middle of every cell that holds one of the points of the raster.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Frames { pub times: Vec<f64>, pub quantities: Vec<Quantity>, pub x: Vec<f64>, pub y: Vec<f64>, pub z: Vec<f64> }
