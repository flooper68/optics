//! Recalculation of published results. Tolerances state how closely each value is reproduced.
use optics_core::{chandezon, crossed::*, fdtd3, fem, fourier::{self, Variant}, grid, outcome::*, scatter, scene::*};
use serde_json::{json, Value};
fn sc(v: Value) -> Scene { serde_json::from_value::<SceneInput>(v).unwrap().resolve().unwrap() }
fn index(re: f64, im: f64) -> Value { let m = re.hypot(im); json!({"kind":"constant","n":((m + re) / 2.0).sqrt(),"k":((m - re) / 2.0).sqrt()}) }
fn near(name: &str, got: f64, want: f64, tol: f64) { println!("{name}: {got:.5} (published {want})"); assert!((got - want).abs() <= tol, "{name}: {got} differs from {want} by more than {tol}"); }
fn r(o: &Outcome, m: i32) -> f64 { o.orders.iter().find(|q| q.m == m && q.n == 0).unwrap().r }
fn t(o: &Outcome, m: i32, n: i32) -> f64 { o.orders.iter().find(|q| q.m == m && q.n == n).unwrap().t }
fn f(s: &Scene, v: Variant, harmonics: usize, slices: usize) -> Outcome { fourier::solve_scene(s, v, &Settings { harmonics, slices, ..Default::default() }, None).unwrap() }
fn e(s: &Scene, resolution: f64) -> Outcome { fem::solve(s, &Settings { resolution, ..Default::default() }, None).unwrap() }

