//! Every method for structures in three dimensions, against exact series, published values and each other.
use optics_core::{api::three, outcome::*, scene::*};
use serde_json::{json, Value};
use std::f64::consts::PI;
fn sc(v: Value) -> Scene { serde_json::from_value::<SceneInput>(v).unwrap().resolve().unwrap() }
fn index(re: f64, im: f64) -> Value { let m = re.hypot(im); json!({"kind":"constant","n":((m + re) / 2.0).sqrt(),"k":((m - re) / 2.0).sqrt()}) }
fn near(name: &str, got: f64, want: f64, tol: f64) { println!("{name}: {got:.5} (expected {want:.5})"); assert!((got - want).abs() <= tol, "{name}: {got} differs from {want} by more than {tol}"); }
fn run(s: &Scene, m: &str, set: Value) -> Outcome { three(s, m, &serde_json::from_value(set).unwrap(), None, None).unwrap_or_else(|e| panic!("{m}: {e}")) }
fn body(d: f64, h: f64, m: Value, plan: &str, profile: &str) -> Scene { sc(json!({"kind":"body","period":d + 400.0,"periodY":d + 400.0,"superstrate":"a","substrate":"a","wavelength":600,"materials":{"a":{"kind":"constant","n":1},"m":m},"layers":[{"thickness":h,"material":"a","shapes":[{"material":"m","profile":profile,"plan":plan,"width":d,"topWidth":d,"depth":d,"topDepth":d}]}]})) }
fn glass() -> Value { json!({"kind":"constant","n":1.5}) }
/// Efficiency with respect to the sphere of equal volume.
fn q(o: &Outcome, volume: f64) -> f64 { o.scattering.as_ref().unwrap().extinction / (PI * (3.0 * volume / 4.0 / PI).powf(2.0 / 3.0)) }

