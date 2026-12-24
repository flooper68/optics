//! Errors that a review of all solvers found. Each test failed before its repair.
use optics_core::api::*;
use serde_json::{json, Value};
fn ok(text: String) -> Value { let v: Value = serde_json::from_str(&text).unwrap(); assert!(!v["ok"].is_null(), "{v}"); v["ok"].clone() }
fn at(v: &Value, key: &str) -> f64 { v[key].as_f64().unwrap_or(f64::NAN) }
fn m(n: f64, k: f64) -> Value { json!({"kind": "constant", "n": n, "k": k}) }
fn bar(x: f64, bottom: f64, top: f64, skew: f64) -> Value { json!({"material": "f", "profile": "trapezoid", "x": x, "width": bottom, "topWidth": top, "skew": skew, "y": 0, "depth": 300, "topDepth": 300, "plan": "rectangle"}) }
/// One layer of air with a bar on a substrate, straight-on light of 600 nm.
fn scene(kind: &str, pol: &str, period: f64, height: f64, bar: Value, f: Value, sub: Value) -> Value { json!({"kind": kind, "period": period, "periodY": 500, "wavelength": 600, "theta": 0, "polarization": pol, "superstrate": "a", "substrate": "s", "materials": {"a": m(1.0, 0.0), "f": f, "s": sub}, "layers": [{"thickness": height, "material": "a", "shapes": [bar]}]}) }
fn go(scene: &Value, method: &str, settings: Value) -> Value { ok(run(&json!({"scene": scene, "method": method, "settings": settings}).to_string()).0) }

