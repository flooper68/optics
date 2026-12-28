//! A coil with alternating current above a plate, with and without a slot: against independent formulas, against each other, and against the measurement of TEAM problem 15.
//! The limits were fixed before the solver was written.
use num_complex::Complex64 as C; use optics_core::sim::{self, coil::Coil, record::Report}; use serde_json::{json, Value};
use std::f64::consts::PI;
const MU: f64 = 1.25663706212e-6;

fn run(v: &Value) -> Result<Report, String> { sim::solve(&serde_json::from_value(v.clone()).map_err(|e| e.to_string())?) }
/// A coil in mm above z = 0: inner and outer radius, height, distance to the plate, turns, frequency.
struct Kind { size: [f64; 4], turns: f64, frequency: f64 }
const FIRST: Kind = Kind { size: [6.15, 12.4, 6.15, 0.88], turns: 3790.0, frequency: 900.0 };
const SECOND: Kind = Kind { size: [9.34, 18.4, 9.0, 2.03], turns: 408.0, frequency: 7000.0 };
const SLOT: [f64; 3] = [12.6, 0.28, 5.0];
impl Kind {
    fn omega(&self) -> f64 { 2.0 * PI * self.frequency }
    fn up(&self) -> f64 { (self.size[3] + self.size[2] / 2.0) * 1e-3 }
    fn coil(&self) -> Coil { serde_json::from_value(self.json([0.0, 0.0])).unwrap() }
    fn json(&self, at: [f64; 2]) -> Value { json!({"center":[at[0]*1e-3,at[1]*1e-3,self.up()],"inner":self.size[0]*1e-3,"outer":self.size[1]*1e-3,"length":self.size[2]*1e-3,"turns":self.turns,"current":{"wave":{"value":1.0,"turns":self.frequency}}}) }
    fn problem(&self, method: &str, space: Value, half: f64, slot: [f64; 3], places: &[[f64; 2]]) -> Value {
        let [l, w, d] = slot.map(|v| v * 1e-3); let at: Vec<[f64; 3]> = places.iter().map(|p| [p[0] * 1e-3, p[1] * 1e-3, self.up()]).collect();
        json!({"method":method,"space":space,"fill":[{"shape":{"block":{"from":[-half,-half,-0.01222],"to":[half,half,0]}},"hold":3.06e7},{"shape":{"block":{"from":[-l/2.0,-w/2.0,-d],"to":[l/2.0,w/2.0,0]}},"flaw":true}],
            "magnets":[{"body":{"coil":self.json([0.0,0.0])}}],"scan":at,"probes":[{"resistance":{"flaw":true}},{"inductance":{"flaw":true}},{"resistance":{}},{"inductance":{}}]})
    }
    /// The method with cells only in the slot.
    fn slot(&self, slot: [f64; 3], places: &[[f64; 2]]) -> Value { let f = |a: usize| if slot[a] < 1.0 { slot[a] / 2.0 } else { 0.8 } * 1e-3; self.problem("slot", json!({"from":[-0.1,-0.1,-0.1],"to":[0.1,0.1,0.1],"cell":2e-3,"growth":1.7,"fine":[[0,0,1e-3,f(0)],[1,0,1e-3,f(1)],[2,0,1e-3,f(2)]]}), 0.1, slot, places) }
    /// The method with cells in the whole box. `s` is the size of the cells.
    fn tone(&self, s: f64, places: &[[f64; 2]]) -> Value {
        let (a, w, d, e) = (6.3e-3, 0.14e-3, 5e-3, 0.1e-3); let layer = (1.0 / (PI * self.frequency * MU * 3.06e7).sqrt() / 4.0).min(0.6e-3) * s; let mut fine = vec![json!([0, -a + e, a - e, a / 6.0 * s]), json!([1, -w, w, 2.0 * w]), json!([2, -d + e, 0, layer]), json!([2, -d - e, -d + e, 2.0 * e]), json!([2, -0.01222, -d - e, 2.0 * layer])];
        for (axis, from, to, h) in [(0, a - e, a + e, 2.0 * e), (0, a + e, 0.03, 2e-3 * s), (0, 0.03, 0.05, 3e-3 * s), (1, w, 6e-3, 0.6e-3 * s), (1, 6e-3, 0.02, 1.5e-3 * s), (1, 0.02, 0.05, 3e-3 * s)] { fine.push(json!([axis, from, to, h])); fine.push(json!([axis, -to, -from, h])); }
        self.problem("tone", json!({"from":[-0.2,-0.2,-0.17],"to":[0.2,0.2,0.16],"cell":0.04,"growth":1.35,"fine":fine}), 0.05, SLOT, places)
    }
    fn exact(&self) -> C { self.coil().plate(self.omega(), 3.06e7, 0.0, 0.01222).unwrap() }
    /// Impedances from a pair of probes, by the number of the first one.
    fn read(&self, r: &Report, first: usize) -> Vec<C> { r.probes[first].values.iter().zip(&r.probes[first + 1].values).map(|(a, l)| C::new(*a, self.omega() * l)).collect() }
}
fn near(a: C, b: C, whole: f64, limit: f64) { let miss = (a - b).norm() / whole; println!("{a:.5} against {b:.5}: {:.3} %", 100.0 * miss); assert!(miss < limit, "{a} against {b}"); }