/// Yurkin, Maltsev and Hoekstra, arXiv:0704.0033, table 1, spheres.
#[test] fn published_spheres() {
    for (kd, want, tol) in [(3.0, 0.753, 5e-4), (10.0, 3.928, 5e-4), (30.0, 1.985, 5e-4)] { let d = kd * 600.0 / 2.0 / PI; let s = body(d, d, glass(), "ellipse", "ellipse"); let v = PI * d.powi(3) / 6.0; near(&format!("multipoles, kD = {kd}"), q(&run(&s, "multipole", json!({})), v), want, tol);
        if kd == 3.0 { for (m, r, tol) in [("fem", 10, 0.004), ("volume", 14, 0.013), ("boundary", 10, 0.001), ("fdtd", 14, 0.008)] { near(&format!("{m}, kD = {kd}"), q(&run(&s, m, json!({"resolution":r})), v), want, tol); } } }
}
/// Same table, cube with kD = 8. The paper does not print the area it divides by; the value fits the sphere of equal volume, not the face of the cube.
#[test] fn published_cube() {
    let d = 8.0 * 600.0 / 2.0 / PI; let s = body(d, d, glass(), "rectangle", "trapezoid");
    for (m, set, tol) in [("fem", json!({"resolution":12}), 0.003), ("volume", json!({"resolution":12}), 0.035), ("boundary", json!({"resolution":10}), 0.025), ("aperiodic", json!({"harmonics":9}), 0.01)] { near(&format!("cube, {m}"), q(&run(&s, m, set), d.powi(3)), 4.490, tol); }
    let e = [9, 15].map(|r| (q(&run(&s, "fdfd", json!({"resolution":r})), d.powi(3)) - 4.490).abs()); println!("finite differences: errors {e:?}"); assert!(e[1] < 0.05 && e[1] < 0.55 * e[0]);
}
#[test] fn silver_sphere() {
    let d = 600.0 / PI; let s = body(d, d, json!({"kind":"constant","n":0.13,"k":3.6}), "ellipse", "ellipse"); let get = |m: &str, r: i32| { let o = run(&s, m, json!({"resolution":r})).scattering.unwrap(); (o.extinction, o.absorption) }; let (e, a) = get("multipole", 10);
    let (x, y) = get("boundary", 14); near("boundary elements, extinction", x / e, 1.0, 0.003); near("boundary elements, absorption", y / a, 1.0, 0.003);
}
fn crossed(v: Value) -> Scene { sc(v) }
fn mats() -> Value { json!({"a":{"kind":"constant","n":1},"g":glass(),"l":index(0.8125, 5.25)}) }
fn power(o: &Outcome, m: i32, n: i32, up: bool) -> f64 { let q = o.orders.iter().find(|q| q.m == m && q.n == n).unwrap(); if up { q.r } else { q.t } }
/// Demésy et al., arXiv:1302.1032, table 5.5.
#[test] fn published_pyramid() {
    let s = crossed(json!({"kind":"crossed","period":1500,"periodY":1000,"superstrate":"a","substrate":"g","wavelength":1533,"theta":30,"phi":45,"psi":0,"materials":mats(),"layers":[{"thickness":250,"material":"a","shapes":[{"material":"g","profile":"trapezoid","width":1500,"topWidth":0,"depth":1000,"topDepth":0}]}]}));
    for (m, set, tol) in [("exponential", json!({"harmonics":4,"slices":12}), 1e-3), ("differential", json!({"harmonics":4,"slices":6}), 1e-3), ("chandezon", json!({"harmonics":4}), 1e-3), ("eme", json!({"harmonics":4,"slices":10}), 1e-3), ("adaptive", json!({"harmonics":5,"slices":10}), 1.5e-3), ("fem", json!({"resolution":14}), 1.5e-3), ("fdfd", json!({"resolution":14}), 1.5e-3)] {
        let o = run(&s, m, set); near(&format!("pyramid T(0,0), {m}"), power(&o, 0, 0, false), 0.96447, tol); near(&format!("pyramid R(0,0), {m}"), power(&o, 0, 0, true), 0.01938, tol); near(&format!("pyramid T(0,−1), {m}"), power(&o, 0, -1, false), 0.00692, 6e-4); }
}
/// Same source, table 5.4.
#[test] fn published_checkerboard() {
    let d = 1250.0 * 2f64.sqrt(); let s = crossed(json!({"kind":"crossed","period":d,"superstrate":"g","substrate":"a","wavelength":1000,"psi":45,"materials":mats(),"layers":[{"thickness":1000,"material":"a","shapes":[{"material":"g","profile":"trapezoid","plan":"diamond","width":d,"topWidth":d,"depth":d,"topDepth":d}]}]}));
    for (m, set, tol) in [("exponential", json!({"harmonics":6}), 1e-3), ("differential", json!({"harmonics":5}), 1e-3), ("fem", json!({"resolution":10}), 1.5e-3), ("adaptive", json!({"harmonics":6}), 7e-3), ("eme", json!({"harmonics":6}), 7e-3)] { let o = run(&s, m, set); near(&format!("checkerboard T(0,0), {m}"), power(&o, 0, 0, false), 0.17486, tol); near(&format!("checkerboard T(−1,0), {m}"), power(&o, -1, 0, false), 0.12860, tol); near(&format!("checkerboard R, {m}"), o.reflected.unwrap(), 0.10040, tol); }
}
/// Same source, table 5.7, with the dimensions assumed in `published.rs`.
#[test] fn published_holes() {
    let s = crossed(json!({"kind":"crossed","period":1000,"superstrate":"a","substrate":"g","wavelength":500,"materials":mats(),"layers":[{"thickness":50,"material":"l","shapes":[{"material":"a","profile":"trapezoid","plan":"ellipse","width":500,"topWidth":500,"depth":500,"topDepth":500}]}]}));
    for (m, set, tol) in [("exponential", json!({"harmonics":7}), 4e-3), ("fem", json!({"resolution":10}), 1.5e-3), ("fdfd", json!({"resolution":10}), 8e-3), ("adaptive", json!({"harmonics":8}), 5e-3), ("eme", json!({"harmonics":8}), 8e-3)] { let o = run(&s, m, set); near(&format!("holes R, {m}"), o.reflected.unwrap(), 0.26761, tol); near(&format!("holes T, {m}"), o.transmitted.unwrap(), 0.29110, tol); near(&format!("holes loss, {m}"), o.balance.unwrap(), 0.44148, tol); }
}
/// The field in space comes from the chosen method. Away from the surfaces all of them must show the same light.
#[test] fn fields_agree() {
    let list = |s: &Scene, names: &[(&str, Value)]| -> Vec<Vec<f64>> { names.iter().map(|(m, set)| { let k = s.k0; let mut t = Tap::new(vec![-60.0 * k, 90.0 * k], vec![40.0 * k], vec![-120.0 * k, 320.0 * k]); three(s, m, &serde_json::from_value(set.clone()).unwrap(), None, Some(&mut t)).unwrap_or_else(|e| panic!("{m}: {e}")); assert_eq!(t.out.len(), 4, "{m}"); t.out.iter().map(|f| (0..3).map(|d| f[d].norm_sqr()).sum::<f64>()).collect() }).collect() };
    let near_all = |v: Vec<Vec<f64>>, names: &[(&str, Value)], tol: f64| for (a, (m, _)) in v.iter().zip(names) { println!("{m}: {a:.4?}"); for (a, b) in a.iter().zip(&v[0]) { assert!((a / b - 1.0).abs() < tol, "{m}: {a} and {b}"); } };
    let names = [("multipole", json!({})), ("fem", json!({"resolution":10})), ("volume", json!({"resolution":14})), ("boundary", json!({"resolution":10})), ("fdtd", json!({"resolution":14})), ("fdfd", json!({"resolution":14})), ("aperiodic", json!({"harmonics":8}))]; let s = body(200.0, 200.0, glass(), "ellipse", "ellipse"); near_all(list(&s, &names), &names, 0.05);
    let s = crossed(json!({"kind":"crossed","period":400,"periodY":350,"superstrate":"a","substrate":"g","wavelength":600,"theta":15,"phi":30,"psi":20,"materials":{"a":{"kind":"constant","n":1},"g":glass(),"m":{"kind":"constant","n":2}},"layers":[{"thickness":200,"material":"a","shapes":[{"material":"m","profile":"trapezoid","width":200,"topWidth":200,"depth":160,"topDepth":160}]}]}));
    let names = [("fem", json!({"resolution":12})), ("li", json!({"harmonics":5})), ("exponential", json!({"harmonics":5})), ("differential", json!({"harmonics":5})), ("adaptive", json!({"harmonics":6})), ("eme", json!({"harmonics":6})), ("fdfd", json!({"resolution":14})), ("fdtd", json!({"resolution":14}))]; near_all(list(&s, &names), &names, 0.05);
}
/// E jumps at the surface of a metal and H does not, so H must stay calm there in every method.
#[test] fn magnetic_field_at_a_metal_surface() {
    let s = body(60.0, 60.0, index(-15.0, 0.5), "ellipse", "ellipse"); let get = |m: &str, set: Value| -> Vec<[f64; 6]> { let k = s.k0; let at = |a: f64, b: f64| -> Vec<f64> { (0..=12).map(|i| (a + (b - a) * i as f64 / 12.0) * k).collect() }; let mut t = Tap::new(at(-45.0, 45.0), vec![3.0 * k, 14.0 * k], at(-15.0, 75.0)); three(&s, m, &serde_json::from_value(set).unwrap(), None, Some(&mut t)).unwrap(); t.out.iter().map(|f| f.map(|v| v.norm())).collect() };
    let exact = get("multipole", json!({})); for (m, set, tol) in [("boundary", json!({"resolution": 8}), 0.05), ("volume", json!({"resolution": 20}), 0.15)] { let f = get(m, set); let worst = f.iter().zip(&exact).flat_map(|(a, b)| (3..6).map(move |d| (a[d] - b[d]).abs())).fold(0.0, f64::max); near(m, worst, 0.0, tol); }
}

