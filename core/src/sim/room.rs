//! One room with walls, windows, air and sun: how warm it gets, and how much heating and cooling it needs.
//!
//! - Heat goes straight through each wall, layer by layer. The wall is cut into cells, finer where heat moves slowly.
//! - The air has one temperature. Every inside surface gives heat to the air, and sends heat radiation to every other surface it sees, with all reflections.
//! - The sheets of a window have one temperature each and store nothing. Each takes in its share of the sun.
//! - A step in time has two stages (Alexander 1977, second order). Fast changes die out in it at once, so a jump in the weather or in the fresh air does no harm.
//! - A day that repeats is not waited for. See [`Settle`].
//! - All flows of a step are counted with the weights of its two stages. Therefore the heat that goes in is the heat that is stored plus the heat that goes out, to the last digits.
//!
//! Air does not move inside the room, walls have no corners, and there is no moisture. What shades a window keeps off the direct sun only.
use super::{clock::{run, March, Watch}, record::Energy, sun::{self, Plate, Sheet}, views::{self, Patch}};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// A value that changes in time. Everything but `Steady` starts again after its last value.
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Series {
    Steady(f64),
    /// Values at equal distances in seconds, with straight lines between them.
    Straight { every: f64, values: Vec<f64> },
    /// Values that each hold for this many seconds.
    Held { every: f64, values: Vec<f64> },
    /// Moments and values with straight lines between them. Two values at one moment make a jump. The first moment is 0, the last is the period.
    Marks { period: f64, points: Vec<[f64; 2]> },
}
impl Series {
    fn check(&self, name: &str, step: f64) -> Result<(), String> {
        let bad = |w: &str| Err(format!("The {name} {w}.")); let whole = |t: f64| (t / step - (t / step).round()).abs() < 1e-6;
        match self {
            Series::Steady(v) => if v.is_finite() { Ok(()) } else { bad("is not a number") },
            Series::Straight { every, values } | Series::Held { every, values } => if values.is_empty() || values.iter().any(|v| !v.is_finite()) { bad("needs values, and all of them must be numbers") } else if !(every.is_finite() && *every > 0.0) { bad("needs a time between its values") } else if !whole(*every) { bad("changes in the middle of a step. Choose a step that fits into the time between its values") } else { Ok(()) },
            Series::Marks { period, points } => if points.len() < 2 || points[0][0] != 0.0 || points[points.len() - 1][0] != *period || !(*period > 0.0) || points.windows(2).any(|p| p[1][0] < p[0][0]) || points.iter().flatten().any(|v| !v.is_finite()) { bad("needs values from 0 to its period, in the order of time") } else if points.iter().any(|p| !whole(p[0])) { bad("changes in the middle of a step. Choose a step that fits into its moments") } else { Ok(()) },
        }
    }
    /// Whether it is 0 all the time.
    fn nothing(&self) -> bool { match self { Series::Steady(v) => *v == 0.0, Series::Straight { values, .. } | Series::Held { values, .. } => values.iter().all(|v| *v == 0.0), Series::Marks { points, .. } => points.iter().all(|p| p[1] == 0.0) } }
    fn lowest(&self) -> f64 { match self { Series::Steady(v) => *v, Series::Straight { values, .. } | Series::Held { values, .. } => values.iter().copied().fold(f64::MAX, f64::min), Series::Marks { points, .. } => points.iter().map(|p| p[1]).fold(f64::MAX, f64::min) } }
    fn period(&self) -> Option<f64> { match self { Series::Steady(_) => None, Series::Straight { every, values } | Series::Held { every, values } => Some(every * values.len() as f64), Series::Marks { period, .. } => Some(*period) } }
    /// The value at `t`, for a step whose middle is `mid`. At a jump, this picks the side on which the step is.
    fn at(&self, t: f64, mid: f64) -> f64 { let ahead = t - mid; match self {
        Series::Steady(v) => *v,
        Series::Held { every, values } => values[(mid / every) as usize % values.len()],
        Series::Straight { every, values } => { let i = (mid / every).floor(); let (a, b) = (values[i as usize % values.len()], values[(i as usize + 1) % values.len()]); a + (b - a) * (t / every - i) }
        Series::Marks { period, points } => { let m = mid % period; let i = points.windows(2).position(|p| p[0][0] <= m && m < p[1][0]).unwrap_or(0); let [[t0, a], [t1, b]] = [points[i], points[i + 1]]; a + (b - a) * (m + ahead - t0) / (t1 - t0) }
    } }
}

/// Whether a thermostat works in the step around `mid`.
fn works(on: &Option<Series>, mid: f64) -> bool { on.as_ref().is_none_or(|s| s.at(mid, mid) > 0.5) }

/// The six sides of the room. x goes to the east, y to the north, z up.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize)] #[serde(rename_all = "lowercase")]
pub enum Side { West, East, South, North, Floor, Ceiling }
impl Side {
    fn name(self) -> &'static str { ["west", "east", "south", "north", "floor", "ceiling"][self as usize] }
    fn azimuth(self) -> Option<f64> { [Some(270.0), Some(90.0), Some(180.0), Some(0.0), None, None][self as usize] }
    /// Width and height as seen from outside. Floor and ceiling: along x and along y.
    fn face(self, s: [f64; 3]) -> [f64; 2] { match self { Side::West | Side::East => [s[1], s[2]], Side::South | Side::North => [s[0], s[2]], _ => [s[0], s[1]] } }
    /// A rectangle on this side: left, lower, right and upper edge as seen from outside.
    fn patch(self, s: [f64; 3], [a, b, c, d]: [f64; 4]) -> Patch { let k = self as usize; let (axis, w) = (k / 2, self.face(s)[0]); let flat = if matches!(self, Side::West | Side::North) { [w - c, w - a] } else { [a, c] }; Patch { axis, at: if k % 2 == 1 { s[axis] } else { 0.0 }, range: [flat, [b, d]] } }
}

