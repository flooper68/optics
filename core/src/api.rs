//! One entry point for every solver: JSON in, JSON plus a flat field array out.
use crate::{beam3, boundary3, chandezon3, volume3, elements, march3, mie, modal3, causality, cavity, chandezon, coherence, crossed, fdtd3, fem, fourier::{self, Variant}, grid, material::Material, math::c64, outcome::*, scatter, scene::*, stack, volume};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct Request { pub scene: SceneInput, pub method: String, #[serde(default)] pub settings: Settings, #[serde(default)] pub field: Option<FieldRequest>, /** Lights the picture with a beam. The powers stay those of the plane wave in its middle. */ #[serde(default)] pub beam: Option<volume::Beam>, #[serde(default)] pub periods: usize }

pub fn solve(q: &Request) -> Result<Outcome, String> { match (&q.beam, &q.field) { (Some(b), Some(_)) => volume::beam_picture(&q.scene, b, q.periods, &|s| solve_scene(s, q)), _ => solve_scene(&q.scene, q) } }
fn solve_scene(scene: &SceneInput, q: &Request) -> Result<Outcome, String> {
    if q.field.is_some_and(|f| f.plan.is_some()) && !scene.kind.solid() { return Err("A horizontal cut needs a structure in three dimensions.".into()); }
    let sc = scene.resolve()?; let (set, rq) = (&q.settings, q.field.as_ref()); let f = |v| fourier::solve_scene(&sc, v, set, rq);
    let mut o = match q.method.as_str() {
        m if sc.kind.solid() => three(&sc, m, set, rq, None), "normal" => Err("Normal vectors need a pattern in x and y. Use Li’s rules for a grating.".into()),
        "laurent" => f(Variant::Laurent), "li" => f(Variant::Li), "adaptive" => f(Variant::Adaptive), "aperiodic" => f(Variant::Aperiodic), "exponential" => f(Variant::Exponential), "differential" => f(Variant::Differential), "eme" => f(Variant::FiniteDifference),
        "effective" => fourier::solve_scene(&sc, Variant::Li, &Settings { harmonics: 0, ..*set }, rq).map(|mut o| { o.notes.push(AVERAGE.into()); o }),
        "chandezon" => chandezon::solve(&sc, set, rq), "fem" => fem::solve(&sc, set, rq), "fdfd" => grid::frequency_domain(&sc, set, rq),
        "fdtd" => grid::time_domain(&sc, set, rq), "beam" => grid::beam(&sc, set, rq),
        "multipole" => scatter::multipole(&sc, rq), "boundary" => scatter::boundary(&sc, set, rq), "volume" => scatter::volume(&sc, set, rq), m => Err(format!("Unknown method “{m}”.")),
    }?;
    let bad = |v: Option<f64>| v.is_some_and(|v| !v.is_finite());
    if bad(o.reflected) || bad(o.transmitted) || o.scattering.as_ref().is_some_and(|s| !s.scattering.is_finite()) { return Err("The calculation became numerically unstable. Reduce the harmonics or increase the slices.".into()); }
    if sc.kind.solid() && sc.absorbs_nothing() && o.balance.is_some_and(|b| b.abs() > 0.02) && !o.notes.iter().any(|n| n.contains("balanced")) { o.notes.push(format!("Power is not balanced yet: R + T = {:.3}. Increase the resolution or the harmonics.", 1.0 - o.balance.unwrap())); }
    let warn = "Energy is not conserved"; if o.balance.is_some_and(|b| b < -0.02) && !o.notes.iter().any(|n| n.starts_with(warn) || n.contains("balanced yet")) { o.notes.push({ let sum = 1.0 - o.balance.unwrap(); format!("{warn}: R + T = {}. Do not trust this result.", if sum < 1000.0 { format!("{sum:.3}") } else { format!("{sum:.0e}") }) }); }
    Ok(o)
}

const AVERAGE: &str = "Approximation: each slice is replaced by an average medium, so only the zeroth order exists.";
/// Methods for structures in three dimensions. With `tap`, all six field components are returned at its points.
pub fn three(sc: &Scene, method: &str, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let mut o = solid_with(sc, method, set, rq, tap)?; if sc.round_metal() && method != "effective" { o.notes.push("Round walls of metal converge slowly in every method here, and the methods can differ widely. Compare several of them, and several settings, before you trust a value.".into()); } Ok(o)
}
fn solid_with(sc: &Scene, method: &str, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let only = |k: Kind| if sc.kind == k { Ok(()) } else { Err(if k == Kind::Body { "This method calculates single objects, not periodic patterns.".to_string() } else { "This method needs a structure that is periodic in x and y.".to_string() }) };
    match method {
        "li" | "laurent" | "normal" | "effective" => { only(Kind::Crossed)?; let rule = match method { "laurent" => crossed::Rule::Laurent, "normal" => crossed::Rule::Normal, /* Li’s rules need a rectangular lattice. */ "effective" if (sc.lattice - std::f64::consts::FRAC_PI_2).abs() > 1e-9 => crossed::Rule::Normal, _ => crossed::Rule::Zigzag }; let mut o = crossed::solve_tapped(sc, rule, &if method == "effective" { Settings { harmonics: 0, ..*set } } else { *set }, rq, tap)?; if method == "effective" { o.notes.push(AVERAGE.into()); } Ok(o) }
        "fdfd" => elements::solve(sc, 1, (set.resolution * 1.25).max(6.0), set, rq, tap), "fem" => elements::solve(sc, 3, (set.resolution * 0.8).max(6.0), set, rq, tap),
        "multipole" => { only(Kind::Body)?; mie::solve(sc, set, rq, tap) }
        "fdtd" => fdtd3::solve(sc, set, rq, tap),
        "adaptive" => { only(Kind::Crossed)?; modal3::periodic(sc, modal3::Style::Stretched, set, rq, tap) } "eme" => { only(Kind::Crossed)?; modal3::periodic(sc, modal3::Style::Elements, set, rq, tap) }
        "exponential" => { only(Kind::Crossed)?; march3::solve(sc, march3::Style::Exponential, set, rq, tap) } "differential" => { only(Kind::Crossed)?; march3::solve(sc, march3::Style::Differential, set, rq, tap) }
        "chandezon" => { only(Kind::Crossed)?; chandezon3::solve(sc, set, rq, tap) } "beam" => beam3::solve(sc, set, rq, tap),
        "boundary" => { only(Kind::Body)?; boundary3::solve(sc, set, rq, tap) } "volume" => { only(Kind::Body)?; volume3::solve(sc, set, rq, tap) }
        "aperiodic" => { only(Kind::Body)?; modal3::aperiodic(sc, set, rq, tap) }
        m => Err(format!("Unknown method “{m}”.")),
    }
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
    #[wasm_bindgen] pub fn index(request: &str) -> String { super::run_index(request) }
}
