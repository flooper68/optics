//! The differential equation: the one part that changes between waves, heat and fields at rest.
//!
//! Every equation here has the same form. An operator D takes the unknown `a` to a flow `b = pass · D a`, and the flow acts back through the
//! turned-around operator Dᵀ. What a method does with it is the question that is asked:
//!
//! | Method | Question | Equation |
//! | --- | --- | --- |
//! | `waves` | how it moves, with inertia (today for the curl only) | hold · ∂a/∂t = −Dᵀb + supply, ∂b/∂t = pass · D a |
//! | `spread` | how it evens out | hold · ∂a/∂t = −Dᵀ(pass · D a) + supply |
//! | `still` | where it comes to rest | Dᵀ(pass · D a) = supply |
//!
//! On the grid, D only takes differences between neighbours, so what flows out of one cell flows into the next and nothing is lost.
use super::fields::{EPS0, MU0};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Operator {
    /// Slope of a value on the nodes. The flow runs along the edges.
    Slope,
    /// Curl of a vector on the edges. The flow goes through the faces.
    Curl,
}
#[derive(Clone, Copy, Debug)]
pub struct Equation { pub name: &'static str, pub operator: Operator, /** What it takes to raise the unknown, in empty space. */ pub hold: f64, /** How easily it flows, in empty space. */ pub pass: f64 }

impl Equation {
    /// How fast a wave runs, in m/s.
    pub fn speed(&self) -> f64 { (self.pass / self.hold).sqrt() }
    /// Unknown divided by flow in a wave that runs one way. For light it is 376.7 ohm.
    pub fn ratio(&self) -> f64 { 1.0 / (self.pass * self.hold).sqrt() }
    /// Whether empty space holds nothing of a curl: then no wave runs, and only currents in a material hold the field back.
    pub fn quiet(&self) -> bool { self.operator == Operator::Curl && self.hold == 0.0 }
}

/// Every equation, by the name that a problem uses. A new one is a new line here, unless it needs a new operator.
pub const EQUATIONS: &[Equation] = &[
    // Unknown: vector potential (V·s/m) that the currents in a material make. Flow: their magnetic field. `hold` is the conductivity (S/m).
    Equation { name: "currents", operator: Operator::Curl, hold: 0.0, pass: 1.0 / MU0 },
    // Unknown: electric field (V/m). Flow: magnetic field.
    Equation { name: "maxwell", operator: Operator::Curl, hold: EPS0, pass: 1.0 / MU0 },
    // The same at one frequency, for structures lit by light. Lengths are counted in wavelengths, so both numbers are 1.
    Equation { name: "light", operator: Operator::Curl, hold: 1.0, pass: 1.0 },
    // Unknown: electric potential (V). Flow: electric displacement. `hold` plays no part at rest.
    Equation { name: "potential", operator: Operator::Slope, hold: 0.0, pass: EPS0 },
    // Unknown: temperature (K). Flow: heat. Air at rest: 1.2 kg/m³ · 1005 J/(kg·K), and 0.026 W/(m·K).
    Equation { name: "heat", operator: Operator::Slope, hold: 1206.0, pass: 0.026 },
];
pub fn equation(name: &str) -> Result<Equation, String> { EQUATIONS.iter().find(|e| e.name == name).copied().ok_or_else(|| format!("There is no equation “{name}”.")) }