/// Sums over the cross-section of the winding.
fn winding(k: &Kind, n: usize, mut f: impl FnMut(f64, f64, f64)) { let [a, b, h, _] = k.size.map(|v| v * 1e-3); for i in 0..n { for j in 0..n { let t = |i: usize| (i as f64 + 0.5) / n as f64; f(a + (b - a) * t(i), k.up() + h * (t(j) - 0.5), k.turns / (n * n) as f64); } } }
#[test] fn a_coil_alone_by_waves_and_by_rings() {
    // The flux through its own turns, from the potential of rings (elliptic integrals), against the integral over waves (Bessel functions).
    for k in [FIRST, SECOND] { let c = k.coil(); let mut flux = 0.0; winding(&k, 24, |r, z, n| flux += n * 2.0 * PI * r * c.shape([r, 0.0, z]).0[1]); println!("{:.6} mH", c.alone() * 1e3); assert!((flux / c.alone() - 1.0).abs() < 2e-3, "{flux} against {}", c.alone()); }
}
#[test] fn the_field_of_a_coil_is_the_turn_of_its_potential() {
    let c = FIRST.coil(); let h = 1e-6; for p in [[3e-3, 4e-3, -2e-3], [0.02, -0.01, 5e-3], [1e-4, 0.0, -1e-3], [9e-3, 1e-3, -1e-4]] {
        let d = |of: usize, by: usize| { let mut q = p; q[by] += h; let up = c.shape(q).0[of]; q[by] -= 2.0 * h; (up - c.shape(q).0[of]) / (2.0 * h) }; let want = [d(2, 1) - d(1, 2), d(0, 2) - d(2, 0), d(1, 0) - d(0, 1)]; let got = c.shape(p).1; let size = got.iter().map(|v| v * v).sum::<f64>().sqrt(); for i in 0..3 { assert!((got[i] - want[i]).abs() < 1e-5 * size, "{got:?} against {want:?}"); }
    }
}
#[test] fn the_formula_for_a_plate_at_both_ends() {
    let k = FIRST; let c = k.coil(); let w = k.omega();
    // A perfect conductor answers with a mirror image of the coil: the flux of the image through the turns is taken away.
    let mut image = 0.0; winding(&k, 24, |r, z, n| image += n * 2.0 * PI * r * c.shape([r, 0.0, -z]).0[1]); let z = c.plate(w, 1e18, 0.0, 0.01).unwrap(); near(z, C::new(0.0, -w * image), w * image, 2e-3);
    // In a very poor conductor, the coil's own field drives the currents, and their heat is the resistance: ω²σ ∫ A² dV.
    let sigma = 10.0; let (n, thick) = (60, 0.01); let mut heat = 0.0; for i in 0..1200 { let r = (i as f64 + 0.5) * 0.4e-3; for j in 0..n { let z = -(j as f64 + 0.5) * thick / n as f64; heat += c.shape([r, 0.0, z]).0[1].powi(2) * 2.0 * PI * r * 0.4e-3 * thick / n as f64; } }
    let got = c.plate(w, sigma, 0.0, thick).unwrap().re; let want = w * w * sigma * heat; println!("{got:e} against {want:e}"); assert!((got / want - 1.0).abs() < 5e-3);
}

