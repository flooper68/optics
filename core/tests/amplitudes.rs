//! Amplitudes and phases of the orders, which measurements of polarization need.
use optics_core::api::*;
use serde_json::{json, Value};
type C = (f64, f64);
fn go(scene: &Value, method: &str, settings: Value) -> Value { let v: Value = serde_json::from_str(&run(&json!({"scene": scene, "method": method, "settings": settings}).to_string()).0).unwrap(); assert!(!v["ok"].is_null(), "{method} {v}"); v["ok"].clone() }
fn m(n: f64, k: f64) -> Value { json!({"kind": "constant", "n": n, "k": k}) }
/// p and s of one order on one side.
fn wave(o: &Value, m: i64, n: i64, key: &str) -> [C; 2] { let q = o["orders"].as_array().unwrap().iter().find(|q| q["m"] == m && q["n"] == n).unwrap(); let v: Vec<f64> = q[key].as_array().unwrap().iter().map(|x| x.as_f64().unwrap()).collect(); [(v[0], v[1]), (v[2], v[3])] }
fn far(a: C, b: C) -> f64 { (a.0 - b.0).hypot(a.1 - b.1) }
fn grating(kind: &str, pol: &str, theta: f64, extra: Value) -> Value {
    let mut s = json!({"kind": kind, "period": 700, "periodY": 300, "wavelength": 600, "theta": theta, "polarization": pol, "superstrate": "a", "substrate": "s", "materials": {"a": m(1.0, 0.0), "f": m(2.1, 0.0), "s": m(1.5, 0.0)},
        "layers": [{"thickness": 220, "material": "a", "shapes": [{"material": "f", "profile": "trapezoid", "plan": "rectangle", "x": 90, "y": 0, "width": 300, "topWidth": 300, "skew": 0, "depth": 300, "topDepth": 300}]}]});
    for (k, v) in extra.as_object().unwrap() { s[k] = v.clone(); } s
}
#[test] fn bare_glass_gives_fresnel() { for (kind, q) in [("grating", "li"), ("crossed", "li"), ("grating", "fem")] { for theta in [0.0f64, 40.0, 70.0] {
    let (c0, n) = (theta.to_radians().cos(), 1.5f64); let c1 = (1.0 - (theta.to_radians().sin() / n).powi(2)).sqrt(); let (rs, rp) = ((c0 - n * c1) / (c0 + n * c1), (n * c0 - c1) / (n * c0 + c1)); let (ts, tp) = (2.0 * c0 / (c0 + n * c1), 2.0 * c0 / (n * c0 + c1)); let f = (n * c1 / c0).sqrt();
    for (pol, psi, i, r, t) in [("TM", 0, 0, rp, tp * f), ("TE", 90, 1, rs, ts * f)] {
        let o = go(&grating(kind, pol, theta, json!({"psi": psi, "layers": []})), q, json!({"harmonics": 2, "resolution": 20})); let (a, b) = (wave(&o, 0, 0, "er"), wave(&o, 0, 0, "et"));
        // Without a layer nothing delays the light, so every amplitude is real.
        assert!(far(a[i], (r, 0.0)) < 2e-3 && far(b[i], (t, 0.0)) < 2e-3 && far(a[1 - i], (0.0, 0.0)) < 1e-9, "{kind} {q} {theta} {pol} {a:?} {b:?} wanted {r} {t}");
    } } }
}
/// The same lines as a pattern in x and as a pattern in x and y.
#[test] fn line_gratings_agree_in_two_and_three_dimensions() { for (pol, psi, i) in [("TM", 0, 0), ("TE", 90, 1)] {
    let (a, b) = (go(&grating("grating", pol, 10.0, json!({})), "li", json!({"harmonics": 9})), go(&grating("crossed", pol, 10.0, json!({"psi": psi})), "li", json!({"harmonics": 9})));
    for o in [-1, 0] { for key in ["er", "et"] { // The axes of an order that leaves towards −x are turned by half a turn.
        let (u, v, sign) = (wave(&a, o, 0, key)[i], wave(&b, o, 0, key)[i], if o < 0 { -1.0 } else { 1.0 }); assert!(far((sign * u.0, sign * u.1), v) < 2e-2, "{pol} {o} {key} {u:?} {v:?}"); assert!(u.0.hypot(u.1) > 1e-3);
    } }
} }
#[test] fn methods_agree_on_phases() { for (pol, i) in [("TM", 0), ("TE", 1)] { let s = grating("grating", pol, 10.0, json!({})); let want = go(&s, "li", json!({"harmonics": 30}));
    for (q, set, tol) in [("eme", json!({"harmonics": 20, "resolution": 70}), 0.01), ("fem", json!({"resolution": 30}), 0.005), ("fdfd", json!({"resolution": 60}), 0.02), ("fdtd", json!({"resolution": 40}), 0.03)] { let o = go(&s, q, set); for n in [-1, 0] { for key in ["er", "et"] { let (u, v) = (wave(&o, n, 0, key)[i], wave(&want, n, 0, key)[i]); println!("{q} {pol} {n} {key} {}", far(u, v)); assert!(far(u, v) < tol, "{q} {pol} {n} {key} {u:?} {v:?}"); } } }
} }
#[test] fn methods_agree_on_phases_in_three_dimensions() { let post = json!([{"thickness": 200, "material": "a", "shapes": [{"material": "f", "profile": "trapezoid", "plan": "rectangle", "x": 0, "y": 0, "width": 200, "topWidth": 200, "skew": 0, "depth": 200, "topDepth": 200}]}]);
    let s = grating("crossed", "TE", 20.0, json!({"phi": 0, "psi": 40, "period": 420, "periodY": 420, "layers": post})); let want = go(&s, "normal", json!({"harmonics": 6}));
    for (q, set, tol) in [("eme", json!({"harmonics": 6}), 0.01), ("fem", json!({"resolution": 12}), 0.01), ("fdtd", json!({"resolution": 24}), 0.03), ("differential", json!({"harmonics": 5}), 0.05)] { let o = go(&s, q, set); for key in ["er", "et"] { for i in 0..2 { let (u, v) = (wave(&o, 0, 0, key)[i], wave(&want, 0, 0, key)[i]); println!("{q} {key} {i} {u:?} {v:?} {}", far(u, v)); assert!(far(u, v) < tol, "{q} {key} {i} {u:?} {v:?}"); } } }
}
/// Two calculations give the answer for every other polarization, also when the light comes from the side.
#[test] fn two_polarizations_are_enough() {
    let post = json!([{"thickness": 200, "material": "a", "shapes": [{"material": "f", "profile": "trapezoid", "plan": "rectangle", "x": 40, "y": 20, "width": 260, "topWidth": 260, "skew": 0, "depth": 380, "topDepth": 380, "turn": 25}]}]);
    let at = |psi: f64, circular: bool| go(&grating("crossed", "TE", 25.0, json!({"phi": 35, "psi": psi, "circular": circular, "periodY": 650, "layers": post})), "normal", json!({"harmonics": 5}));
    let (p, s) = (at(0.0, false), at(90.0, false)); let h = 0.5f64.sqrt(); let (co, si) = (37f64.to_radians().cos(), 37f64.to_radians().sin()); let mut crossed: f64 = 0.0;
    for (o, a, b) in [(at(37.0, false), (co, 0.0), (si, 0.0)), (at(0.0, true), (0.0, h), (h, 0.0))] { for q in o["orders"].as_array().unwrap() { let (m, n) = (q["m"].as_i64().unwrap(), q["n"].as_i64().unwrap()); for (key, power) in [("er", "r"), ("et", "t")] { if q[key].is_null() { continue; }
        let (w, u, v) = (wave(&o, m, n, key), wave(&p, m, n, key), wave(&s, m, n, key)); let mut sum = 0.0;
        for i in 0..2 { let x = (a.0 * u[i].0 - a.1 * u[i].1 + b.0 * v[i].0 - b.1 * v[i].1, a.0 * u[i].1 + a.1 * u[i].0 + b.0 * v[i].1 + b.1 * v[i].0); assert!(far(x, w[i]) < 1e-9, "{m} {n} {key} {i} {x:?} {:?}", w[i]); sum += w[i].0.powi(2) + w[i].1.powi(2); }
        crossed = crossed.max(u[1].0.hypot(u[1].1)); assert!((sum - q[power].as_f64().unwrap()).abs() < 1e-9, "{m} {n} {key} {sum} {}", q[power]);
    } } }
    assert!(crossed > 0.02, "{crossed}");
}
/// Light through a thick plate, with p and s together. Without interference the mean of rp rs* is a geometric series that can be written down.
#[test] fn averaged_light_keeps_the_right_share_of_its_polarization() {
    let ask = |scene: &Value, layer: usize, spread: f64, h: usize| { let v: Value = serde_json::from_str(&run_coherence(&json!({"scene": scene, "settings": {"harmonics": h}, "layer": layer, "spread": spread, "polarized": true}).to_string())).unwrap(); assert!(!v["ok"].is_null(), "{v}"); v["ok"].clone() };
    let four = |o: &Value, m: i64, key: &str, i: usize| -> Vec<f64> { o["polarized"].as_array().unwrap().iter().find(|q| q["m"] == m).unwrap()[key][i].as_array().unwrap().iter().map(|v| v.as_f64().unwrap()).collect() };
    let near = |a: &[f64], b: &[f64], tol: f64, what: &str| for (x, y) in a.iter().zip(b) { assert!((x - y).abs() < tol, "{what}: {a:?} wanted {b:?}"); };
    let plate = |theta: f64, sub: f64| { let mut s = grating("grating", "TE", theta, json!({"layers": [{"thickness": 40000, "material": "g", "shapes": []}]})); s["materials"]["g"] = m(1.5, 0.0); s["materials"]["s"] = m(sub, 0.0); s };
    for (theta, n3) in [(0.0f64, 1.0f64), (50.0, 1.0), (70.0, 2.2)] {
        let n2 = 1.5f64; let cos = |n: f64| (1.0 - (theta.to_radians().sin() / n).powi(2)).sqrt(); let (c1, c2, c3) = (cos(1.0), cos(n2), cos(n3)); let r = |a: f64, b: f64| (a - b) / (a + b);
        let (p, s) = ((r(n2 * c1, c2), r(n3 * c2, n2 * c3)), (r(c1, n2 * c2), r(n2 * c2, n3 * c3))); // (first surface, second surface)
        let sum = |u: (f64, f64), v: (f64, f64)| { let q = 1.0 / (1.0 - u.0 * v.0 * u.1 * v.1); (u.0 * v.0 + (1.0 - u.0 * u.0) * (1.0 - v.0 * v.0) * u.1 * v.1 * q, ((1.0 - u.0 * u.0) * (1.0 - u.1 * u.1) * (1.0 - v.0 * v.0) * (1.0 - v.1 * v.1)).sqrt() * q) };
        let (pp, ss, ps) = (sum(p, p), sum(s, s), sum(p, s)); let o = ask(&plate(theta, n3), 0, 900.0, 0);
        near(&four(&o, 0, "r", 2), &[pp.0, ss.0, ps.0, 0.0], 1e-10, "reflected"); near(&four(&o, 0, "t", 2), &[pp.1, ss.1, ps.1, 0.0], 1e-10, "transmitted"); near(&four(&o, 0, "r", 1), &[pp.0, ss.0, ps.0, 0.0], 2e-4, "many thicknesses");
        let x = four(&o, 0, "r", 0); assert!((x[2].hypot(x[3]) - (x[0] * x[1]).sqrt()).abs() < 1e-12, "one thickness keeps light polarized");
    }
    // A grating on the plate: one thickness must give the amplitudes of the Fourier modal method, and many thicknesses approach the limit.
    let scene = |pol: &str| { let mut s = grating("grating", pol, 12.0, json!({})); s["layers"] = json!([s["layers"][0].clone(), {"thickness": 60000, "material": "g", "shapes": []}]); s["materials"]["g"] = m(1.5, 0.0); s["materials"]["s"] = m(1.0, 0.0); s };
    let o = ask(&scene("TE"), 1, 2500.0, 7); let (p, s) = (go(&scene("TM"), "li", json!({"harmonics": 7})), go(&scene("TE"), "li", json!({"harmonics": 7}))); let mut lost: f64 = 0.0;
    for n in [-1, 0] { for (key, e) in [("r", "er"), ("t", "et")] { let (a, b) = (wave(&p, n, 0, e)[0], wave(&s, n, 0, e)[1]); near(&four(&o, n, key, 0), &[a.0 * a.0 + a.1 * a.1, b.0 * b.0 + b.1 * b.1, a.0 * b.0 + a.1 * b.1, a.1 * b.0 - a.0 * b.1], 1e-7, "one thickness");
        let (u, v) = (four(&o, n, key, 1), four(&o, n, key, 2)); near(&u, &v, 4e-3, "many thicknesses of a grating"); assert!(v[2].hypot(v[3]) <= (v[0] * v[1]).sqrt() + 1e-12); lost = lost.max(1.0 - v[2].hypot(v[3]) / (v[0] * v[1]).sqrt()); } }
    assert!(lost > 0.01, "{lost}");
}