#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)]
pub struct Air { /** kg/m³ */ #[serde(default = "density")] pub density: f64, /** J/(kg·K) */ #[serde(default = "warmth")] pub heat: f64 }
fn density() -> f64 { 1.2 } fn warmth() -> f64 { 1005.0 } impl Default for Air { fn default() -> Air { Air { density: density(), heat: warmth() } } }
/// Heat radiation between the inside surfaces. All of them have one emissivity.
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Radiation { None, /** A surface sends this many W/(m²·K) to black surroundings, whatever its temperature is. Standards use 5.5. */ Given { coefficient: f64, emissivity: f64 }, /** By the fourth power of the temperature. */ Real { emissivity: f64 } }
/// Heat from a surface to the air, in W/(m²·K).
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Convect { Fixed(f64), /** For floors and ceilings: one value when the heat goes up, one when it goes down. */ Flows { up: f64, down: f64 } }
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Back { /** No heat goes through the outer face: the next room is as warm as this one. */ Adiabatic, /** Outside air by a coefficient in W/(m²·K), and the share of the sun that the face takes in. With an emissivity in `emits`, the face also sends heat to the sky and to the ground, and the coefficient is that of the air alone. */ Outside { coefficient: f64, absorbs: f64, #[serde(default)] emits: Option<f64> }, /** Something with its own temperature. */ Held { coefficient: f64, value: Series } }
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)]
pub struct Wall {
    pub side: Side, /** Left, lower, right and upper edge as seen from outside. Without it, the wall is the whole side. */ pub part: Option<[f64; 4]>,
    /// From the inside to the outside: thickness in m, conductivity in W/(m·K), density in kg/m³, specific heat in J/(kg·K).
    pub layers: Vec<[f64; 4]>, pub convect: Convect, pub back: Back, /** Heat put on the inside face, W/m². */ pub warmed: Option<Series>, /** Share of the sun that the inside face sends back. It matters when the sun meets the floor first. */ #[serde(default = "reflects")] pub reflects: f64,
}
fn reflects() -> f64 { 0.4 }
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)]
pub struct Window {
    pub side: Side, /** Left and lower edge as seen from outside. */ pub at: [f64; 2], pub size: [f64; 2], /** From the outside to the inside. */ pub sheets: Vec<Sheet>, /** m²·K/W: from the outside air to the first sheet, then from sheet to sheet. */ pub gaps: Vec<f64>, pub convect: Convect,
    /** Things that shade the window. They need a sun from the sky, and they keep off its direct light only, not the light of the sky. */ #[serde(default)] pub plates: Vec<Plate>,
    /// Emissivity of the outer face, as for a wall.
    #[serde(default)] pub emits: Option<f64>,
}
fn one() -> f64 { 1.0 }
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)] pub struct Weather { pub air: Series, pub sun: Sun, /** Heat radiation of the sky on level ground, W/m². The ground is as warm as the air. */ pub glow: Option<Series> }
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Sun { None, /** All sun on each outside face, W/m². */ Given(BTreeMap<Side, Series>), Sky(Sky) }
/// Sun and sky as a weather station measures them. The sky is equally bright everywhere.
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)]
pub struct Sky { pub latitude: f64, /** With these two, time is that of the clock. Without them, it is that of the sun. */ pub longitude: Option<f64>, pub zone: Option<f64>, /** Day of the year at the start. */ #[serde(default = "one")] pub day: f64, /** Direct sun on a surface that faces it, W/m². */ pub normal: Series, /** On level ground, W/m². */ pub diffuse: Series, /** Share of the light that the ground sends back. */ pub ground: f64 }
/// Where the sun goes that came through the windows. A share warms the air at once.
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Sunshine { /** Every wall takes in the same per m². Nothing goes out again. */ Even { #[serde(default)] air: f64 }, /** The floor is hit first. What it sends back spreads through the room, and some goes out again. */ Floor { #[serde(default)] air: f64 } }
impl Default for Sunshine { fn default() -> Sunshine { Sunshine::Even { air: 0.0 } } }
/// Lamps, devices and people, in W. `air` is the share that warms the air. The rest spreads evenly over all inside surfaces.
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)] pub struct Gain { pub heat: Series, pub air: f64 }
/// Keeps the air between two temperatures with as much power as it takes. It works while `on` is above 0.5.
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)] pub struct Thermostat { pub heat: Option<Series>, pub cool: Option<Series>, pub on: Option<Series> }
#[derive(Clone, Debug, Deserialize)] #[serde(deny_unknown_fields)]
pub struct Building {
    /** Inside, in m: to the east, to the north, and up. */ pub size: [f64; 3], #[serde(default)] pub air: Air, pub radiation: Radiation, #[serde(default)] pub sunshine: Sunshine, pub walls: Vec<Wall>, #[serde(default)] pub windows: Vec<Window>, pub weather: Option<Weather>, #[serde(default)] pub gains: Vec<Gain>,
    /// Outside air that comes in, in volumes of the room per hour.
    pub fresh: Option<Series>, pub thermostat: Option<Thermostat>, /** °C, everywhere at the start. */ pub start: f64, /** Seconds. */ pub step: f64, pub duration: f64,
    /// Goes through the same time again and again, until the end is like the start. Only the last round is reported.
    #[serde(default)] pub repeat: bool, /** Size of the cells, as a share of the way that heat goes into the material in one hour. */ #[serde(default = "quarter")] pub fine: f64,
    /// Also reports the temperatures inside the walls.
    #[serde(default)] pub inside: bool,
}
fn quarter() -> f64 { 0.25 }

#[derive(Clone, Debug, Serialize)] pub struct Surface { pub side: Side, pub window: bool, /** m² */ pub area: f64, /** °C at the inside face. */ pub values: Vec<f64>,
    /** Only when asked for: m from the inside face for each point of a wall, and the temperature of each point at each moment. */ #[serde(skip_serializing_if = "Vec::is_empty")] pub places: Vec<f64>, #[serde(skip_serializing_if = "Vec::is_empty")] pub inside: Vec<Vec<f64>> }
/// The values belong to the end of each step. What a window does in the first moment after a jump of the sun is therefore not seen. `operative` is the mean of the air and of all surfaces by area, as people feel it.
#[derive(Clone, Debug, Serialize)]
pub struct Report { pub cells: usize, pub steps: usize, /** Times the room went through the same time. */ pub rounds: usize, pub seconds: f64, /** Seconds. */ pub times: Vec<f64>, pub air: Vec<f64>, pub operative: Vec<f64>, pub surfaces: Vec<Surface>, /** W, mean of the step. Cooling is negative. */ pub power: Vec<f64>, /** kWh */ pub heating: f64, pub cooling: f64,
    /// Of the reported time. `given` holds sun, gains and heating. `heat` is what the cooling took out. `left` went through walls and windows and with the air.
    pub energy: Energy }

/// Solves a room at once.
pub fn solve(b: &Building) -> Result<Report, String> { let m = crate::methods::METHODS.iter().find_map(|m| match m.takes { crate::methods::Takes::Room(f) => Some(f), _ => None }).ok_or("There is no method for rooms.")?; m(b) }

