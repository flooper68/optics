//! Independent checks between discretizations.
use faer::{prelude::*, sparse::{SparseColMat, Triplet}};
use optics_core::{fdtd3, fem, grid, math::*, outcome::*, scene::*};
use serde_json::json;
/// Nearest eigenfrequency (a/λ) of a square lattice of rods from a real-space grid and shifted inverse iteration.
fn grid_band(n: usize, k: (f64, f64), near: f64) -> f64 {
    let h = 1.0 / n as f64; let s = 16; let tau = 2.0 * std::f64::consts::PI;
    let eps = |i: usize, j: usize| (0..s * s).map(|q| { let (x, y) = ((i as f64 + ((q % s) as f64 + 0.5) / s as f64) * h - 0.5, (j as f64 + ((q / s) as f64 + 0.5) / s as f64) * h - 0.5); if x * x + y * y < 0.04 { 12.0 } else { 1.0 } }).sum::<f64>() / (s * s) as f64;
    let e: Vec<f64> = (0..n * n).map(|c| eps(c % n, c / n)).collect(); let sh = (tau * near).powi(2); let mut t = vec![]; let (px, py) = (cis(tau * k.0), cis(tau * k.1));
    for j in 0..n { for i in 0..n { let c0 = j * n + i; t.push(Triplet::new(c0, c0, c(4.0 / h / h - sh * e[c0]))); let mut p = |a: usize, v: c64| t.push(Triplet::new(c0, a, v * (-1.0 / h / h)));
        if i + 1 < n { p(c0 + 1, ONE) } else { p(j * n, px) } if i > 0 { p(c0 - 1, ONE) } else { p(j * n + n - 1, px.conj()) } if j + 1 < n { p(c0 + n, ONE) } else { p(i, py) } if j > 0 { p(c0 - n, ONE) } else { p((n - 1) * n + i, py.conj()) } } }
    let lu = SparseColMat::<usize, c64>::try_new_from_triplets(n * n, n * n, &t).unwrap().sp_lu().unwrap(); let mut u: Vec<c64> = (0..n * n).map(|i| cis(i as f64 * 1.7) + 0.3).collect(); let mut l = 0.0;
    for _ in 0..60 { let b: Vec<c64> = u.iter().zip(&e).map(|(u, e)| u * *e).collect(); let v = to_vec(&lu.solve(&col(&b))); let num: f64 = v.iter().zip(&b).map(|(v, b)| (v.conj() * b).re).sum(); let den: f64 = v.iter().zip(&e).map(|(v, e)| v.norm_sqr() * e).sum(); l = sh + num / den; u = v.iter().map(|v| v / den.sqrt()).collect(); } l.sqrt() / tau
}
#[test] fn band_edges_on_a_real_space_grid() { for (k, near, want) in [((0.5, 0.5), 0.27, 0.280655), ((0.5, 0.0), 0.41, 0.417151)] { let (a, b) = (grid_band(32, k, near), grid_band(64, k, near)); let v = b + (b - a) / 3.0; println!("{v}"); assert!((v - want).abs() < 6e-5); } }
#[test] fn three_dimensional_grid_converges_at_second_order() {
    let s = serde_json::from_value::<SceneInput>(json!({"kind":"crossed","period":300,"superstrate":"a","substrate":"g","wavelength":600,"theta":30,"phi":20,"psi":35,"materials":{"a":{"kind":"constant","n":1},"g":{"kind":"constant","n":1.5}},"layers":[]})).unwrap().resolve().unwrap();
    let e = [12.0, 24.0].map(|r| fdtd3::solve(&s, &Settings { resolution: r, padding: 0.3, ..Default::default() }, None, None).unwrap().reflected.unwrap() - 0.03596); println!("{e:?}"); assert!(e[1].abs() < 1e-3 && e[0] / e[1] > 3.0 && e[0] / e[1] < 5.5);
}
#[test] fn grids_agree_with_finite_elements() { for p in ["TE", "TM"] {
    let s = serde_json::from_value::<SceneInput>(json!({"kind":"grating","period":800,"superstrate":"a","substrate":"a","wavelength":600,"theta":20,"polarization":p,"materials":{"a":{"kind":"constant","n":1},"g":{"kind":"constant","n":1.4}},"layers":[{"thickness":400,"material":"a","shapes":[{"material":"g","profile":"trapezoid","width":600,"topWidth":600}]}]})).unwrap().resolve().unwrap(); let set = Settings { resolution: 20.0, ..Default::default() };
    let want = fem::solve(&s, &Settings { resolution: 40.0, ..set }, None).unwrap(); for (n, o) in [("fdfd", grid::frequency_domain(&s, &set, None).unwrap()), ("fdtd", grid::time_domain(&s, &set, None).unwrap())] { println!("{p} {n} {:?} {:?}", o.reflected, want.reflected); assert!((o.reflected.unwrap() - want.reflected.unwrap()).abs() < 0.012); assert!(o.balance.unwrap().abs() < 5e-3); } } }
#[test] fn json_entry_point() {
    let scene = json!({"kind":"grating","period":800,"superstrate":"a","substrate":"a","wavelength":600,"theta":20,"polarization":"TM","materials":{"a":{"kind":"constant","n":1},"g":{"kind":"constant","n":1.4}},"layers":[{"thickness":400,"material":"a","shapes":[{"material":"g","profile":"trapezoid","width":600,"topWidth":600}]}]});
    for m in ["laurent", "li", "adaptive", "exponential", "differential", "eme", "fem", "fdfd", "effective", "beam"] { let (j, d) = optics_core::api::run(&json!({"scene":scene,"method":m,"settings":{"harmonics":8},"field":{"nx":20,"nz":30,"above":300,"below":300}}).to_string()); let v: serde_json::Value = serde_json::from_str(&j).unwrap(); assert!(v["ok"]["transmitted"].is_number(), "{m}: {j}"); assert_eq!(d.len(), 1200, "{m}"); assert!(d.iter().all(|v| v.is_finite()), "{m} field"); }
    let (j, _) = optics_core::api::run(&json!({"scene":scene,"method":"multipole"}).to_string()); assert!(j.contains("error"), "{j}"); assert!(optics_core::api::run("{}").0.contains("Invalid input"));
}