#[test] fn light_that_enters_an_absorbing_substrate() {
    for (n, k, period, pol, tol) in [(4.3, 0.073, 300.0, "TE", 1e-3), (4.3, 0.073, 300.0, "TM", 2e-3), (1.5, 1e-4, 300.0, "TE", 1e-3), (0.25, 3.0, 1000.0, "TE", 1e-3), (0.25, 3.0, 1000.0, "TM", 0.02)] {
        let s = scene("grating", pol, period, 120.0, bar(0.0, period / 2.0, period / 2.0, 0.0), m(n, k), m(n, k)); let want = go(&s, "li", json!({"harmonics": 60}));
        let fem = go(&s, "fem", json!({"resolution": 30})); assert!((at(&fem, "transmitted") - at(&want, "transmitted")).abs() < tol, "{n} {pol} {} {}", at(&fem, "transmitted"), at(&want, "transmitted"));
        assert!((at(&fem, "transmitted") + at(&fem, "reflected") + at(&fem, "absorbed") - 1.0).abs() < 1e-3);
        if pol == "TE" { let grid = go(&s, "fdfd", json!({"resolution": 40})); assert!((at(&grid, "transmitted") - at(&want, "transmitted")).abs() < 5e-3, "grid {n} {} {}", at(&grid, "transmitted"), at(&want, "transmitted")); }
    }
}
#[test] fn shapes_outside_the_cell_are_the_same_shapes() {
    for (kind, methods) in [("grating", vec!["li", "fem", "fdfd"]), ("crossed", vec!["li", "normal"])] { for q in methods { let r = |x: f64| at(&go(&scene(kind, "TE", 500.0, 200.0, bar(x, 200.0, 200.0, 0.0), m(2.2, 0.0), m(1.5, 0.0)), q, json!({"harmonics": 3})), "reflected"); let want = r(0.0); for x in [1000.0, -1500.0] { assert!((r(x) - want).abs() < 1e-4, "{kind} {q} {x} {} {want}", r(x)); } } }
    let s = scene("grating", "TE", 500.0, 200.0, bar(0.0, 200.0, 200.0, 700.0), m(2.2, 0.0), m(1.5, 0.0)); let (a, b) = (at(&go(&s, "li", json!({"harmonics": 15, "slices": 40})), "reflected"), at(&go(&s, "fem", json!({"resolution": 20})), "reflected")); assert!((a - b).abs() < 2e-3, "{a} {b}");
}
#[test] fn coordinate_method_follows_a_crease() { for (h, pol) in [(300.0, "TE"), (300.0, "TM"), (450.0, "TM")] {
    let s = scene("grating", pol, 400.0, h, bar(0.0, 400.0, 0.0, 0.0), m(1.5, 0.0), m(1.5, 0.0)); let (c, f) = (go(&s, "chandezon", json!({"harmonics": 20})), go(&s, "fem", json!({"resolution": 24})));
    assert!((at(&c, "reflected") - at(&f, "reflected")).abs() < 1e-4 && (at(&c, "reflected") + at(&c, "transmitted") - 1.0).abs() < 4e-3, "{h} {pol} {} {}", at(&c, "reflected"), at(&f, "reflected"));
} }
#[test] fn thick_plates_forget_the_phase() { for (d, n, w, spread) in [(1e6, 1.5, 600.0, 26700.0), (5e5, 3.48, 1550.0, 29800.0)] {
    let r = ok(run_coherence(&json!({"scene": {"kind": "grating", "period": 500, "wavelength": w, "theta": 0, "polarization": "TE", "superstrate": "a", "substrate": "a", "materials": {"a": m(1.0, 0.0), "p": m(n, 0.0)}, "layers": [{"thickness": d, "material": "p", "shapes": []}]}, "settings": {"harmonics": 1}, "layer": 0, "spread": spread}).to_string()));
    let v = r["reflected"].as_array().unwrap(); assert!((v[1].as_f64().unwrap() - v[2].as_f64().unwrap()).abs() < 2e-3, "{v:?}");
} }
#[test] fn light_dies_out_in_a_thick_metal() {
    let r = ok(run_repeat(&json!({"scene": {"kind": "grating", "period": 500, "wavelength": 600, "theta": 0, "polarization": "TE", "superstrate": "a", "substrate": "a", "materials": {"a": m(1.0, 0.0), "p": m(0.05, 3.5), "g": m(1.5, 0.0)}, "layers": [{"thickness": 1000, "material": "p", "shapes": []}, {"thickness": 100, "material": "g", "shapes": []}]}, "first": 0, "count": 2, "wavelengths": [600, 610]}).to_string()));
    assert!((r["decay"][0].as_f64().unwrap() - 36.603).abs() < 0.01, "{}", r["decay"]);
}
#[test] fn an_invisible_object_absorbs_nothing() { for q in ["fem", "fdfd", "aperiodic"] {
    let s = json!({"kind": "finite", "period": 2500, "wavelength": 600, "theta": 0, "polarization": "TM", "superstrate": "a", "substrate": "s", "materials": {"a": m(1.0, 0.0), "s": m(0.25, 3.0)}, "layers": [{"thickness": 100, "material": "a", "shapes": [{"material": "a", "profile": "trapezoid", "x": 0, "width": 200, "topWidth": 200, "skew": 0}]}]});
    let v = go(&s, q, json!({}))["scattering"].clone(); assert!(at(&v, "absorption").abs() < 1e-6 && at(&v, "extinction").abs() < 1e-6, "{q} {v}");
} }
/// With 70 harmonics the rounding of one eigenvalue turned the wave that travels straight on around.
#[test] fn aperiodic_waves_travel_away() { for (pol, h) in [("TE", 66), ("TE", 70), ("TM", 70)] {
    let s = json!({"kind": "finite", "period": 900, "wavelength": 600, "theta": 0, "polarization": pol, "superstrate": "a", "substrate": "a", "materials": {"a": m(1.0, 0.0), "f": m(1.5, 0.0)}, "layers": [{"thickness": 300, "material": "a", "shapes": [{"material": "f", "profile": "ellipse", "x": 0, "width": 300, "topWidth": 0, "skew": 0}]}]});
    let (a, b) = (go(&s, "aperiodic", json!({"harmonics": h, "slices": 12})), go(&s, "multipole", json!({}))); let (a, b) = (at(&a["scattering"], "scattering"), at(&b["scattering"], "scattering")); assert!((a / b - 1.0).abs() < 0.03, "{pol} {h} {a} {b}");
} }
#[test] fn a_narrow_line_outside_the_window() { let r = ok(run_causality(&json!({"material": {"kind": "oscillator", "epsilonInfinity": 1, "terms": [{"strength": 1, "omega0": 1.0003, "gamma": 0.0002}]}, "from": 2, "to": 6, "intervals": 512, "tails": 1}).to_string())); assert!(r["worst"][0].as_f64().unwrap() < 1e-4, "{}", r["worst"]); }