/// Moving a periodic pattern sideways changes no power, also when shapes cross the edge of the cell.
#[test] fn shapes_across_the_edge() {
    let at = |x: f64, y: f64, turn: f64, w: f64| crossed(json!({"kind":"crossed","period":700,"periodY":600,"superstrate":"a","substrate":"g","wavelength":600,"materials":mats(),"layers":[{"thickness":200,"material":"a","shapes":[{"material":"g","profile":"trapezoid","plan":"rectangle","x":x,"y":y,"width":w,"topWidth":w,"depth":240,"topDepth":240,"turn":turn}]}]}));
    for (m, set, tol) in [("fem", json!({"resolution": 10}), 1e-3), ("fdfd", json!({"resolution": 16}), 2e-3), ("eme", json!({"harmonics": 5}), 1e-3)] {
        for (turn, w, tol) in [(0.0, 300.0, tol), (30.0, 300.0, 4.0 * tol)] { let (a, b) = (run(&at(0.0, 0.0, turn, w), m, set.clone()), run(&at(290.0, -250.0, turn, w), m, set.clone())); near(&format!("{m}, turned {turn}: reflected"), b.reflected.unwrap(), a.reflected.unwrap(), tol); near(&format!("{m}: order (1, 0)"), power(&b, 1, 0, false), power(&a, 1, 0, false), tol); }
        // Longer than the cell: the bar becomes a line without ends.
        let (a, b) = (run(&at(0.0, 0.0, 0.0, 700.0), m, set.clone()), run(&at(100.0, 0.0, 0.0, 900.0), m, set.clone())); near(&format!("{m}, line: reflected"), b.reflected.unwrap(), a.reflected.unwrap(), tol);
    }
}