fn lamellar(p: &str) -> Scene { sc(json!({"kind":"grating","period":1000,"wavelength":1000,"theta":30,"polarization":p,"superstrate":"a","substrate":"m","materials":{"a":{"kind":"constant","n":1},"m":index(-44.9757, 2.9524)},"layers":[{"thickness":1000,"material":"a","shapes":[{"material":"m","profile":"trapezoid","width":500,"topWidth":500}]}]})) }
/// Demésy et al., arXiv:1302.1032, table 5.1. The TE value printed as R0 is our order −1.
#[test] fn lamellar_metal() {
    let (te, tm) = (lamellar("TE"), lamellar("TM")); let (a, b) = (f(&te, Variant::Adaptive, 20, 1), f(&tm, Variant::Adaptive, 20, 1)); near("lamellar TE, order −1", r(&a, -1), 0.7342789, 1e-4); near("lamellar TM, order 0", r(&b, 0), 0.8484781, 2e-4);
    near("lamellar TE, finite elements", r(&e(&te, 32.0), -1), 0.7342789, 3e-4); near("lamellar TM, finite elements", r(&e(&tm, 32.0), 0), 0.8484781, 2e-4);
}
/// Maystre and Popov, arXiv:1406.0313, table 4.4.
#[test] fn aluminium_sine() {
    for (p, r1, total) in [("TE", 0.5204, 0.9655), ("TM", 0.4320, 0.9518)] { let s = sc(json!({"kind":"grating","period":400,"wavelength":300,"theta":10,"polarization":p,"superstrate":"a","substrate":"m","materials":{"a":{"kind":"constant","n":1},"m":{"kind":"constant","n":4.2,"k":21.5}},"layers":[{"thickness":100,"material":"a","shapes":[{"material":"m","profile":"sine","width":400}]}]}));
        let o = chandezon::solve(&s, &Settings { harmonics: 20, ..Default::default() }, None).unwrap(); near(&format!("aluminium sine {p}, order −1"), r(&o, -1), r1, 1e-4); near(&format!("aluminium sine {p}, sum"), o.reflected.unwrap(), total, 1.5e-4);
        let o = e(&s, 14.0); near(&format!("aluminium sine {p}, finite elements"), r(&o, -1), r1, 4e-4); }
}
/// Same source, table 4.6.
#[test] fn elliptic_rods() {
    for (p, want) in [("TE", 0.2070), ("TM", 0.8187)] { let s = sc(json!({"kind":"grating","period":800,"wavelength":600,"theta":20,"polarization":p,"superstrate":"a","substrate":"a","materials":{"a":{"kind":"constant","n":1},"m":{"kind":"constant","n":1.4}},"layers":[{"thickness":400,"material":"a","shapes":[{"material":"m","profile":"ellipse","width":600}]}]}));
        near(&format!("rods {p}, differential"), t(&f(&s, Variant::Differential, 18, 60), 0, 0), want, 2e-4); // A staircase of slices converges slowly for TM.
        near(&format!("rods {p}, Li"), t(&f(&s, Variant::Li, 12, 120), 0, 0), want, if p == "TM" { 2.5e-3 } else { 5e-4 }); near(&format!("rods {p}, finite elements"), t(&e(&s, 60.0), 0, 0), want, 2e-4);
        near(&format!("rods {p}, finite differences"), t(&grid::frequency_domain(&s, &Settings { resolution: 60.0, ..Default::default() }, None).unwrap(), 0, 0), want, 0.014); }
}
/// Same source, table 4.5. Printed with n = 0.006 + 3.75i; only 0.06 + 3.75i gives the printed TE values.
#[test] fn buried_silver() {
    let s = |n: f64| sc(json!({"kind":"grating","period":900,"wavelength":600,"polarization":"TE","superstrate":"a","substrate":"m","materials":{"a":{"kind":"constant","n":1},"d":{"kind":"constant","n":1.5},"m":{"kind":"constant","n":n,"k":3.75}},"layers":[{"thickness":350,"material":"d"},{"thickness":450,"material":"d","shapes":[{"material":"m","profile":"trapezoid","width":900,"topWidth":0}]}]}));
    let o = e(&s(0.06), 40.0); near("buried silver TE with n = 0.06, order 0", r(&o, 0), 0.5153, 3e-4); near("buried silver TE with n = 0.06, sum", o.reflected.unwrap(), 0.9593, 1e-3);
    let o = e(&s(0.006), 40.0); println!("as printed, n = 0.006: {:.4}, {:.4}", r(&o, 0), o.reflected.unwrap()); assert!((o.reflected.unwrap() - 0.9958).abs() < 5e-4);
}
fn mats() -> Value { json!({"a":{"kind":"constant","n":1},"g":{"kind":"constant","n":1.5},"l":index(0.8125, 5.25),"d":{"kind":"constant","n":12f64.sqrt()}}) }
fn x(s: &Scene, rule: Rule, harmonics: usize, slices: usize) -> Outcome { solve_crossed(s, rule, &Settings { harmonics, slices, ..Default::default() }, None).unwrap() }
/// Demésy et al., table 5.4 (after Li, 1997). Order signs depend on the polarization convention.
#[test] fn checkerboard() {
    let d = 1250.0 * 2f64.sqrt(); let s = sc(json!({"kind":"crossed","period":d,"superstrate":"g","substrate":"a","wavelength":1000,"psi":45,"materials":mats(),"layers":[{"thickness":1000,"material":"a","shapes":[{"material":"g","profile":"trapezoid","plan":"diamond","width":d,"topWidth":d,"depth":d,"topDepth":d}]}]}));
    let o = x(&s, Rule::Normal, 6, 1); near("checkerboard T(0,0)", t(&o, 0, 0), 0.17486, 1e-3); near("checkerboard T(−1,0)", t(&o, -1, 0), 0.12860, 3e-4); near("checkerboard T(−1,−1)", t(&o, -1, -1), 0.06196, 3e-4); near("checkerboard T(−1,1)", t(&o, -1, 1), 0.04308, 3e-4); near("checkerboard R", o.reflected.unwrap(), 0.10040, 3e-4);
}
/// Demésy et al., table 5.5.
#[test] fn pyramid() {
    let s = sc(json!({"kind":"crossed","period":1500,"periodY":1000,"superstrate":"a","substrate":"g","wavelength":1533,"theta":30,"phi":45,"psi":0,"materials":mats(),"layers":[{"thickness":250,"material":"a","shapes":[{"material":"g","profile":"trapezoid","width":1500,"topWidth":0,"depth":1000,"topDepth":0}]}]}));
    let o = x(&s, Rule::Normal, 4, 12); near("pyramid R(0,0)", r(&o, 0), 0.01938, 2e-4); near("pyramid R(−1,0)", r(&o, -1), 0.00251, 1e-4); near("pyramid T(0,0)", t(&o, 0, 0), 0.96447, 6e-4); near("pyramid T(0,−1)", t(&o, 0, -1), 0.00692, 3e-4); near("pyramid T(1,0)", t(&o, 1, 0), 0.00290, 3e-4);
    let o = fdtd3::solve(&s, &Settings { resolution: 18.0, padding: 0.3, ..Default::default() }, None, None).unwrap(); near("pyramid R(0,0), 3D time domain", r(&o, 0), 0.01938, 1e-3); near("pyramid T(0,0), 3D time domain", t(&o, 0, 0), 0.96447, 0.015);
}
/// Demésy et al., table 5.7. The chapter does not print period, hole diameter and thickness; 1000, 500 and 50 nm are assumed.
#[test] fn lossy_holes() {
    let s = sc(json!({"kind":"crossed","period":1000,"superstrate":"a","substrate":"g","wavelength":500,"materials":mats(),"layers":[{"thickness":50,"material":"l","shapes":[{"material":"a","profile":"trapezoid","plan":"ellipse","width":500,"topWidth":500,"depth":500,"topDepth":500}]}]}));
    let o = x(&s, Rule::Normal, 6, 1); near("holes R(0,0)", r(&o, 0), 0.24415, 1e-3); near("holes R", o.reflected.unwrap(), 0.26761, 1e-3); // Transmission still falls slowly towards the published value at this truncation.
    near("holes T", o.transmitted.unwrap(), 0.29110, 5e-3); near("holes loss", o.balance.unwrap(), 0.44148, 5e-3);
}
/// MPB tutorial, 32 × 32 grid. A variational plane-wave result cannot lie below the exact band.
#[test] fn rod_bands() {
    for (angle, lo, hi, tol) in [(90, 0.282623311, 0.419334799, 2.5e-3), (60, 0.275065617, 0.446289919, 1.2e-3)] { let s = sc(json!({"kind":"crossed","period":1000,"latticeAngle":angle,"superstrate":"a","substrate":"a","wavelength":1000,"materials":mats(),"layers":[{"thickness":1000,"material":"a","shapes":[{"material":"d","profile":"trapezoid","plan":"ellipse","width":400,"topWidth":400,"depth":400,"topDepth":400}]}]}));
        let b = bands(&s, &Settings { harmonics: 6, ..Default::default() }, 3, 4).unwrap(); let a = b.tm.iter().map(|v| v[0]).fold(0.0, f64::max); let z = b.tm.iter().map(|v| v[1]).fold(9.0, f64::min); near(&format!("{angle}° lattice, lower edge"), a, lo, tol); near(&format!("{angle}° lattice, upper edge"), z, hi, tol);
        if angle == 90 { near("lower edge, real-space grid extrapolated", a, 0.280655, 1e-4); near("upper edge, real-space grid extrapolated", z, 0.417151, 4e-4); } }
}
/// Every open-domain method against the exact multipole series.
#[test] fn cylinders() {
    for (p, n, k, d, ltol) in [("TE", 1.5, 0.1, 300.0, 0.02), ("TM", 1.5, 0.1, 300.0, 0.02), ("TE", 0.2, 3.0, 200.0, 0.02), ("TM", 0.2, 3.0, 200.0, 0.02)] {
        let s = sc(json!({"kind":"finite","period":d + 600.0,"superstrate":"a","substrate":"a","wavelength":632.8,"polarization":p,"materials":{"a":{"kind":"constant","n":1},"m":{"kind":"constant","n":n,"k":k}},"layers":[{"thickness":d,"material":"a","shapes":[{"material":"m","profile":"ellipse","width":d}]}]}));
        let want = scatter::multipole(&s, None).unwrap().scattering.unwrap(); let set = Settings::default(); let mut all = vec![("boundary elements", scatter::boundary(&s, &set, None)), ("finite elements", fem::solve(&s, &set, None)), ("finite differences", grid::frequency_domain(&s, &set, None))]; if k < 1.0 { all.push(("aperiodic Fourier", fourier::solve_scene(&s, Variant::Aperiodic, &Settings { harmonics: 30, ..set }, None))); all.push(("volume integral", scatter::volume(&s, &set, None))); }
        for (name, o) in all { let q = o.unwrap().scattering.unwrap(); let err = (q.scattering / want.scattering - 1.0).abs(); println!("{p} n={n}+{k}i {name}: scattering {:.2} nm (exact {:.2}), absorption {:.2} ({:.2})", q.scattering, want.scattering, q.absorption, want.absorption); // A square grid resolves the surface field of a metal in TM slowly.
            assert!(err < if name == "finite differences" && p == "TM" && k > 1.0 { 0.08 } else { ltol }, "{name} {p}: {err}"); }
    }
}
