//! One entry point for every solver: JSON in, JSON plus a flat field array out.
use crate::{causality, cavity, coherence, crossed, material::Material, math::c64, methods::{self, Light}, outcome::*, scene::*, sim, stack, volume};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct Request { pub scene: SceneInput, pub method: String, #[serde(default)] pub settings: Settings, #[serde(default)] pub field: Option<FieldRequest>, /** Lights the picture with a beam. The powers stay those of the plane wave in its middle. */ #[serde(default)] pub beam: Option<volume::Beam>, #[serde(default)] pub periods: usize }

pub fn solve(q: &Request) -> Result<Outcome, String> { match (&q.beam, &q.field) { (Some(b), Some(_)) => volume::beam_picture(&q.scene, b, q.periods, &|s| solve_scene(s, q)), _ => solve_scene(&q.scene, q) } }
fn solve_scene(scene: &SceneInput, q: &Request) -> Result<Outcome, String> {
    if q.field.is_some_and(|f| f.plan.is_some()) && !scene.kind.solid() { return Err("A horizontal cut needs a structure in three dimensions.".into()); }
    let sc = scene.resolve()?; let (set, rq) = (&q.settings, q.field.as_ref());
    let mut o = if sc.kind.solid() { three(&sc, &q.method, set, rq, None) } else { methods::solve(&q.method, Light { scene: &sc, set, field: rq, tap: None }) }?;
    let bad = |v: Option<f64>| v.is_some_and(|v| !v.is_finite());
    if bad(o.reflected) || bad(o.transmitted) || o.scattering.as_ref().is_some_and(|s| !s.scattering.is_finite()) { return Err("The calculation became numerically unstable. Reduce the harmonics or increase the slices.".into()); }
    if sc.kind.solid() && sc.absorbs_nothing() && o.balance.is_some_and(|b| b.abs() > 0.02) && !o.notes.iter().any(|n| n.contains("balanced")) { o.notes.push(format!("Power is not balanced yet: R + T = {:.3}. Increase the resolution or the harmonics.", 1.0 - o.balance.unwrap())); }
    let warn = "Energy is not conserved"; if o.balance.is_some_and(|b| b < -0.02) && !o.notes.iter().any(|n| n.starts_with(warn) || n.contains("balanced yet")) { o.notes.push({ let sum = 1.0 - o.balance.unwrap(); format!("{warn}: R + T = {}. Do not trust this result.", if sum < 1000.0 { format!("{sum:.3}") } else { format!("{sum:.0e}") }) }); }
    Ok(o)
}

/// Structures in three dimensions. With `tap`, all six field components are returned at its points.
pub fn three(sc: &Scene, method: &str, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let mut o = methods::solve(method, Light { scene: sc, set, field: rq, tap })?; if sc.round_metal() && method != "effective" { o.notes.push("Round walls of metal converge slowly in every method here, and the methods can differ widely. Compare several of them, and several settings, before you trust a value.".into()); } Ok(o)
}

#[derive(Serialize)] #[serde(untagged)] enum Reply<T: Serialize> { Ok { ok: T }, Err { error: String } }
fn reply<T: Serialize>(r: Result<T, String>) -> String { serde_json::to_string(&match r { Ok(ok) => Reply::Ok { ok }, Err(error) => Reply::Err { error } }).unwrap_or_else(|e| format!("{{\"error\":\"{e}\"}}")) }
fn parse<'a, T: Deserialize<'a>>(s: &'a str) -> Result<T, String> { serde_json::from_str(s).map_err(|e| format!("Invalid input: {e}")) }

pub fn run(json: &str) -> (String, Vec<f32>) {
    let mut r = parse::<Request>(json).and_then(|q| solve(&q)); let data = r.as_mut().ok().and_then(|o| o.field.as_mut()).map(|f| std::mem::take(&mut f.data)).unwrap_or_default(); (reply(r), data)
}
pub fn run_volume(json: &str) -> (String, Vec<f32>) { match parse::<volume::Request>(json).and_then(|q| volume::solve(&q)) { Ok((r, data)) => (reply(Ok(r)), data), Err(e) => (reply::<volume::Reply>(Err(e)), vec![]) } }
#[derive(Deserialize)] pub struct BandRequest { pub scene: SceneInput, #[serde(default)] pub settings: Settings, pub count: usize, pub steps: usize }
pub fn run_bands(json: &str) -> String { reply(parse::<BandRequest>(json).and_then(|q| crossed::bands(&q.scene.resolve()?, &q.settings, q.count.clamp(1, 40), q.steps.clamp(1, 60)))) }
pub fn run_coherence(json: &str) -> String { reply(parse::<coherence::Request>(json).and_then(|q| coherence::solve(&q))) }
pub fn run_stack(json: &str) -> String { reply(parse::<stack::Request>(json).and_then(|q| stack::solve(&q))) }
pub fn run_repeat(json: &str) -> String { reply(parse::<stack::RepeatRequest>(json).and_then(|q| stack::repeat(&q))) }
pub fn run_causality(json: &str) -> String { reply(parse::<causality::Request>(json).and_then(|q| causality::check(&q))) }
pub fn run_cavity(json: &str) -> String { reply(parse::<cavity::Request>(json).and_then(|q| cavity::solve(&q))) }
#[derive(Deserialize)] pub struct IndexRequest { pub material: Material, pub wavelengths: Vec<f64> }
/// (n, k) at each wavelength, or null where the data do not reach.
pub fn run_index(json: &str) -> String { reply(parse::<IndexRequest>(json).map(|q| q.wavelengths.iter().map(|w| q.material.eps(*w).ok().map(|e: c64| { let n = e.sqrt(); (n.re, n.im) })).collect::<Vec<_>>())) }

pub fn run_size(json: &str) -> String { reply(parse::<sim::Problem>(json).and_then(|p| methods::size(&p))) }
/// How warm a room gets, and how much heating and cooling it needs.
pub fn run_room(json: &str) -> String { reply(parse::<sim::room::Building>(json).and_then(|b| sim::room::solve(&b))) }
pub fn run_methods() -> String { serde_json::to_string(&methods::table()).unwrap() }
/// A calculation in a box that is still going on. It goes forward piece by piece, so that somebody can watch.
pub struct Box3 { run: sim::Run }
impl Box3 {
    pub fn new(json: &str) -> Result<Box3, String> { Ok(Box3 { run: methods::start(&parse::<sim::Problem>(json)?)? }) }
    /// Goes on for this many steps at most. Returns the share that is done, 1 at the end.
    pub fn advance(&mut self, steps: usize) -> Result<f64, String> { self.run.advance(steps) }
    /// Everything but the stored fields, so far.
    pub fn report(&self) -> String { serde_json::to_string(&self.run.report).unwrap() }
    /// The fields that were stored since the last call: moment, quantity, z, y, x, component.
    pub fn fields(&mut self) -> Vec<f32> { std::mem::take(&mut self.run.report.fields) }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen] pub struct Solution { json: String, field: Vec<f32> }
    #[wasm_bindgen] impl Solution { #[wasm_bindgen(getter)] pub fn json(&self) -> String { self.json.clone() } #[wasm_bindgen(getter)] pub fn field(&self) -> Vec<f32> { self.field.clone() } }
    #[wasm_bindgen] pub fn solve(request: &str) -> Solution { let (json, field) = super::run(request); Solution { json, field } }
    #[wasm_bindgen] pub fn volume(request: &str) -> Solution { let (json, field) = super::run_volume(request); Solution { json, field } }
    #[wasm_bindgen] pub fn bands(request: &str) -> String { super::run_bands(request) }
    #[wasm_bindgen] pub fn coherence(request: &str) -> String { super::run_coherence(request) }
    #[wasm_bindgen] pub fn stack(request: &str) -> String { super::run_stack(request) }
    #[wasm_bindgen] pub fn repeat(request: &str) -> String { super::run_repeat(request) }
    #[wasm_bindgen] pub fn causality(request: &str) -> String { super::run_causality(request) }
    #[wasm_bindgen] pub fn cavity(request: &str) -> String { super::run_cavity(request) }
    #[wasm_bindgen] pub fn size(problem: &str) -> String { super::run_size(problem) }
    #[wasm_bindgen] pub fn room(building: &str) -> String { super::run_room(building) }
    #[wasm_bindgen] pub fn methods() -> String { super::run_methods() }
    #[wasm_bindgen] pub struct BoxRun(super::Box3);
    #[wasm_bindgen] impl BoxRun {
        #[wasm_bindgen(constructor)] pub fn new(problem: &str) -> Result<BoxRun, JsError> { super::Box3::new(problem).map(BoxRun).map_err(|e| JsError::new(&e)) }
        pub fn advance(&mut self, steps: usize) -> Result<f64, JsError> { self.0.advance(steps).map_err(|e| JsError::new(&e)) }
        pub fn report(&self) -> String { self.0.report() }
        pub fn fields(&mut self) -> Vec<f32> { self.0.fields() }
    }
    #[wasm_bindgen] pub fn index(request: &str) -> String { super::run_index(request) }
}