/// Circular light behind a flat surface: the part with the other handedness is |tp − ts|² / 4 of Fresnel's amplitudes. A square post changes nothing, a long one does.
#[test] fn handedness() {
    let at = |theta: f64, shapes: Value, sub: f64| crossed(json!({"kind":"crossed","period":325,"periodY":325,"superstrate":"g","substrate":"b","wavelength":532,"theta":theta,"phi":if theta > 0.0 { 25 } else { 0 },"circular":true,"materials":{"a":{"kind":"constant","n":1},"g":{"kind":"constant","n":1.46},"b":{"kind":"constant","n":sub},"m":{"kind":"constant","n":2.45}},"layers":[{"thickness":600,"material":if shapes[0]["material"] == "b" { "b" } else { "a" },"shapes":shapes}]}));
    let post = |x: f64, y: f64, turn: f64| json!([{"material":"m","profile":"trapezoid","plan":"rectangle","width":x,"topWidth":x,"depth":y,"topDepth":y,"turn":turn}]);
    let flat = || { let mut v = post(200.0, 200.0, 0.0); v[0]["material"] = json!("b"); v }; let (n, ci) = (2.2, 40f64.to_radians().cos()); let ct = (1.0 - (1.46 * 40f64.to_radians().sin() / n).powi(2)).sqrt(); let (tp, ts) = (2.0 * 1.46 * ci / (n * ci + 1.46 * ct), 2.0 * 1.46 * ci / (1.46 * ci + n * ct));
    for (m, set) in [("li", json!({"harmonics":2})), ("fem", json!({"resolution":10}))] {
        near(&format!("{m}, flat, straight"), run(&at(0.0, flat(), n), m, set.clone()).flipped.unwrap(), 0.0, 1e-6); near(&format!("{m}, flat, 40°"), run(&at(40.0, flat(), n), m, set.clone()).flipped.unwrap(), n * ct / (1.46 * ci) * (tp - ts).powi(2) / 4.0, 1e-5);
        near(&format!("{m}, square post"), run(&at(0.0, post(154.0, 154.0, 0.0), 1.0), m, set).flipped.unwrap(), 0.0, 1e-3);
    }
    let fin = |turn: f64, m: &str, set: Value| run(&at(0.0, post(250.0, 95.0, turn), 1.0), m, set).flipped.unwrap(); let want = fin(0.0, "fem", json!({"resolution":12})); assert!(want > 0.93 && want < 0.96, "{want}");
    for (m, set) in [("normal", json!({"harmonics":5})), ("li", json!({"harmonics":6})), ("eme", json!({"harmonics":6}))] { near(&format!("{m}, fin"), fin(0.0, m, set), want, 3e-3); } near("fem, turned a quarter", fin(90.0, "fem", json!({"resolution":12})), want, 2e-3);
    assert!(run(&crossed(json!({"kind":"crossed","period":325,"periodY":325,"superstrate":"a","substrate":"a","wavelength":532,"materials":{"a":{"kind":"constant","n":1}},"layers":[{"thickness":10,"material":"a"}]})), "li", json!({"harmonics":2})).flipped.is_none());
}
