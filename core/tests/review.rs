//! Errors that a review of all solvers found. Each test failed before its repair, unless its comment says otherwise.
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
/// A cell shared by a metal and a dielectric can average to almost zero and then resonates by itself. Before the grid followed the walls, these errors reached 0.04.
#[test] fn finite_differences_follow_metal_walls() {
    for w in [500.0, 505.0, 515.0, 530.0, 540.0] { let s = scene("grating", "TM", 1000.0, 400.0, bar(0.0, w, w, 0.0), m(0.22, 6.71), m(0.22, 6.71)); let want = go(&s, "adaptive", json!({"harmonics": 25}));
        for r in [20, 28] { let o = go(&s, "fdfd", json!({"resolution": r})); let e = (at(&o, "reflected") - at(&want, "reflected")).abs(); println!("width {w}, {r} cells: {e:.4}"); assert!(e < 0.012, "{w} {r} {} {}", at(&o, "reflected"), at(&want, "reflected")); } }
}
/// Rods and waves of metal in TM. Steps that were too long for the fast fields in a metal let round-off grow without limit: silver rods with 8 harmonics gave R + T = 10⁵.
#[test] fn the_differential_method_stays_stable_on_metals() {
    for (n, k) in [(0.06, 4.2), (1.2, 7.0), (4.2, 21.5)] { for (profile, height, width, sub, tol) in [("ellipse", 400.0, 600.0, m(1.0, 0.0), 0.14), ("sine", 120.0, 800.0, m(n, k), 0.05)] {
        let mut b = bar(0.0, width, 0.0, 0.0); b["profile"] = json!(profile); let mut s = scene("grating", "TM", 800.0, height, b, m(n, k), sub); s["theta"] = json!(20.0); let want = go(&s, "fem", json!({"resolution": 14}));
        for h in [8, 12, 16] { let o = go(&s, "differential", json!({"harmonics": h, "slices": 60})); let e = (at(&o, "reflected") - at(&want, "reflected")).abs().max((at(&o, "transmitted") - at(&want, "transmitted")).abs()); println!("{profile} {n}+{k}i, {h} harmonics: {e:.4}, R + T = {:.4}", at(&o, "reflected") + at(&o, "transmitted")); assert!(e < tol, "{profile} {n} {h}: {e}"); assert!(at(&o, "balance") > -1e-3, "{}", at(&o, "balance")); }
    } }
}
/// Stiff steps are joined without keeping their parts. The field inside them has to stay the one that finite elements find. This also held before the change.
#[test] fn the_differential_method_knows_the_field_in_a_metal() {
    let mut b = bar(0.0, 800.0, 0.0, 0.0); b["profile"] = json!("sine"); let mut s = scene("grating", "TM", 800.0, 120.0, b, m(1.2, 7.0), m(1.2, 7.0)); s["theta"] = json!(20.0);
    let field = |method: &str, settings: Value| { let (j, d) = run(&json!({"scene": s, "method": method, "settings": settings, "field": {"nx": 40, "nz": 60, "above": 300, "below": 20}}).to_string()); ok(j); d };
    let (a, b) = (field("differential", json!({"harmonics": 14, "slices": 60})), field("fem", json!({"resolution": 14}))); let (mut gap, mut all) = (0.0, 0.0);
    for (p, q) in a.iter().zip(&b) { let (p, q) = (*p as f64, *q as f64); if p.is_finite() && q.is_finite() { gap += (p - q).powi(2); all += q * q; } } let e = f64::sqrt(gap / all); println!("field differs by {e:.4}"); assert!(e < 0.03, "{e}");
}
/// Two silver wires that almost touch need many more terms than their size suggests. With the old choice the scattering at 1 nm was 3 % too low. Boundary elements rise to 716.45 with 110 pieces per wavelength and are still rising.
#[test] fn the_multipole_series_reaches_into_a_narrow_gap() {
    let wires = |gap: f64| { let q = |x: f64| { let mut b = bar(x, 200.0, 0.0, 0.0); b["profile"] = json!("ellipse"); b }; let mut s = scene("finite", "TM", 1200.0, 200.0, q(-100.0 - gap / 2.0), m(0.06, 4.2), m(1.0, 0.0)); s["wavelength"] = json!(633); s["layers"][0]["shapes"] = json!([q(-100.0 - gap / 2.0), q(100.0 + gap / 2.0)]); s };
    let o = go(&wires(1.0), "multipole", json!({})); let v = o["scattering"]["scattering"].as_f64().unwrap(); println!("{v}"); assert!((v / WIRES - 1.0).abs() < 2e-3, "{v}");
    let o = go(&wires(0.05), "multipole", json!({})); assert!(o["notes"].to_string().contains("almost touch"), "{}", o["notes"]);
}
const WIRES: f64 = 716.5;
/// A pattern may be moved inside its cell without any effect. One coupling matrix was mirrored, which only works for a shape in the middle: for aluminium the orders changed by 0.17, and 1 % more light came out than went in.
#[test] fn a_moved_cone_is_the_same_cone() {
    for (n, k, tol) in [(2.0, 0.0, 2e-4), (1.2, 7.0, 6e-3)] { let run = |x: f64, y: f64| { let mut b = bar(x, 380.0, 120.0, 0.0); for (key, v) in [("y", json!(y)), ("depth", json!(260)), ("topDepth", json!(90)), ("plan", json!("ellipse"))] { b[key] = v; }
        let mut s = scene("crossed", "TM", 700.0, 200.0, b, m(n, k), m(1.5, 0.0)); for (key, v) in [("theta", 25), ("phi", 30), ("psi", 20)] { s[key] = json!(v); } go(&s, "differential", json!({"harmonics": 2, "slices": 12})) };
        let (a, b) = (run(0.0, 0.0), run(90.0, 60.0)); for (p, q) in a["orders"].as_array().unwrap().iter().zip(b["orders"].as_array().unwrap()) { for key in ["r", "t"] { assert!((at(p, key) - at(q, key)).abs() < tol, "{n} {p} {q}"); } } assert!(at(&b, "reflected") + at(&b, "transmitted") < 1.0 + 1e-3); }
}
/// The energy flow around a single object used to be read along one line inside the elements, which left errors up to 0.6 %.
#[test] fn finite_elements_read_the_scattered_light_exactly() {
    let wire = |pol: &str, f: Value, sub: Value| json!({"kind": "finite", "period": 700, "periodY": 0, "latticeAngle": 90, "wavelength": 633, "theta": 0, "phi": 0, "psi": 0, "polarization": pol, "superstrate": "air", "substrate": "sub", "materials": {"air": m(1.0, 0.0), "sub": sub, "f": f},
        "layers": [{"thickness": 300, "material": "air", "shapes": [{"material": "f", "profile": "ellipse", "x": 0, "width": 300, "topWidth": 0, "skew": 0}]}]});
    let sca = |s: &Value, method: &str, set: Value| go(s, method, set)["scattering"]["scattering"].as_f64().unwrap();
    for pol in ["TE", "TM"] { for (n, k) in [(1.5, 0.0), (0.06, 4.2)] { for set in [json!({"resolution": 24}), json!({"resolution": 24, "padding": 0.9})] {
        let s = wire(pol, m(n, k), m(1.0, 0.0)); let e = sca(&s, "fem", set.clone()) / sca(&s, "multipole", json!({})) - 1.0; assert!(e.abs() < 1e-3, "{pol} {n} {set}: {e}");
    } }
        // In an absorbing ground all methods read the light at the same distance.
        let s = wire(pol, m(1.5, 0.0), m(1.5, 0.2)); let e = sca(&s, "fem", json!({"resolution": 24, "padding": 0.9})) / sca(&s, "aperiodic", json!({"harmonics": 40, "slices": 24})) - 1.0; assert!(e.abs() < 0.03, "{pol} {e}"); }
}
/// In a narrow window there is no room for a ring that the elements can follow. Read over such a ring, the scattering was 6 to 27 % off.
#[test] fn finite_elements_in_a_narrow_window() {
    for (n, k) in [(1.5, 0.0), (0.06, 4.2)] { for (period, x) in [(324.0, 0.0), (340.0, 0.0), (360.0, 0.0), (380.0, 0.0), (400.0, 0.0), (900.0, 280.0)] {
        let s = json!({"kind": "finite", "period": period, "wavelength": 633, "theta": 0, "polarization": "TM", "superstrate": "air", "substrate": "air", "materials": {"air": m(1.0, 0.0), "f": m(n, k)}, "layers": [{"thickness": 300, "material": "air", "shapes": [{"material": "f", "profile": "ellipse", "x": x, "width": 300, "topWidth": 0, "skew": 0}]}]});
        let sca = |method: &str, set: Value| go(&s, method, set)["scattering"]["scattering"].as_f64().unwrap(); let want = sca("multipole", json!({}));
        for (r, tol) in [(12, 0.025), (24, 5e-3)] { let e = sca("fem", json!({"resolution": r})) / want - 1.0; println!("{n} window {period} at {x}, {r}: {:.3} %", 100.0 * e); assert!(e.abs() < tol, "{n} {period} {x} {r}: {e}"); }
    } }
}
/// The larger of two wires needs more terms than two equal ones with the same gap. The length was too short for it. A thin wire next to a thick one must not ask for orders that overflow.
#[test] fn the_multipole_series_knows_unequal_wires() {
    let q = |r: f64| json!({"material": "f", "profile": "ellipse", "x": 0, "width": 2.0 * r, "topWidth": 0, "skew": 0});
    for gap in [4.0, 2.0] { let s = json!({"kind": "finite", "period": 1600, "wavelength": 633, "theta": 0, "polarization": "TM", "superstrate": "air", "substrate": "air", "materials": {"air": m(1.0, 0.0), "f": m(0.05, 2.5)}, "layers": [{"thickness": 40, "material": "air", "shapes": [q(20.0)]}, {"thickness": gap, "material": "air", "shapes": []}, {"thickness": 400, "material": "air", "shapes": [q(200.0)]}]});
        let (a, b) = (go(&s, "multipole", json!({})), go(&s, "boundary", json!({"resolution": 80}))); for key in ["scattering", "absorption"] { let e = at(&a["scattering"], key) / at(&b["scattering"], key) - 1.0; println!("gap {gap}, {key}: {:.4} %", 100.0 * e); assert!(e.abs() < 2e-3, "{gap} {key} {e}"); } assert!(a["notes"].to_string().contains("almost touch"), "{}", a["notes"]); }
    for (big, small, gap, n, k) in [(500.0, 5.0, 20.0, 0.05, 2.5), (500.0, 5.0, 20.0, 1.5, 0.0), (200.0, 1.0, 5.0, 0.05, 2.5), (200.0, 0.5, 5.0, 1.5, 0.0), (1500.0, 20.0, 50.0, 0.05, 2.5)] {
        let wires = |both: bool| { let mut l = vec![json!({"thickness": 2.0 * big, "material": "air", "shapes": [q(big)]})]; if both { l.insert(0, json!({"thickness": gap, "material": "air", "shapes": []})); l.insert(0, json!({"thickness": 2.0 * small, "material": "air", "shapes": [q(small)]})); }
            json!({"kind": "finite", "period": 2.0 * big + 1200.0, "wavelength": 633, "theta": 0, "polarization": "TM", "superstrate": "air", "substrate": "air", "materials": {"air": m(1.0, 0.0), "f": m(n, k)}, "layers": l}) };
        let (one, two) = (go(&wires(false), "multipole", json!({})), go(&wires(true), "multipole", json!({}))); let e = at(&two["scattering"], "scattering") / at(&one["scattering"], "scattering") - 1.0; println!("{big} and {small}, {n}: {:.3} %", 100.0 * e); assert!(e.abs() < 0.02, "{big} {small} {n} {e}");
    }
}
/// Next to a metal wall the cells differ in width. A flat film below the wall must not look tilted there: this bar on silver was 0.12 off.
#[test] fn finite_differences_keep_flat_films_flat() {
    let s = json!({"kind": "grating", "period": 400, "wavelength": 633, "theta": 0, "polarization": "TM", "superstrate": "a", "substrate": "g", "materials": {"a": m(1.0, 0.0), "g": m(1.5, 0.0), "ag": m(0.06, 4.2)}, "layers": [{"thickness": 60, "material": "a", "shapes": [{"material": "ag", "profile": "trapezoid", "x": 0, "width": 60, "topWidth": 60, "skew": 0}]}, {"thickness": 63, "material": "ag", "shapes": []}]});
    let want = go(&s, "adaptive", json!({"harmonics": 40})); for (r, tol) in [(12, 0.05), (24, 0.01), (28, 2e-3)] { let o = go(&s, "fdfd", json!({"resolution": r})); let e = (at(&o, "reflected") - at(&want, "reflected")).abs(); println!("{r}: {e:.4}"); assert!(e < tol, "{r} {e}"); }
}
