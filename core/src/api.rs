//! One entry point for every solver: JSON in, JSON plus a flat field array out.
use crate::{causality, chandezon, coherence, crossed, fdtd3, fem, fourier::{self, Variant}, grid, material::Material, math::c64, outcome::*, scatter, scene::*, stack, volume};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct Request { pub scene: SceneInput, pub method: String, #[serde(default)] pub settings: Settings, #[serde(default)] pub field: Option<FieldRequest>, /** Lights the picture with a beam. The powers stay those of the plane wave in its middle. */ #[serde(default)] pub beam: Option<volume::Beam>, #[serde(default)] pub periods: usize }

pub fn solve(q: &Request) -> Result<Outcome, String> { match (&q.beam, &q.field) { (Some(b), Some(_)) => volume::beam_picture(&q.scene, b, q.periods, &|s| solve_scene(s, q)), _ => solve_scene(&q.scene, q) } }
fn solve_scene(scene: &SceneInput, q: &Request) -> Result<Outcome, String> {
    if q.field.is_some_and(|f| f.plan.is_some()) && !(scene.kind == Kind::Crossed && ["li", "laurent", "normal"].contains(&q.method.as_str())) { return Err("Only the Fourier methods can cut a pattern horizontally.".into()); }
    let sc = scene.resolve()?; let (set, rq) = (&q.settings, q.field.as_ref()); let f = |v| fourier::solve_scene(&sc, v, set, rq); let x = |r| crossed::solve_crossed(&sc, r, set, rq);
    let mut o = match q.method.as_str() {
        "laurent" if sc.kind == Kind::Crossed => x(crossed::Rule::Laurent), "li" if sc.kind == Kind::Crossed => x(crossed::Rule::Zigzag), "normal" => x(crossed::Rule::Normal),
        "laurent" => f(Variant::Laurent), "li" => f(Variant::Li), "adaptive" => f(Variant::Adaptive), "aperiodic" => f(Variant::Aperiodic), "exponential" => f(Variant::Exponential), "differential" => f(Variant::Differential), "eme" => f(Variant::FiniteDifference),
        "effective" => { let s = Settings { harmonics: 0, ..*set }; let mut o = if sc.kind == Kind::Crossed { crossed::solve_crossed(&sc, crossed::Rule::Zigzag, &s, rq) } else { fourier::solve_scene(&sc, Variant::Li, &s, rq) }?; o.notes.push("Approximation: each slice is replaced by an average medium, so only the zeroth order exists.".into()); Ok(o) }
        "chandezon" => chandezon::solve(&sc, set, rq), "fem" => fem::solve(&sc, set, rq), "fdfd" => grid::frequency_domain(&sc, set, rq),
        "fdtd" if sc.kind == Kind::Crossed => fdtd3::solve(&sc, set, rq), "fdtd" => grid::time_domain(&sc, set, rq), "beam" => grid::beam(&sc, set, rq),
        "multipole" => scatter::multipole(&sc, rq), "boundary" => scatter::boundary(&sc, set, rq), "volume" => scatter::volume(&sc, set, rq), m => Err(format!("Unknown method “{m}”.")),
    }?;
    let bad = |v: Option<f64>| v.is_some_and(|v| !v.is_finite());
    if bad(o.reflected) || bad(o.transmitted) || o.scattering.as_ref().is_some_and(|s| !s.scattering.is_finite()) { return Err("The calculation became numerically unstable. Reduce the harmonics or increase the slices.".into()); }
    let warn = "Energy is not conserved"; if o.balance.is_some_and(|b| b < -0.02) && !o.notes.iter().any(|n| n.starts_with(warn)) { o.notes.push(format!("{warn}: R + T = {:.3}. Do not trust this result.", 1.0 - o.balance.unwrap())); }
    Ok(o)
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
#[derive(Deserialize)] pub struct IndexRequest { pub material: Material, pub wavelengths: Vec<f64> }
/// (n, k) at each wavelength, or null where the data do not reach.
pub fn run_index(json: &str) -> String { reply(parse::<IndexRequest>(json).map(|q| q.wavelengths.iter().map(|w| q.material.eps(*w).ok().map(|e: c64| { let n = e.sqrt(); (n.re, n.im) })).collect::<Vec<_>>())) }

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
    #[wasm_bindgen] pub fn index(request: &str) -> String { super::run_index(request) }
}