/// Share of the second stage in the step.
const G: f64 = 1.0 - std::f64::consts::FRAC_1_SQRT_2;
const SIGMA: f64 = 5.670374419e-8; const ZERO: f64 = 273.15;
/// Rounds after which a room that still changes is given up, and the change of a round in °C that counts as none.
/// It is far below what anybody needs: a room that loses a ten-thousandth of its heat in a round is then still within 0.0001 °C.
const ROUNDS: usize = 1000; const SETTLED: f64 = 1e-8;
/// Finds the state that a round gives back unchanged. Just waiting takes years for a well insulated room. So it learns from the last rounds how a different start changes the end, and goes straight to where the change should vanish (Anderson 1965).
#[derive(Default)] struct Settle { /** Changes of the start, and of what the round added to it. */ pairs: Vec<(Vec<f64>, Vec<f64>)>, last: Option<(Vec<f64>, Vec<f64>)>, best: f64, /** Rounds without getting closer, and rounds that it only waits. */ stuck: usize, wait: usize, closest: f64, thermostat: bool }
impl Settle {
    fn next(&mut self, x: Vec<f64>, end: &[f64]) -> Vec<f64> {
        let minus = |a: &[f64], b: &[f64]| -> Vec<f64> { a.iter().zip(b).map(|(a, b)| a - b).collect() }; let dot = |a: &[f64], b: &[f64]| -> f64 { a.iter().zip(b).map(|(a, b)| a * b).sum() }; let r = minus(end, &x); let size = dot(&r, &r).sqrt();
        // A thermostat can make a jump go wrong. Then it forgets what it learned and waits for a round.
        if let Some((x0, r0)) = &self.last { if size > 10.0 * self.best { self.pairs.clear(); } else { self.pairs.push((minus(&x, x0), minus(&r, r0))); if self.pairs.len() > 20 { self.pairs.remove(0); } } } self.best = if self.pairs.is_empty() { size } else { self.best.min(size) };
        // With a thermostat it can also run in circles. Then it waits for some days, like a real room.
        self.stuck = if size < 0.9 * self.closest { self.closest = size; 0 } else { self.stuck + 1 }; if self.thermostat && self.stuck > 40 { self.stuck = 0; self.wait = 150; } if self.wait > 0 { self.wait -= 1; self.pairs.clear(); self.last = None; self.best = f64::INFINITY; return end.to_vec(); }
        let (mut base, mut to): (Vec<(Vec<f64>, Vec<f64>)>, Vec<f64>) = (vec![], end.to_vec());
        for (dx, dr) in self.pairs.iter().rev() { let (mut p, mut q) = (dx.clone(), dr.clone()); let full = dot(&q, &q).sqrt(); for _ in 0..2 { for (bp, bq) in &base { let c = dot(&q, bq); for i in 0..q.len() { p[i] -= c * bp[i]; q[i] -= c * bq[i]; } } } let left = dot(&q, &q).sqrt(); if left <= 1e-9 * full || left == 0.0 { continue; } for i in 0..q.len() { p[i] /= left; q[i] /= left; } base.push((p, q)); }
        for (p, q) in &base { let c = dot(&r, q); for i in 0..to.len() { to[i] -= c * (p[i] + q[i]); } }
        self.last = Some((x, r)); if to.iter().zip(end).all(|(a, b)| (a - b).abs() < 500.0 && *a > -ZERO) { to } else { end.to_vec() }
    }
}

/// What a black face sends, in W/m².
fn black(t: f64) -> f64 { SIGMA * (t + ZERO).powi(4) }
/// A wall or a window: a row of points from the inside face to the outside face.
struct Slab { side: Side, /** m from the inside face for each point of a wall. */ places: Vec<f64>, area: f64, /** J/K of each point, and W/K between neighbours. */ store: Vec<f64>, pass: Vec<f64>, /** W/K to what is behind. */ out: f64, /** Area times emissivity of the outer face, if it sends heat to the sky, and the share of the cold sky in what it sees. */ glows: Option<(f64, f64)>, /** What is left on the diagonal when the points behind are solved for. */ rest: Vec<f64> }
impl Slab {
    fn new(side: Side, area: f64, store: Vec<f64>, pass: Vec<f64>, out: f64, emits: Option<f64>, step: f64) -> Slab {
        // An upright wall sees half of the sky. Near the ground the sky is almost as warm as the air, so less than half counts: f·√f, after Walton (1983).
        let glows = emits.map(|e| (e * area, match side { Side::Ceiling => 1.0, Side::Floor => 0.0, _ => 0.5f64.powf(1.5) })); let mut s = Slab { side, area, store, pass, out, glows, rest: vec![], places: vec![] }; s.rest = s.left(out, step); s
    }
    fn left(&self, out: f64, step: f64) -> Vec<f64> { let n = self.store.len(); let mut rest = vec![0.0; n]; for i in (0..n).rev() { rest[i] = self.store[i] / (G * step) + if i > 0 { self.pass[i - 1] } else { 0.0 } + if i + 1 < n { self.pass[i] - self.pass[i] * self.pass[i] / rest[i + 1] } else { out }; } rest }
    /// Heat in W that leaves the outer face at this temperature.
    fn leaves(&self, t: f64, behind: f64, glow: f64) -> f64 { self.out * (t - behind) + self.glows.map_or(0.0, |(a, sky)| a * (black(t) - sky * glow - (1.0 - sky) * black(behind))) }
}
/// Everything that acts on the room in one stage, in W and °C.
#[derive(Clone, Default)] struct Acts { /** On each point of each slab. */ on: Vec<Vec<f64>>, air: f64, outside: f64, behind: Vec<f64>, /** Heat radiation of the sky, W/m². */ glow: f64, /** W/K of the fresh air. */ fresh: f64, given: f64, /** Sun that went out again through a window. */ lost: f64 }
#[derive(Clone)] struct State { slabs: Vec<Vec<f64>>, air: f64 }
impl State { fn flat(&self) -> Vec<f64> { self.slabs.iter().flatten().copied().chain([self.air]).collect() } fn fill(&mut self, v: &[f64]) { for (t, v) in self.slabs.iter_mut().flatten().chain([&mut self.air]).zip(v) { *t = *v; } } }
struct Room<'a> { b: &'a Building, slabs: Vec<Slab>, /** J/K */ air: f64, /** Exchange of heat radiation, m². */ sees: Vec<Vec<f64>>, /** Where 1 W of sun in the room goes: every point, the air, and out again. */ spread: (Vec<Vec<f64>>, f64, f64), /** Diffuse light on each window. */ haze: Vec<sun::Split>, steps: usize, now: State, power: f64, energy: Energy }

