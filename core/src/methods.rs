//! Every method of this project, for light, for fields in a box and for rooms. A method is one line in [`METHODS`]:
//! its name, the equation it solves, what it takes, and the function that does it. A new method, or a trained network that replaces one, is a new line.
use crate::{beam3, boundary3, chandezon, chandezon3, crossed::{self, Rule}, elements, fdtd3, fem, fourier::{self, Variant}, grid, march3, mie, modal3, outcome::*, scatter, scene::*, sim::{room, slot, volume, equation::{equation, Equation}, mesh::Mesh, currents::Currents, problem::Side, spread::Spread, still, tone::Tone, waves::{longest, Waves}, Problem, Run}, volume3};
use serde::Serialize;

/// Light on a structure: everything a method needs. With `tap`, methods in three dimensions also return all field components at its points.
pub struct Light<'a> { pub scene: &'a Scene, pub set: &'a Settings, pub field: Option<&'a FieldRequest>, pub tap: Option<&'a mut Tap> }
pub type Answer = Result<Outcome, String>;
pub enum Takes {
    /// Structures without end along y. These methods refuse on their own what they cannot take.
    Section(&'static [Kind], fn(Light) -> Answer),
    /// Structures in three dimensions.
    Solid(&'static [Kind], fn(Light) -> Answer),
    /// Shapes, materials and sources in a box.
    Space(fn(&Problem, &Equation) -> Result<Run, String>),
    /// A room with walls, windows, air and weather.
    Room(fn(&room::Building) -> Result<room::Report, String>),
}
use Takes::*; use Kind::*;
pub struct Method { pub name: &'static str, /** Line in [`crate::sim::equation::EQUATIONS`]. */ pub equation: &'static str, pub takes: Takes }
const fn light(name: &'static str, takes: Takes) -> Method { Method { name, equation: "light", takes } }
const fn space(name: &'static str, equation: &'static str, start: fn(&Problem, &Equation) -> Result<Run, String>) -> Method { Method { name, equation, takes: Space(start) } }

const RULED: &[Kind] = &[Grating]; const LONG: &[Kind] = &[Finite]; const FLAT: &[Kind] = &[Grating, Finite]; const PATTERN: &[Kind] = &[Crossed]; const ALONE: &[Kind] = &[Body]; const DEEP: &[Kind] = &[Crossed, Body];
fn modes(l: Light, v: Variant) -> Answer { fourier::solve_scene(l.scene, v, l.set, l.field) }
fn pattern(l: Light, rule: Rule) -> Answer { crossed::solve_tapped(l.scene, rule, l.set, l.field, l.tap) }
fn layers(l: Light, style: modal3::Style) -> Answer { modal3::periodic(l.scene, style, l.set, l.field, l.tap) }
fn along(l: Light, style: march3::Style) -> Answer { march3::solve(l.scene, style, l.set, l.field, l.tap) }
fn averaged(o: Answer) -> Answer { o.map(|mut o| { o.notes.push("Approximation: each slice is replaced by an average medium, so only the zeroth order exists.".into()); o }) }
const fn only_mean(s: &Settings) -> Settings { Settings { harmonics: 0, ..*s } }

pub const METHODS: &[Method] = &[
    light("li", Section(RULED, |l| modes(l, Variant::Li))), light("li", Solid(PATTERN, |l| pattern(l, Rule::Zigzag))),
    light("laurent", Section(RULED, |l| modes(l, Variant::Laurent))), light("laurent", Solid(PATTERN, |l| pattern(l, Rule::Laurent))),
    light("normal", Solid(PATTERN, |l| pattern(l, Rule::Normal))),
    light("adaptive", Section(RULED, |l| modes(l, Variant::Adaptive))), light("adaptive", Solid(PATTERN, |l| layers(l, modal3::Style::Stretched))),
    light("aperiodic", Section(LONG, |l| modes(l, Variant::Aperiodic))), light("aperiodic", Solid(ALONE, |l| modal3::aperiodic(l.scene, l.set, l.field, l.tap))),
    light("exponential", Section(RULED, |l| modes(l, Variant::Exponential))), light("exponential", Solid(PATTERN, |l| along(l, march3::Style::Exponential))),
    light("differential", Section(RULED, |l| modes(l, Variant::Differential))), light("differential", Solid(PATTERN, |l| along(l, march3::Style::Differential))),
    light("eme", Section(RULED, |l| modes(l, Variant::FiniteDifference))), light("eme", Solid(PATTERN, |l| layers(l, modal3::Style::Elements))),
    light("chandezon", Section(RULED, |l| chandezon::solve(l.scene, l.set, l.field))), light("chandezon", Solid(PATTERN, |l| chandezon3::solve(l.scene, l.set, l.field, l.tap))),
    light("fem", Section(FLAT, |l| fem::solve(l.scene, l.set, l.field))), light("fem", Solid(DEEP, |l| elements::solve(l.scene, 3, (l.set.resolution * 0.8).max(6.0), l.set, l.field, l.tap))),
    light("fdfd", Section(FLAT, |l| grid::frequency_domain(l.scene, l.set, l.field))), light("fdfd", Solid(DEEP, |l| elements::solve(l.scene, 1, (l.set.resolution * 1.25).max(6.0), l.set, l.field, l.tap))),
    light("fdtd", Section(RULED, |l| grid::time_domain(l.scene, l.set, l.field))), light("fdtd", Solid(DEEP, |l| fdtd3::solve(l.scene, l.set, l.field, l.tap))),
    light("multipole", Section(LONG, |l| scatter::multipole(l.scene, l.field))), light("multipole", Solid(ALONE, |l| mie::solve(l.scene, l.set, l.field, l.tap))),
    light("boundary", Section(LONG, |l| scatter::boundary(l.scene, l.set, l.field))), light("boundary", Solid(ALONE, |l| boundary3::solve(l.scene, l.set, l.field, l.tap))),
    light("volume", Section(LONG, |l| scatter::volume(l.scene, l.set, l.field))), light("volume", Solid(ALONE, |l| volume3::solve(l.scene, l.set, l.field, l.tap))),
    light("effective", Section(RULED, |l| averaged(modes(Light { set: &only_mean(l.set), ..l }, Variant::Li)))),
    // Li's rules need a rectangular lattice.
    light("effective", Solid(PATTERN, |l| { let slanted = (l.scene.lattice - std::f64::consts::FRAC_PI_2).abs() > 1e-9; averaged(pattern(Light { set: &only_mean(l.set), ..l }, if slanted { Rule::Normal } else { Rule::Zigzag })) })),
    light("beam", Section(RULED, |l| grid::beam(l.scene, l.set, l.field))), light("beam", Solid(DEEP, |l| beam3::solve(l.scene, l.set, l.field, l.tap))),
    space("waves", "maxwell", |p, e| Run::new(p, Waves::new(p, e)?)),
    space("spread", "heat", |p, e| if e.quiet() { if p.step <= 0.0 { return Err("The method “spread” needs the length of a step.".into()); } if !p.scan.is_empty() { return Err("The method “spread” does not use “scan”.".into()); } Run::new(p, Currents::new(p, e)?) } else { Run::new(p, Spread::new(p, e)?) }),
    space("tone", "currents", |p, e| Run::new(p, Tone::new(p, e)?)),
    space("slot", "currents", |p, e| slot::solve(p, e).map(Run::done)),
    space("volume", "currents", |p, e| volume::solve(p, e).map(Run::done)),
    space("still", "potential", |p, e| still::solve(p, e).map(Run::done)),
    Method { name: "walls", equation: "heat", takes: Room(room::march) },
];

/// Solves a structure with light by the method of this name.
pub fn solve(name: &str, l: Light) -> Answer {
    let kind = l.scene.kind;
    for m in METHODS.iter().filter(|m| m.name == name) { match &m.takes {
        Section(_, f) if !kind.solid() => return f(l),
        Solid(kinds, f) if kind.solid() => return if kinds.contains(&kind) { f(l) } else { Err(if kind == Crossed { "This method calculates single objects, not periodic patterns." } else { "This method needs a structure that is periodic in x and y." }.into()) },
        _ => {} } }
    Err(if name == "normal" { "Normal vectors need a pattern in x and y. Use Li’s rules for a grating.".into() } else { format!("Unknown method “{name}”.") })
}
/// Starts the calculation of a box, by the method that the problem names.
pub fn start(p: &Problem) -> Result<Run, String> {
    let (usual, f) = METHODS.iter().find_map(|m| match m.takes { Space(f) if m.name == p.method => Some((m.equation, f)), _ => None }).ok_or_else(|| format!("There is no method “{}”.", p.method))?;
    let e = equation(p.equation.as_deref().unwrap_or(usual))?; p.check(&e)?;
    // Some methods do all their work here, before any step.
    let watch = crate::sim::clock::Watch::start(); let mut run = f(p, &e)?; run.report.seconds += watch.seconds(); Ok(run)
}
/// How large a calculation will be, without starting it. `steps` is counted for `waves` only and is 0 for the others.
#[derive(Serialize)] pub struct Size { cells: usize, steps: usize }
pub fn size(p: &Problem) -> Result<Size, String> {
    let m = METHODS.iter().find(|m| m.name == p.method && matches!(m.takes, Space(_))).ok_or_else(|| format!("There is no method “{}”.", p.method))?; let e = equation(p.equation.as_deref().unwrap_or(m.equation))?;
    let waves = p.method == "waves"; if waves && e.quiet() { return Err(format!("In the equation “{}” no wave runs. Use the method “spread”.", e.name)); } let mesh = Mesh::new(&p.space, if waves { Side::Open } else { Side::Metal })?; Ok(Size { cells: mesh.cells(), steps: if waves { (p.duration / longest(p, &e, &mesh) - 1e-9).ceil() as usize } else { 0 } })
}

/// One line of the table for the page.
#[derive(Serialize)] pub struct Line { name: &'static str, equation: &'static str, kinds: Vec<&'static str> }
pub fn table() -> Vec<Line> { METHODS.iter().map(|m| Line { name: m.name, equation: m.equation, kinds: match &m.takes { Section(k, _) | Solid(k, _) => k.iter().map(|k| match k { Grating => "grating", Finite => "finite", Crossed => "crossed", Body => "body" }).collect(), Space(_) => vec!["space"], Room(_) => vec!["room"] } }).collect() }