#[test] fn a_plate_and_its_heat_on_a_coarse_grid() {
    let k = FIRST; let mut v = k.tone(3.0, &[[0.0, 0.0]]); let o = v.as_object_mut().unwrap(); o.remove("scan"); let step = 0.25 / k.frequency; o.insert("step".into(), json!(step)); o.insert("duration".into(), json!(4.0 * step)); o["probes"] = json!([{"resistance":{}},{"inductance":{}},{"heat":{}},{"resistance":{"flaw":true}},{"inductance":{"flaw":true}}]);
    let r = run(&v).unwrap(); let (all, flaw) = (k.read(&r, 0)[0], k.read(&r, 3)[0]); let exact = k.exact(); near(all - flaw, exact, exact.norm(), 0.03);
    // Four moments, a quarter turn apart, give the mean heat. One ampere at its largest is half of a square ampere on average.
    let heat = r.probes[2].values.iter().sum::<f64>() / 4.0; println!("heat {heat}, resistance {}", all.re); assert!((heat / (all.re / 2.0) - 1.0).abs() < 1e-3);
}
#[test] fn a_slot_by_two_methods_on_a_coarse_grid() {
    // Beside the line of the slot, its currents also run along it and downwards.
    let places = [[9.0, 0.0], [6.0, 5.0]]; let k = FIRST; let (a, b) = (k.read(&run(&k.tone(2.5, &places)).unwrap(), 0), k.read(&run(&k.slot(SLOT, &places)).unwrap(), 0)); for (a, b) in a.iter().zip(&b) { near(*a, *b, 13.27, 0.05); }
}
#[test] fn a_slot_does_not_depend_on_its_direction_or_side() {
    let places = [[7.0, 0.0], [4.0, 5.0], [0.0, 9.0]]; let k = FIRST; let along = k.read(&run(&k.slot(SLOT, &places)).unwrap(), 0); let turned = k.read(&run(&k.slot([SLOT[1], SLOT[0], SLOT[2]], &places.map(|p| [-p[1], p[0]]))).unwrap(), 0); let other = k.read(&run(&k.slot(SLOT, &places.map(|p| [-p[0], -p[1]]))).unwrap(), 0);
    for i in 0..3 { near(turned[i], along[i], 13.0, 2e-3); near(other[i], along[i], 13.0, 1e-9); }
}
/// TEAM problem 15: position in mm, change of the inductance (mH, µH) and of the resistance (Ω). A part of the tables; `scripts/simulations/coil-crack.ts` compares all places.
const LOW: [[f64; 3]; 5] = [[0.0, 0.39, 0.2], [5.0, 1.55, -1.2], [9.0, 2.27, -1.85], [13.0, 1.62, -0.6], [18.0, 0.31, 0.55]];
const HIGH: [[f64; 3]; 4] = [[5.0, 2.0, 0.06], [9.0, 6.6, 0.15], [13.0, 9.5, 0.19], [21.0, 3.0, 0.08]];
fn team(k: &Kind, rows: &[[f64; 3]], unit: f64, problem: impl Fn(&Kind, &[[f64; 2]]) -> Value) -> Vec<C> { let places: Vec<[f64; 2]> = rows.iter().map(|r| [r[0], 0.0]).collect(); let got = k.read(&run(&problem(k, &places)).unwrap(), 0); let want: Vec<C> = rows.iter().map(|r| C::new(r[2], k.omega() * r[1] * unit)).collect(); let most = want.iter().map(|z| z.norm()).fold(0.0, f64::max); for (g, w) in got.iter().zip(&want) { near(*g, *w, most, 0.05); } got }
#[test] fn team_problem_15_with_cells_in_the_slot() { team(&FIRST, &LOW, 1e-3, |k, p| k.slot(SLOT, p)); team(&SECOND, &HIGH, 1e-6, |k, p| k.slot(SLOT, p)); }
#[test] #[ignore = "bun run regression currents"] fn team_problem_15() {
    let a = team(&FIRST, &LOW, 1e-3, |k, p| k.tone(1.5, p)); let b = team(&FIRST, &LOW, 1e-3, |k, p| k.slot(SLOT, p)); for (a, b) in a.iter().zip(&b) { near(*a, *b, 12.97, 0.03); }
    let a = team(&SECOND, &HIGH[1..3], 1e-6, |k, p| k.tone(2.0, p)); let b = team(&SECOND, &HIGH[1..3], 1e-6, |k, p| k.slot(SLOT, p)); for (a, b) in a.iter().zip(&b) { near(*a, *b, 0.459, 0.03); }
}
#[test] fn what_the_methods_for_a_coil_refuse() {
    let refused = |v: Value, part: &str| { let e = run(&v).err().unwrap_or_else(|| panic!("accepted, wanted: {part}")); assert!(e.contains(part), "{e}"); }; let k = FIRST; let here = [[0.0, 0.0]]; let change = |mut v: Value, f: &dyn Fn(&mut Value)| { f(&mut v); v };
    for v in [k.slot(SLOT, &here), k.tone(3.0, &here)] { refused(change(v.clone(), &|v| v["magnets"] = json!([])), "one coil"); refused(change(v.clone(), &|v| v["magnets"][0]["body"]["coil"]["inner"] = json!(0.02)), "coil is empty"); refused(change(v.clone(), &|v| v["magnets"][0]["body"]["coil"]["current"] = json!({"steady":1.0})), ""); }
    refused(change(k.slot(SLOT, &here), &|v| v["scan"] = json!([[0.0, 0.0, 1e-3]])), "above the plate"); refused(change(k.slot([12.6, 0.28, 12.22], &here), &|_| ()), "below the flaw"); refused(change(k.slot(SLOT, &here), &|v| v["probes"] = json!([{"heat":{}}])), "only resistance and inductance"); refused(change(k.tone(3.0, &here), &|v| v["method"] = json!("spread")), "");
    for v in [k.slot(SLOT, &here), k.tone(3.0, &here)] { refused(change(v, &|v| v["every"] = json!(2)), "each of its places"); } refused(change(k.tone(3.0, &here), &|v| v["energy"] = json!(1)), "no account");
    // Sunk into the plate, also by very little. Below the plate it may stand.
    let deep = |z: f64| change(k.tone(3.0, &here), &move |v| v["scan"] = json!([[0.009, 0.0, z]])); for z in [-2e-3, 3.0e-3] { refused(deep(z), "inside the material"); } assert!(run(&deep(-0.017)).is_ok());
    // A sheet so thin that it lies between the points of the winding that are looked at. And a rod inside the coil that it nearly touches: that is allowed.
    let only = |shape: Value| change(k.tone(3.0, &[[0.0, 0.0]]), &move |v| { v["fill"] = json!([{"shape":shape,"hold":3.06e7}]); v["probes"] = json!([{"resistance":{}}]); });
    refused(only(json!({"block":{"from":[-0.03,-0.03,0.0032],"to":[0.03,0.03,0.00325]}})), "inside the material"); for r in [6.0e-3, 6.05e-3, 6.1e-3] { if let Err(e) = run(&only(json!({"wire":{"from":[0,0,-0.01],"to":[0,0,0.01],"radius":r}}))) { panic!("rod of {r} m: {e}"); } }
    let narrow = |half: f64| change(k.slot(SLOT, &[[9.0, 0.0]]), &move |v| v["fill"][0]["shape"]["block"] = json!({"from":[-half,-half,-0.01222],"to":[half,half,0]})); refused(narrow(0.012), "wide plate"); assert!(run(&narrow(0.034)).is_ok());
}