fn positive(v: &[f64]) -> bool { v.iter().all(|v| v.is_finite() && *v > 0.0) } fn share(v: f64) -> bool { (0.0..=1.0).contains(&v) }
impl Building {
    /// Every series with its name.
    fn series(&self) -> Vec<(&'static str, &Series)> {
        let mut s = vec![]; if let Some(w) = &self.weather { s.push(("outside air", &w.air)); s.extend(w.glow.iter().map(|g| ("heat radiation of the sky", g))); match &w.sun { Sun::None => {} Sun::Given(m) => s.extend(m.values().map(|v| ("sun", v))), Sun::Sky(k) => s.extend([("direct sun", &k.normal), ("diffuse sun", &k.diffuse)]) } }
        for w in &self.walls { if let Back::Held { value, .. } = &w.back { s.push(("temperature behind a wall", value)); } s.extend(w.warmed.iter().map(|v| ("heat on a wall", v))); }
        s.extend(self.gains.iter().map(|g| ("heat of a gain", &g.heat))); s.extend(self.fresh.iter().map(|f| ("fresh air", f))); if let Some(t) = &self.thermostat { s.extend([("heating temperature", &t.heat), ("cooling temperature", &t.cool), ("time of the thermostat", &t.on)].into_iter().filter_map(|(n, s)| s.as_ref().map(|s| (n, s)))); } s
    }
    fn check(&self) -> Result<(), String> {
        let no = |w: String| Err(w); let near = |v: f64| (v - v.round()).abs() < 1e-6;
        if !positive(&self.size) { return no("The room needs a size in all three directions.".into()); } if !positive(&[self.step, self.duration]) || !near(self.duration / self.step) { return no("The duration must be a whole number of steps, and the step must be longer than 0.".into()); }
        if !positive(&[self.fine]) || self.fine > 4.0 { return no("The size of the cells must be above 0 and at most 4.".into()); } if !(self.start.is_finite() && self.start >= -ZERO && self.air.density >= 0.0 && self.air.heat >= 0.0 && (self.air.density * self.air.heat).is_finite()) { return no("The start temperature must be possible, and the air must have a density and a heat of its own that are not below 0.".into()); }
        for (name, s) in self.series() { s.check(name, self.step)?; let low = match name { "sun" | "direct sun" | "diffuse sun" | "heat radiation of the sky" | "fresh air" => 0.0, "outside air" | "temperature behind a wall" | "heating temperature" | "cooling temperature" => -ZERO, _ => f64::MIN }; if s.lowest() < low { return no(format!("The {name} cannot be below {low}.")); } if let (true, Some(p)) = (self.repeat, s.period()) { if !near(self.duration / p) { return no(format!("The time that repeats must hold a whole number of periods of the {name}.")); } } }
        if !match self.radiation { Radiation::None => true, Radiation::Given { coefficient, emissivity } => positive(&[coefficient]) && (0.001..=1.0).contains(&emissivity), Radiation::Real { emissivity } => (0.001..=1.0).contains(&emissivity) } { return no("Heat radiation needs an emissivity between 0.001 and 1, and a coefficient above 0.".into()); }
        let (Sunshine::Even { air } | Sunshine::Floor { air }) = self.sunshine; if !share(air) || self.gains.iter().any(|g| !share(g.air)) { return no("The share of sun or gains that goes to the air must be between 0 and 1.".into()); }
        let convect = |c: &Convect, side: Side| match c { Convect::Fixed(h) => if positive(&[*h]) { Ok(()) } else { Err(format!("The heat from the {} to the air must be above 0.", side.name())) }, Convect::Flows { up, down } => if side.azimuth().is_some() { Err(format!("Only a floor or a ceiling can have flows up and down, not the {} side.", side.name())) } else if positive(&[*up, *down]) { Ok(()) } else { Err(format!("The heat from the {} to the air must be above 0.", side.name())) } };
        let outside = |side: Side| -> Result<(), String> { let Some(w) = &self.weather else { return Err(format!("The {} side meets the outside air, so the room needs weather.", side.name())); }; if side != Side::Floor { if let Sun::Given(m) = &w.sun { if !m.contains_key(&side) { return Err(format!("The sun on the {} side is missing.", side.name())); } } } Ok(()) };
        let glows = |e: &Option<f64>| -> Result<(), String> { match e { Some(e) if !(positive(&[*e]) && *e <= 1.0) => Err("The emissivity of an outside face must be above 0 and at most 1.".into()), Some(_) if self.weather.as_ref().unwrap().glow.is_none() => Err("A face that sends heat to the sky needs the heat radiation of the sky.".into()), _ => Ok(()) } };
        for w in &self.walls { let name = w.side.name(); convect(&w.convect, w.side)?; if w.layers.is_empty() || w.layers.iter().any(|l| !positive(&l[..2]) || !(l[2] >= 0.0 && l[3] >= 0.0 && (l[2] * l[3]).is_finite())) { return no(format!("Each layer of the {name} needs a thickness and a conductivity above 0.")); } if !share(w.reflects) { return no(format!("The {name} must send back between 0 and 1 of the sun.")); }
            match &w.back { Back::Adiabatic => {} Back::Outside { coefficient, absorbs, emits } => { outside(w.side)?; glows(emits)?; if !positive(&[*coefficient]) || !share(*absorbs) { return no(format!("The outside of the {name} needs a coefficient above 0 and a share of the sun between 0 and 1.")); } } Back::Held { coefficient, .. } => if !positive(&[*coefficient]) { return no(format!("The outside of the {name} needs a coefficient above 0.")); } } }
        for w in &self.windows { let name = w.side.name(); outside(w.side)?; glows(&w.emits)?; convect(&w.convect, w.side)?; if w.sheets.is_empty() || w.gaps.len() != w.sheets.len() || !positive(&w.gaps) { return no(format!("The window on the {name} side needs as many gaps as sheets, each with a resistance above 0.")); } for s in &w.sheets { s.check()?; }
            if w.side == Side::Floor { return no("A window cannot be in the floor.".into()); } if w.sheets.iter().any(|s| matches!(s, Sheet::Glass { .. })) && matches!(self.weather.as_ref().unwrap().sun, Sun::Given(_)) { return no("Real glass needs to know where the sun stands. Give the sun as a sky.".into()); }
            if !w.plates.is_empty() && (!matches!(self.weather.as_ref().unwrap().sun, Sun::Sky(_)) || w.side.azimuth().is_none()) { return no("Shadows need a window in an upright wall and a sun from the sky.".into()); }
            if w.plates.iter().any(|[o, a, b]| o.iter().chain(a).chain(b).any(|v| !v.is_finite()) || [0.0, a[2], b[2], a[2] + b[2]].iter().any(|d| o[2] + d < -1e-9)) { return no("Something that shades a window must be in front of its wall.".into()); } }
        if let Some(Weather { sun: Sun::Sky(s), .. }) = &self.weather { if self.step > 3600.0 { return no("The sun moves too far in one step. With a sun from the sky, a step can be one hour at most.".into()); } if self.repeat && !near(self.duration / 86400.0) { return no("With a sun from the sky, the time that repeats must be whole days.".into()); } if s.longitude.is_some() != s.zone.is_some() { return no("The clock needs both a longitude and a time zone.".into()); } if !(s.latitude.abs() <= 90.0 && share(s.ground) && [s.day, s.longitude.unwrap_or(0.0), s.zone.unwrap_or(0.0)].iter().all(|v| v.is_finite())) { return no("The sky needs a latitude, and a share of light that the ground sends back.".into()); } }
        if self.fresh.is_some() && self.weather.is_none() { return no("Fresh air needs weather.".into()); } if self.fresh.as_ref().is_some_and(|f| !f.nothing()) && self.air.density * self.air.heat == 0.0 { return no("Fresh air carries no heat when the air has no density or no heat of its own.".into()); }
        if let Some(Weather { sun: Sun::Given(m), .. }) = &self.weather { if m.get(&Side::Floor).is_some_and(|s| !s.nothing()) { return no("The sun cannot shine on the floor from below.".into()); } }
        if let Some(Thermostat { heat: Some(h), cool: Some(c), on }) = &self.thermostat { for n in 0..(self.duration / self.step).round() as usize { let (a, b) = (n as f64 * self.step, (n + 1) as f64 * self.step); let mid = (a + b) / 2.0; if works(on, mid) && [a, b].iter().any(|t| h.at(*t, mid) > c.at(*t, mid) + 1e-9) { return no("The heating temperature must not be above the cooling temperature.".into()); } } } Ok(())
    }
    /// The rectangles of every wall and window. Walls on one side must fill it once, and each window lies in one wall.
    fn shapes(&self) -> Result<Vec<Vec<Patch>>, String> {
        const E: f64 = 1e-9; let s = self.size; let (mut walls, mut holes): (Vec<[f64; 4]>, Vec<Vec<[f64; 4]>>) = (vec![], vec![vec![]; self.walls.len()]); let over = |a: &[f64; 4], b: &[f64; 4]| a[0].max(b[0]) + E < a[2].min(b[2]) && a[1].max(b[1]) + E < a[3].min(b[3]);
        for w in &self.walls { let [x, y] = w.side.face(s); let p = w.part.unwrap_or([0.0, 0.0, x, y]); if !(p[0] >= -E && p[1] >= -E && p[2] <= x + E && p[3] <= y + E && p[0] < p[2] && p[1] < p[3]) { return Err(format!("A part of the {} does not lie on it.", w.side.name())); } walls.push(p); }
        for side in [Side::West, Side::East, Side::South, Side::North, Side::Floor, Side::Ceiling] { let on: Vec<&[f64; 4]> = self.walls.iter().zip(&walls).filter(|(w, _)| w.side == side).map(|(_, p)| p).collect(); let [x, y] = side.face(s); let area: f64 = on.iter().map(|p| (p[2] - p[0]) * (p[3] - p[1])).sum(); if (area / (x * y) - 1.0).abs() > 1e-6 || on.iter().enumerate().any(|(i, a)| on[..i].iter().any(|b| over(a, b))) { return Err(format!("The walls must cover the {} once, without holes. Windows are cut out of them.", side.name())); } }
        let mut panes = vec![]; for w in &self.windows { let p = [w.at[0], w.at[1], w.at[0] + w.size[0], w.at[1] + w.size[1]]; let home = (0..walls.len()).find(|i| self.walls[*i].side == w.side && walls[*i][0] <= p[0] + E && walls[*i][1] <= p[1] + E && walls[*i][2] >= p[2] - E && walls[*i][3] >= p[3] - E); let Some(i) = home.filter(|_| positive(&w.size)) else { return Err(format!("A window does not fit into one wall on the {} side.", w.side.name())); }; if holes[i].iter().any(|h| over(h, &p)) { return Err("Two windows overlap.".into()); } holes[i].push(p); panes.push(vec![w.side.patch(s, p)]); }
        // A wall with windows is cut along the edges of all its windows.
        let mut all: Vec<Vec<Patch>> = vec![]; for (i, p) in walls.iter().enumerate() { let cuts = |a: usize| { let mut c: Vec<f64> = [p[a], p[a + 2]].into_iter().chain(holes[i].iter().flat_map(|h| [h[a], h[a + 2]])).collect(); c.sort_by(f64::total_cmp); c.dedup_by(|a, b| (*a - *b).abs() < E); c }; let (x, y) = (cuts(0), cuts(1));
            let left: Vec<Patch> = x.windows(2).flat_map(|x| y.windows(2).map(move |y| [x[0], y[0], x[1], y[1]])).filter(|c| !holes[i].iter().any(|h| over(h, c))).map(|c| self.walls[i].side.patch(s, c)).collect(); if left.is_empty() { return Err(format!("A window leaves nothing of the wall on the {} side.", self.walls[i].side.name())); } all.push(left); }
        all.extend(panes); Ok(all)
    }
}
impl<'a> Room<'a> {
    fn new(b: &'a Building) -> Result<Room<'a>, String> {
        b.check()?; let shapes = b.shapes()?; let areas: Vec<f64> = shapes.iter().map(|s| s.iter().map(Patch::area).sum()).collect(); let mut slabs = vec![];
        for (w, a) in b.walls.iter().zip(&areas) { let (mut store, mut pass, mut places) = (vec![0.0], vec![], vec![0.0]);
            for [d, k, r, c] in &w.layers { let n = if r * c > 0.0 { (d / (b.fine * (k / (r * c) * 3600.0).sqrt())).ceil().max(1.0) } else { 1.0 }; if n > 2000.0 { return Err("A layer needs more than 2000 cells. Choose larger cells.".into()); } let half = a * r * c * d / n / 2.0; for _ in 0..n as usize { *store.last_mut().unwrap() += half; store.push(half); pass.push(a * k * n / d); places.push(places[places.len() - 1] + d / n); } }
            slabs.push(Slab::new(w.side, *a, store, pass, match &w.back { Back::Adiabatic => 0.0, Back::Outside { coefficient, .. } | Back::Held { coefficient, .. } => a * coefficient }, if let Back::Outside { emits, .. } = &w.back { *emits } else { None }, b.step)); slabs.last_mut().unwrap().places = places; }
        // A window is a row of sheets, counted from the inside like a wall.
        for (w, a) in b.windows.iter().zip(&areas[b.walls.len()..]) { slabs.push(Slab::new(w.side, *a, vec![0.0; w.sheets.len()], w.gaps[1..].iter().rev().map(|r| a / r).collect(), a / w.gaps[0], w.emits, b.step)); }
        let table = views::table(&shapes); let sees = match b.radiation { Radiation::None => vec![vec![0.0; areas.len()]; areas.len()], Radiation::Given { emissivity, .. } | Radiation::Real { emissivity } => views::exchange(&table, &areas, emissivity) };
        let now = State { slabs: slabs.iter().map(|s| vec![b.start; s.store.len()]).collect(), air: b.start }; let spread = Room::spread(b, &slabs, &table);
        Ok(Room { b, air: b.air.density * b.air.heat * b.size.iter().product::<f64>(), sees, spread, haze: b.windows.iter().map(|w| sun::haze(&w.sheets)).collect(), steps: (b.duration / b.step).round() as usize, now, power: 0.0, energy: Energy::default(), slabs })
    }
    /// Where 1 W of sun goes that came through a window.
    fn spread(b: &Building, slabs: &[Slab], table: &[Vec<f64>]) -> (Vec<Vec<f64>>, f64, f64) {
        let mut on: Vec<Vec<f64>> = slabs.iter().map(|s| vec![0.0; s.store.len()]).collect(); let walls = b.walls.len(); let part = |pick: &dyn Fn(usize) -> bool| -> Vec<f64> { let sum: f64 = (0..walls).filter(|i| pick(*i)).map(|i| slabs[i].area).sum(); (0..slabs.len()).map(|i| if i < walls && pick(i) { slabs[i].area / sum } else { 0.0 }).collect() };
        match b.sunshine { Sunshine::Even { air } => { for (o, p) in on.iter_mut().zip(part(&|_| true)) { o[0] = (1.0 - air) * p; } (on, air, 0.0) }
            Sunshine::Floor { air } => { let inward: Vec<sun::Split> = b.windows.iter().map(|w| sun::haze(&w.sheets.iter().rev().cloned().collect::<Vec<_>>())).collect(); let mut lost = 0.0; let mut hit: Vec<f64> = part(&|i| b.walls[i].side == Side::Floor).iter().map(|p| p * (1.0 - air)).collect();
                // Each round follows the light to the next surface.
                for _ in 0..500 { let leaves: Vec<f64> = hit.iter().enumerate().map(|(i, h)| if i < walls { on[i][0] += h * (1.0 - b.walls[i].reflects); h * b.walls[i].reflects } else { let s = &inward[i - walls]; for (o, t) in on[i].iter_mut().zip(&s.taken) { *o += h * t; } lost += h * s.through; h * s.back() }).collect();
                    hit = (0..slabs.len()).map(|j| leaves.iter().enumerate().map(|(i, l)| l * table[i][j] / slabs[i].area).sum()).collect(); }
                // What is still under way after so many rounds is nothing, unless every surface is a mirror.
                on.iter_mut().for_each(|o| o[0] += 0.0); let rest: f64 = hit.iter().sum(); (on, air, lost + rest) } }
    }
    /// Everything that acts at the time `t` in the step around `mid`.
    fn acts(&self, t: f64, mid: f64) -> Acts {
        let b = self.b; let walls = b.walls.len(); let at = |s: &Series| s.at(t, mid); let mut a = Acts { on: self.slabs.iter().map(|s| vec![0.0; s.store.len()]).collect(), behind: vec![0.0; self.slabs.len()], ..Default::default() };
        for g in &b.gains { let w = at(&g.heat); a.given += w; a.air += w * g.air; let all: f64 = self.slabs.iter().map(|s| s.area).sum(); for (o, s) in a.on.iter_mut().zip(&self.slabs) { o[0] += w * (1.0 - g.air) * s.area / all; } }
        for (i, w) in b.walls.iter().enumerate() { if let Some(q) = &w.warmed { let q = at(q) * self.slabs[i].area; a.on[i][0] += q; a.given += q; } if let Back::Held { value, .. } = &w.back { a.behind[i] = at(value); } }
        let Some(weather) = &b.weather else { return a }; a.outside = at(&weather.air); a.glow = weather.glow.as_ref().map_or(0.0, at); for (i, s) in self.slabs.iter().enumerate() { if i >= walls || matches!(b.walls[i].back, Back::Outside { .. }) { a.behind[i] = a.outside; } debug_assert!(s.area > 0.0); }
        if let Some(f) = &b.fresh { a.fresh = at(f) * self.air / 3600.0; }
        // Direct and even light on a face, and the angle of the direct light.
        let up = match &weather.sun { Sun::Sky(s) => { let days = s.day + (mid / 86400.0).floor(); let clock = s.longitude.zip(s.zone).map_or(0.0, |(l, z)| (l - 15.0 * z) / 15.0 + sun::ahead(days)); Some((s, sun::position(s.latitude, days, mid / 3600.0 % 24.0 + clock), at(&s.normal), at(&s.diffuse))) } _ => None };
        let light = |side: Side| -> (f64, f64, f64, Option<[f64; 3]>) { match &weather.sun { Sun::None => (0.0, 0.0, 1.0, None), Sun::Given(m) => (0.0, m.get(&side).map_or(0.0, at), 1.0, None), Sun::Sky(_) => { let (s, p, normal, diffuse) = up.unwrap(); let level = normal * p[2].max(0.0) + diffuse; match side.azimuth() { None => (normal * p[2].max(0.0), diffuse, p[2].max(0.0), None), Some(z) => { let d = sun::seen(p, z); let cos = if p[2] > 0.0 { d[2].max(0.0) } else { 0.0 }; (normal * cos, diffuse / 2.0 + s.ground * level / 2.0, cos, Some(d)) } } } } };
        for (i, w) in b.walls.iter().enumerate() { if let (Back::Outside { absorbs, .. }, true) = (&w.back, w.side != Side::Floor) { let (direct, even, ..) = light(w.side); let q = absorbs * (direct + even) * self.slabs[i].area; *a.on[i].last_mut().unwrap() += q; a.given += q; } }
        for (k, w) in b.windows.iter().enumerate() { let i = walls + k; let area = self.slabs[i].area; let (direct, even, cos, from) = light(w.side); let direct = match from { Some(d) if direct > 0.0 && !w.plates.is_empty() => direct * sun::lit([w.at[0], w.at[1], w.size[0], w.size[1]], &w.plates, d), _ => direct };
            let mut inside = 0.0; let mut add = |power: f64, s: &sun::Split| { if power > 0.0 { let n = s.taken.len(); for (j, t) in s.taken.iter().enumerate() { a.on[i][n - 1 - j] += power * t; a.given += power * t; } inside += power * s.through; } }; if direct > 0.0 { add(direct * area, &sun::beam(&w.sheets, cos)); } add(even * area, &self.haze[k]);
            a.given += inside; a.air += inside * self.spread.1; a.lost += inside * self.spread.2; for (o, s) in a.on.iter_mut().zip(&self.spread.0) { for (o, s) in o.iter_mut().zip(s) { *o += inside * s; } } }
        a
    }
    /// One stage: the temperatures after `G` steps from `from`, if `a` acts. With `held`, the air has this temperature, and the heat for it comes back in W.
    fn stage(&self, from: &State, a: &Acts, held: Option<f64>) -> Result<(State, f64), String> {
        let (n, rate) = (self.slabs.len(), 1.0 / (G * self.b.step));
        // First the points behind each face are solved for, from the outside. One equation for the face stays. An outer face that sends heat to the sky follows a curve, so its slab is done again in each round.
        let sweep = |i: usize, far: f64| -> (Vec<f64>, Option<Vec<f64>>) { let s = &self.slabs[i]; let m = s.store.len(); let mut p: Vec<f64> = (0..m).map(|j| s.store[j] * rate * from.slabs[i][j] + a.on[i][j]).collect(); p[m - 1] += s.out * a.behind[i];
            let own = s.glows.map(|(area, sky)| { let slope = 4.0 * SIGMA * (far + ZERO).powi(3); p[m - 1] += area * (sky * a.glow + (1.0 - sky) * black(a.behind[i]) - black(far) + slope * far); s.left(s.out + area * slope, self.b.step) }); let rest = own.as_ref().unwrap_or(&s.rest); for j in (0..m - 1).rev() { p[j] += s.pass[j] / rest[j + 1] * p[j + 1]; } (p, own) };
        let mut far: Vec<f64> = from.slabs.iter().map(|s| s[s.len() - 1]).collect(); let mut swept: Vec<_> = (0..n).map(|i| sweep(i, far[i])).collect(); let row = |i: usize, (p, own): &(Vec<f64>, Option<Vec<f64>>), t: f64| -> Vec<f64> { let (s, rest) = (&self.slabs[i], own.as_ref().unwrap_or(&self.slabs[i].rest)); let mut v = vec![t]; for j in 1..p.len() { v.push((p[j] + s.pass[j - 1] * v[j - 1]) / rest[j]); } v };
        let mut t: Vec<f64> = from.slabs.iter().map(|s| s[0]).collect(); let mut air = held.unwrap_or(from.air); let mut power = 0.0;
        // Heat radiation follows a curve, and the flow to the air can turn round. So this is solved again until nothing changes.
        for round in 0.. { if round == 60 { return Err("The temperatures of the surfaces do not settle.".into()); }
            let to: Vec<f64> = (0..n).map(|i| { let c = if i < self.b.walls.len() { &self.b.walls[i].convect } else { &self.b.windows[i - self.b.walls.len()].convect }; self.slabs[i].area * match c { Convect::Fixed(h) => *h, Convect::Flows { up, down } => if (t[i] > air) == (self.slabs[i].side == Side::Floor) { *up } else { *down } } }).collect();
            // What a black face sends: slope and value at 0 °C of the straight line through the temperature of the last round.
            let sends: Vec<[f64; 2]> = t.iter().map(|t| match self.b.radiation { Radiation::None => [0.0, 0.0], Radiation::Given { coefficient, emissivity } => [coefficient / emissivity, 0.0], Radiation::Real { .. } => { let k = t + ZERO; [4.0 * SIGMA * k.powi(3), SIGMA * k.powi(4) - 4.0 * SIGMA * k.powi(3) * t] } }).collect();
            let mut m = vec![vec![0.0; n + 2]; n + 1]; for i in 0..n { m[i][i] = swept[i].1.as_ref().unwrap_or(&self.slabs[i].rest)[0] + to[i]; m[i][n] = -to[i]; m[i][n + 1] = swept[i].0[0]; for j in 0..n { let k = self.sees[i][j]; m[i][i] += k * sends[i][0]; m[i][j] -= k * sends[j][0]; m[i][n + 1] += k * (sends[j][1] - sends[i][1]); } m[n][i] = -to[i]; }
            let (whole, gets) = (self.air * rate + a.fresh + to.iter().sum::<f64>(), self.air * rate * from.air + a.fresh * a.outside + a.air); if let Some(h) = held { m[n] = vec![0.0; n + 2]; m[n][n] = 1.0; m[n][n + 1] = h; } else { m[n][n] = whole; m[n][n + 1] = gets; }
            let next = line_up(m).ok_or("The room has no single answer. Something in it neither stores nor passes on heat.")?; let mut change = next[..n].iter().zip(&t).map(|(a, b)| (a - b).abs()).fold((next[n] - air).abs(), f64::max);
            t.copy_from_slice(&next[..n]); air = next[n]; if held.is_some() { power = whole * air - gets - to.iter().zip(&t).map(|(h, t)| h * t).sum::<f64>(); } for i in (0..n).filter(|i| self.slabs[*i].glows.is_some()) { let end = *row(i, &swept[i], t[i]).last().unwrap(); change = change.max((end - far[i]).abs()); if (end - far[i]).abs() >= 1e-9 { far[i] = end; swept[i] = sweep(i, end); } } if change.is_nan() { return Err("The calculation became unstable.".into()); } if change < 1e-9 { break; } }
        let slabs = (0..n).map(|i| row(i, &swept[i], t[i])).collect(); Ok((State { slabs, air }, power))
    }
    /// Both stages. `held` gives the temperature of the air in each. Returns the new state, the state between, and the mean power.
    fn both(&self, a: &[Acts; 2], held: Option<[f64; 2]>) -> Result<(State, State, f64), String> {
        let (one, p) = self.stage(&self.now, &a[0], held.map(|h| h[0]))?; let on = |x: f64, y: f64| x + (1.0 - G) / G * (y - x); let from = State { slabs: self.now.slabs.iter().zip(&one.slabs).map(|(x, y)| x.iter().zip(y).map(|(x, y)| on(*x, *y)).collect()).collect(), air: on(self.now.air, one.air) }; let (two, q) = self.stage(&from, &a[1], held.map(|h| h[1]))?; Ok((two, one, (1.0 - G) * p + G * q))
    }
    fn stored(&self, s: &State) -> f64 { self.air * s.air + self.slabs.iter().zip(&s.slabs).flat_map(|(b, t)| b.store.iter().zip(t)).map(|(c, t)| c * t).sum::<f64>() }
    fn operative(&self) -> f64 { let area: f64 = self.slabs.iter().map(|s| s.area).sum(); (self.now.air + self.slabs.iter().zip(&self.now.slabs).map(|(s, t)| s.area * t[0]).sum::<f64>() / area) / 2.0 }
}
/// Solves for the unknowns of a small table of equations. The last column is the right side.
fn line_up(mut m: Vec<Vec<f64>>) -> Option<Vec<f64>> {
    let n = m.len(); for i in 0..n { let p = (i..n).max_by(|a, b| m[*a][i].abs().total_cmp(&m[*b][i].abs()))?; if m[p][i].abs() < 1e-12 { return None; } m.swap(i, p); let (top, low) = m.split_at_mut(i + 1); for r in low { let f = r[i] / top[i][i]; if f != 0.0 { for (r, t) in r[i..].iter_mut().zip(&top[i][i..]) { *r -= f * t; } } } }
    let mut x = vec![0.0; n]; for i in (0..n).rev() { x[i] = (m[i][n] - (i + 1..n).map(|j| m[i][j] * x[j]).sum::<f64>()) / m[i][i]; } Some(x)
}
impl March for Room<'_> {
    fn dt(&self) -> f64 { self.b.step }
    fn step(&mut self, n: usize) -> Result<(), String> {
        let dt = self.b.step; let start = (n % self.steps) as f64 * dt; let mid = start + dt / 2.0; let times = [start + G * dt, start + dt]; let acts = times.map(|t| self.acts(t, mid));
        let mut found = self.both(&acts, None)?;
        if let Some(th) = self.b.thermostat.as_ref().filter(|t| works(&t.on, mid)) {
            // Free air first. If it ends too cold or too warm, the power is what holds it at the limit. A power of the wrong sign means that the air only just gets there: it stays free until the next step.
            for (limit, sign) in [(&th.heat, 1.0), (&th.cool, -1.0)] { if let Some(s) = limit { let want = times.map(|t| s.at(t, mid)); if (want[1] - found.0.air) * sign > 0.0 { let held = self.both(&acts, Some(want))?; if held.2 * sign > 0.0 { found = held; } break; } } }
        }
        let (two, one, power) = found; let e = &mut self.energy; let hold = |s: &State, a: &Acts| -> f64 { self.slabs.iter().zip(&s.slabs).zip(&a.behind).map(|((b, t), o)| b.leaves(t[t.len() - 1], *o, a.glow)).sum::<f64>() + a.fresh * (s.air - a.outside) + a.lost };
        for (w, s, a) in [(1.0 - G, &one, &acts[0]), (G, &two, &acts[1])] { e.given += w * dt * a.given; e.left += w * dt * hold(s, a); } if power > 0.0 { e.given += power * dt; } else { e.heat -= power * dt; }
        self.power = power; self.now = two; Ok(())
    }
}
/// The method of this file: cells in the walls and two stages in time.
pub fn march(b: &Building) -> Result<Report, String> {
    let watch = Watch::start(); let mut r = Room::new(b)?; let (steps, limit) = (r.steps, if b.repeat { ROUNDS } else { 1 }); let empty = || Report { cells: 0, steps: 0, rounds: 0, seconds: 0.0, times: vec![], air: vec![], operative: vec![], surfaces: vec![], power: vec![], heating: 0.0, cooling: 0.0, energy: Energy::default() };
    let mut out = empty(); let mut settle = Settle { best: f64::INFINITY, closest: f64::INFINITY, thermostat: b.thermostat.is_some(), ..Default::default() }; for round in 1..=limit {
        let before = r.now.clone(); r.energy = Energy::default(); out = empty(); out.surfaces = r.slabs.iter().enumerate().map(|(i, s)| Surface { side: s.side, window: i >= b.walls.len(), area: s.area, values: Vec::with_capacity(steps), places: if b.inside { s.places.clone() } else { vec![] }, inside: vec![] }).collect();
        run(&mut r, 0, |r, n, now| { out.times.push(now); out.air.push(r.now.air); out.operative.push(r.operative()); for (s, t) in out.surfaces.iter_mut().zip(&r.now.slabs) { s.values.push(t[0]); if !s.places.is_empty() { s.inside.push(t.clone()); } } out.power.push(r.power); let e = r.power * b.step / 3.6e6; if e > 0.0 { out.heating += e; } else { out.cooling -= e; } if !r.now.air.is_finite() { return Err(format!("The calculation became unstable at step {n}.")); } if r.now.air < -ZERO || r.now.slabs.iter().any(|t| t[0] < -ZERO) { return Err("The room gets colder than anything can be. Something takes out more heat than there is.".into()); } Ok(n < steps) })?;
        out.rounds = round; out.steps = steps * round; r.energy.stored = r.stored(&r.now) - r.stored(&before); out.energy = r.energy; if !b.repeat { break; }
        let (from, to) = (before.flat(), r.now.flat()); let change = from.iter().zip(&to).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max); if change < SETTLED { break; }
        if round == limit { return Err(format!("The room still changes after {limit} rounds: {change:.1e} °C in the last one. {}", if b.thermostat.is_some() { "The thermostat switches a little differently each time. A shorter step can help." } else { "Something may warm or cool it while nothing carries that heat away." })); } let next = settle.next(from, &to); r.now.fill(&next);
    }
    out.cells = r.slabs.iter().map(|s| s.store.len()).sum(); out.seconds = watch.seconds(); Ok(out)
}
#[cfg(test)] mod tests {
    use super::*;
    /// ASHRAE Standard 140 says how much of the sun that first meets the floor of its box ends there, and how much goes out again. Its numbers come from a shorter calculation, so they agree to a few hundredths only.
    #[test] fn sun_on_the_floor_spreads_as_in_the_standard() {
        let wall = |s: &str| serde_json::json!({"side":s,"layers":[[0.1, 0.1, 1, 1]],"convect":{"fixed":2.0},"back":"adiabatic"}); let glass = serde_json::json!({"glass":{"index":1.493,"loss":33.7,"thick":0.003048}}); let window = |x: f64| serde_json::json!({"side":"south","at":[x,0.2],"size":[3,2],"sheets":[glass,glass],"gaps":[0.1,0.2],"convect":{"fixed":2.0}});
        let b: Building = serde_json::from_value(serde_json::json!({"size":[8,6,2.7],"radiation":"none","sunshine":{"floor":{}},"walls":(["floor","ceiling","east","west","north","south"].map(wall)),"windows":[window(0.5),window(4.5)],"weather":{"air":{"steady":0},"sun":"none"},"start":0,"step":3600,"duration":3600})).unwrap();
        let (on, air, lost) = Room::new(&b).unwrap().spread; let sum: f64 = on.iter().flatten().sum::<f64>() + air + lost; assert!((sum - 1.0).abs() < 1e-12); assert!((on[0][0] - 0.642).abs() < 0.025, "{}", on[0][0]); assert_eq!(on[2][0], on[3][0]); assert!((lost + on[6].iter().chain(&on[7]).sum::<f64>() - 0.035).abs() < 0.02);
    }
}