fn post(plan: &str, width: f64, material: &str) -> Value { json!({"material": material, "profile": "trapezoid", "plan": plan, "x": 0, "y": 0, "width": width, "topWidth": width, "depth": width, "topDepth": width, "skew": 0}) }
fn block(kind: &str, period: f64, wavelength: f64, height: f64, film: &str, shape: Value, sub: &str) -> Value { json!({"kind": kind, "period": period, "periodY": period, "wavelength": wavelength, "theta": 0, "superstrate": "a", "substrate": sub, "layers": [{"thickness": height, "material": film, "shapes": [shape]}],
    "materials": {"a": m(1.0, 0.0), "d": m(2.0, 0.0), "al": m(1.2, 7.0), "w": m(3.5, 2.7), "f": m(2.0, 0.3), "ag": m(0.04, 5.6)}}) }
/// Thin elements beside the edge of the cell hid the constant wave in rounding, and R came out as 1.54.
#[test] fn elements_know_the_constant_wave() { for q in [10, 12, 15] { let v = go(&block("crossed", 450.0, 600.0, 150.0, "a", post("ellipse", 200.0, "d"), "al"), "fem", json!({"resolution": q, "padding": 0.3})); assert!((at(&v, "reflected") - 0.640).abs() < 2e-3, "{q} {}", at(&v, "reflected")); } }
/// The stretched surroundings of a round shape must not count as its heat.
#[test] fn round_shapes_beside_absorbing_media() {
    let v = go(&block("body", 600.0, 600.0, 150.0, "f", post("ellipse", 200.0, "f"), "a"), "fem", json!({"resolution": 8, "padding": 0.3})); assert!(at(&v["scattering"], "absorption").abs() < 1e-3 && at(&v["scattering"], "extinction").abs() < 1e-3, "{}", v["scattering"]["absorption"]);
    let v = go(&block("body", 600.0, 600.0, 150.0, "a", post("ellipse", 200.0, "d"), "w"), "fem", json!({"resolution": 8, "padding": 0.3})); assert!(at(&v["scattering"], "absorption").abs() < 1e-3 * at(&v["scattering"], "scattering"), "{}", v["scattering"]["absorption"]);
}
/// Elements longer than the skin depth gave R = 0.56 at the usual setting; the converged value is 0.774.
#[test] fn square_holes_in_silver() { let v = go(&block("crossed", 750.0, 800.0, 200.0, "ag", post("rectangle", 280.0, "a"), "a"), "fem", json!({"resolution": 10, "padding": 0.3})); assert!((at(&v, "reflected") - 0.774).abs() < 0.02 && (at(&v, "transmitted") - 0.199).abs() < 0.02, "{v}"); }
/// The linewidth in transmission gives Q = 2334; without the slope of the index it is 1574.
#[test] fn dispersion_narrows_a_resonance() {
    let layer = |d: f64, id: &str| json!({"thickness": d, "material": id, "shapes": []}); let mut l = vec![]; for _ in 0..5 { l.push(layer(150.0 / 2.3, "h")); l.push(layer(150.0 / 1.45, "l")); } let back: Vec<Value> = l.iter().rev().cloned().collect(); l.push(layer(1200.0, "m")); l.extend(back);
    let table: Vec<Value> = (0..=16).map(|i| { let w = 560.0 + 5.0 * i as f64; json!([w, 2.0 - 0.002 * (w - 600.0), 0.0]) }).collect();
    let s = json!({"kind": "grating", "period": 200, "wavelength": 600, "theta": 0, "polarization": "TE", "superstrate": "a", "substrate": "a", "materials": {"a": m(1.0, 0.0), "h": m(2.3, 0.0), "l": m(1.45, 0.0), "m": {"kind": "tabulated-nk", "samples": table}}, "layers": l});
    let v = ok(run_cavity(&json!({"scene": s, "order": 1, "from": 590, "to": 610, "count": 1}).to_string())); let q = v["modes"][0]["q"].as_f64().unwrap(); assert!((q - 2334.0).abs() < 1.0, "{q}");
}
