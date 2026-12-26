//! The general simulation core against exact answers. The allowed errors were fixed before the solvers were written.
use optics_core::sim::{self, *}; use serde_json::{json, Value}; use std::f64::consts::PI;
const MM: f64 = 1e-3; const C: f64 = 299792458.0; const MU: f64 = 1.25663706212e-6;
fn run(v: Value) -> Report { sim::solve(&serde_json::from_value(v).unwrap()).unwrap() }
fn refuse(v: Value) -> String { sim::solve(&serde_json::from_value(v).unwrap()).unwrap_err() }
/// Love's integral equation for two equal round discs, solved with 120 Gauss points: farads.
fn love(a: f64, d: f64) -> f64 {
    let n = 120; let k = d / a; let (mut x, mut w) = (vec![0.0; n], vec![0.0; n]);
    for i in 0..n { let mut z = (PI * (i as f64 + 0.75) / (n as f64 + 0.5)).cos(); for _ in 0..50 { let (mut p, mut q) = (1.0, 0.0); for j in 0..n { let t = ((2 * j + 1) as f64 * z * p - j as f64 * q) / (j + 1) as f64; q = p; p = t; } let s = n as f64 * (z * p - q) / (z * z - 1.0); z -= p / s; w[i] = 2.0 / ((1.0 - z * z) * s * s); } x[i] = z; }
    let mut f = vec![1.0; n]; for _ in 0..4000 { f = (0..n).map(|i| 1.0 + (0..n).map(|j| w[j] / PI * k / (k * k + (x[i] - x[j]).powi(2)) * f[j]).sum::<f64>()).collect(); } 2.0 * 8.8541878128e-12 * a * f.iter().zip(&w).map(|(f, w)| f * w).sum::<f64>()
}
#[test] fn discs_at_rest_have_the_capacitance_of_love() {
    let c = |s: f64| { let (g, h, r) = (0.1 * MM * s, 0.3 * MM * s, 60.0 * MM); let o = run(json!({"method":"still","space":{"from":[-r,-r,-r],"to":[r,r,r],"cell":8.0*MM,"growth":1.25,"sides":["metal","metal","metal","metal","metal","metal"],"fine":[[0,-10.4*MM,10.4*MM,h],[1,-10.4*MM,10.4*MM,h],[2,-0.5*MM,0.5*MM,g]]},
        "metal":[{"disc":{"center":[0,0,-0.5*MM],"radius":10.0*MM}},{"disc":{"center":[0,0,0.5*MM],"radius":10.0*MM}}],"sources":[{"circuit":{"axis":2,"from":[0,0,-0.5*MM],"to":0.5*MM,"ohm":50,"volt":{"steady":1.0}}}],
        "probes":[{"charge":{"from":[-14.0*MM,-14.0*MM,0.1*MM],"to":[14.0*MM,14.0*MM,6.0*MM]}},{"voltage":{"axis":2,"from":[0,0,-0.5*MM],"to":0.5*MM}}]})); println!("{} cells {:.1} s", o.cells, o.seconds); -o.probes[0].values[0] / o.probes[1].values[0] };
    let (a, b, want) = (c(1.6), c(0.9), love(10.0 * MM, 1.0 * MM)); let v = b + (b - a) * 0.9 / 0.7; println!("{a:e} {b:e} -> {v:e}, exact {want:e}"); assert!((want / 3.2700e-12 - 1.0).abs() < 1e-3); assert!((v / want - 1.0).abs() < 0.01 && (b / want - 1.0).abs() < 0.01);
}
#[test] fn closed_can_rings_at_its_exact_note() {
    let o = run(json!({"method":"waves","space":{"from":[-10.5*MM,-10.5*MM,-MM],"to":[10.5*MM,10.5*MM,MM],"cell":0.4*MM,"sides":["metal","metal","metal","metal","metal","metal"]},"metal":[{"outside":{"center":[0,0,0],"radius":10.0*MM,"height":2.0*MM}}],
        "sources":[{"circuit":{"axis":2,"from":[2.0*MM,0,-MM],"to":MM,"ohm":1e6,"volt":{"pulse":{"value":1e6,"width":12e-12,"at":60e-12}}}}],"probes":[{"voltage":{"axis":2,"from":[-3.0*MM,MM,-MM],"to":MM}}],"duration":3e-9,"energy":500}));
    let (t, v) = (&o.times, &o.probes[0].values); let size = |f: f64| { let (mut a, mut b) = (0.0, 0.0); for (t, v) in t.iter().zip(v) { let w = (PI * t / 3e-9).sin().powi(2); a += w * v * (2.0 * PI * f * t).cos(); b += w * v * (2.0 * PI * f * t).sin(); } a.hypot(b) };
    let best = (0..700).map(|i| 10.8e9 + i as f64 * 2e6).max_by(|a, b| size(*a).total_cmp(&size(*b))).unwrap(); println!("{best:e}"); assert!((best / (2.404825557695773 * C / (2.0 * PI * 10.0 * MM)) - 1.0).abs() < 0.005);
    let e = o.energy.last().unwrap().1; assert!(((e.given - e.heat - e.stored) / e.stored).abs() < 1e-3, "{e:?}");
}
/// A current that starts on a line between two plates, against the exact field.
#[test] fn wave_runs_out_from_a_line_current() {
    let h = 0.2 * MM; let o = run(json!({"method":"waves","space":{"from":[-8.0*MM,-8.0*MM,-0.5*MM],"to":[8.0*MM,8.0*MM,0.5*MM],"cell":h,"sides":["open","open","open","open","metal","metal"]},"sources":[{"circuit":{"axis":2,"from":[0,0,-0.5*MM],"to":0.5*MM,"ohm":1e7,"volt":{"step":{"value":1e7,"rise":8e-12,"at":10e-12}}}}],
        "probes":[{"field":{"quantity":"magnetic","axis":1,"at":[3.01*MM,1e-6,1e-6]}},{"field":{"quantity":"magnetic","axis":1,"at":[7.01*MM,1e-6,1e-6]}}],"duration":60e-12,"energy":20}));
    for (p, at) in o.probes.iter().zip([3.01, 7.01]) { let x = at * MM; let r = x.hypot(1e-6); let k = 1.8123876048736465; let di = |t: f64| k / 8e-12 / PI.sqrt() * (-((t - 10e-12) / 8e-12 * k).powi(2)).exp();
        let b = |t: f64| { let um = ((t + 1e-11) * C / r).max(1.0).acosh(); (0..800).map(|i| { let q = r / C * ((i as f64 + 0.5) / 800.0 * um).cosh(); di(t - q) * q }).sum::<f64>() * um / 800.0 * MU / (2.0 * PI * r) * x / r };
        let want: Vec<f64> = o.times.iter().map(|t| b(t - o.dt / 2.0)).collect(); let top = want.iter().fold(0.0f64, |a, b| a.max(*b)); let worst = want.iter().zip(&p.values).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max) / top; println!("{at} mm: {:.2} %", worst * 100.0); assert!(worst < 0.02); }
    let e = o.energy.last().unwrap().1; assert!(e.left > 0.1 * e.stored && ((e.given - e.heat - e.stored - e.left) / e.stored).abs() < 1e-3, "{e:?}");
}
fn bar(fine: f64, step: f64, more: Value) -> Value { let mut v = json!({"method":"spread","space":{"from":[0,0,0],"to":[0.1,0.02,0.02],"cell":0.02,"fine":[[0,0,0.1,fine]],"sides":["metal","closed","closed","closed","closed","closed"]},"fill":[{"shape":{"block":{"from":[0,0,0],"to":[1,1,1]}},"hold":2e6,"pass":40}],"start":1.0,"step":step,"duration":10.0,"energy":1}); for (k, x) in more.as_object().unwrap() { v[k] = x.clone(); } v }
/// A hot bar whose end is suddenly cold: the exact answer is the error function.
#[test] fn heat_leaves_a_bar_like_the_error_function() {
    let mut errors = vec![]; for (h, dt) in [(2e-3, 0.5), (1e-3, 0.25)] { let o = run(bar(h, dt, json!({"probes":[{"value":{"at":[0.01,0,0]}},{"value":{"at":[0.03,0.02,0.02]}}]})));
        let worst = o.probes.iter().zip([0.01, 0.03]).map(|(p, x)| (p.values.last().unwrap() - problem::erf(x / (2.0 * (2e-5f64 * 10.0).sqrt()))).abs()).fold(0.0, f64::max); errors.push(worst); let e = o.energy.last().unwrap().1; assert!(((e.given - e.stored - e.left) / e.left).abs() < 1e-6, "{e:?}"); }
    println!("{errors:?}"); assert!(errors[1] < 1e-3 && errors[0] / errors[1] > 3.0);
}
/// Two materials and a heater: in the end, all heat goes through both, and each one takes its share of the difference.
#[test] fn heat_at_rest_through_two_materials() {
    let v = bar(5e-3, 1.0, json!({"start":0.0,"step":0.0,"duration":0.0,"energy":0,"method":"still","equation":"heat","fill":[{"shape":{"block":{"from":[0,0,0],"to":[1,1,1]}},"pass":40},{"shape":{"block":{"from":[0.05,0,0],"to":[1,1,1]}},"pass":2}],"supply":[{"shape":{"block":{"from":[0.1,0,0],"to":[0.1,1,1]}},"total":{"steady":3.0}}],"probes":[{"value":{"at":[0.05,0,0]}},{"value":{"at":[0.1,0.02,0]}}]}));
    let o = run(v); let q = 3.0 / 4e-4; let (a, b) = (q * 0.05 / 40.0, q * 0.05 / 40.0 + q * 0.05 / 2.0); println!("{:?}", o.probes); assert!((o.probes[0].values[0] / a - 1.0).abs() < 1e-5 && (o.probes[1].values[0] / b - 1.0).abs() < 1e-5);
}
#[test] fn wrong_combinations_are_refused() {
    assert!(refuse(bar(5e-3, 1.0, json!({"method":"waves","equation":"heat"}))).contains("curl")); assert!(refuse(bar(5e-3, 1.0, json!({"equation":"maxwell"}))).contains("slope")); assert!(refuse(bar(5e-3, 1.0, json!({"method":"guess"}))).contains("no method")); assert!(refuse(bar(5e-3, 1.0, json!({"method":"waves"}))).contains("“fill”"));
    let empty = |more: Value| { let mut v = json!({"method":"waves","space":{"from":[0,0,0],"to":[0.01,0.01,0.01],"cell":0.001},"duration":1e-12}); for (k, x) in more.as_object().unwrap() { v[k] = x.clone(); } v }; let block = json!({"block":{"from":[0,0,0],"to":[0.005,0.01,0.01]}});
    assert!(refuse(empty(json!({"held":[{"shape":block,"value":{"steady":1}}]}))).contains("“held”")); assert!(refuse(empty(json!({"supply":[{"shape":block,"total":{"steady":1}}]}))).contains("“supply”")); assert!(refuse(empty(json!({"start":5}))).contains("“start”"));
    assert!(refuse(empty(json!({"space":{"from":[0,0,0],"to":[0.01,0.01,0.01],"cell":0.001,"sides":["open","open","open","open","open","closed"]}}))).contains("closed side"));
    assert!(refuse(empty(json!({"probes":[{"value":{"at":[0,0,0]}}]}))).contains("no value")); assert!(refuse(empty(json!({"probes":[{"source":{"number":0}}]}))).contains("no source 0")); assert!(refuse(bar(5e-3, 1.0, json!({"pace":0.5}))).contains("“pace”"));
    assert!(refuse(empty(json!({"metal":[block],"sources":[{"circuit":{"axis":0,"from":[0.006,0.005,0.005],"to":0.008,"half":0.001,"ohm":50,"volt":{"steady":1}}}]}))).contains("does not end on metal"));
    let ball = |x: f64| json!({"ball":{"center":[x,0.005,0.005],"radius":0.001}}); assert!(refuse(json!({"method":"still","space":{"from":[0,0,0],"to":[0.02,0.01,0.01],"cell":0.0005},"metal":[ball(0.003),ball(0.009),ball(0.015)],"sources":[{"circuit":{"axis":0,"from":[0.003,0.005,0.005],"to":0.009,"ohm":1,"volt":{"steady":1}}}]})).contains("no third one"));
}
/// A box that supplies heat and says nothing about its sides: they are held at 0, exactly at the edge of the box.
#[test] fn a_box_at_rest_ends_where_it_says() {
    let say = |sides: Option<Value>| { let mut v = json!({"method":"still","equation":"heat","space":{"from":[0,0,0],"to":[0.1,0.1,0.1],"cell":0.01},"supply":[{"shape":{"block":{"from":[0,0,0],"to":[0.1,0.1,0.1]}},"total":{"steady":1}}],"probes":[{"value":{"at":[0.05,0.05,0.05]}},{"value":{"at":[0,0.05,0.05]}}]}); if let Some(s) = sides { v["space"]["sides"] = s; } let o = run(v); assert_eq!(o.nodes, [11; 3]); [o.probes[0].values[0], o.probes[1].values[0]] };
    let a = say(None); assert_eq!(a[1], 0.0); assert!(a[0] > 1.0); assert_eq!(a, say(Some(json!(["metal","metal","metal","metal","metal","metal"]))));
}
/// The method takes speed and strength of a wave from the equation. Where the unknown holds four times as much, everything runs at half the speed, and the flow is twice as strong.
#[test] fn waves_follow_their_equation() {
    let go = |hold: f64, slow: f64| { let p: Problem = serde_json::from_value(json!({"method":"waves","space":{"from":[-4.0*MM,-4.0*MM,-0.5*MM],"to":[4.0*MM,4.0*MM,0.5*MM],"cell":0.25*MM,"sides":["open","open","open","open","metal","metal"]},"sources":[{"circuit":{"axis":2,"from":[0,0,-0.5*MM],"to":0.5*MM,"ohm":100.0/slow,"volt":{"step":{"value":1,"rise":8e-12*slow,"at":10e-12*slow}}}}],
        "probes":[{"field":{"quantity":"magnetic","axis":1,"at":[2.0*MM,0.1*MM,0.1*MM]}},{"voltage":{"axis":2,"from":[2.0*MM,0,0.5*MM],"to":-0.5*MM}}],"duration":60e-12*slow})).unwrap(); let e = equation::Equation { hold: hold * equation::equation("maxwell").unwrap().hold, ..equation::equation("maxwell").unwrap() }; { let mut r = sim::Run::new(&p, waves::Waves::new(&p, &e).unwrap()).unwrap(); r.advance(usize::MAX).unwrap(); r.report } };
    let (a, b) = (go(1.0, 1.0), go(4.0, 2.0)); assert_eq!(a.steps, b.steps); for (k, factor) in [(0, 2.0), (1, 1.0)] { let top = a.probes[k].values.iter().fold(0.0f64, |m, v| m.max(v.abs())); assert!(top > 0.0); for (x, y) in a.probes[k].values.iter().zip(&b.probes[k].values) { assert!((x * factor - y).abs() < 1e-5 * top * factor, "{x} {y}"); } }
}
/// Two posts in a metal box, joined by a source whose square patch is wider than the round posts. In the end only its resistor limits the current.
#[test] fn a_source_gives_all_its_current_to_the_wire() {
    for thin in [0.32, 0.2] { let post = |a: f64, b: f64| json!({"wire":{"from":[0,0,a*MM],"to":[0,0,b*MM],"radius":0.5*MM}}); let o = run(json!({"method":"waves","space":{"from":[-4.0*MM,-4.0*MM,-4.0*MM],"to":[4.0*MM,4.0*MM,4.0*MM],"cell":0.5*MM,"sides":["metal","metal","metal","metal","metal","metal"],"fine":[[0,-0.8*MM,0.8*MM,thin*MM],[1,-0.8*MM,0.8*MM,thin*MM],[2,-1.0*MM,1.0*MM,0.5*MM]]},
        "metal":[post(-4.0,-1.0),post(1.0,4.0)],"sources":[{"circuit":{"axis":2,"from":[0,0,-1.0*MM],"to":1.0*MM,"half":0.4*MM,"ohm":50,"volt":{"step":{"value":1,"rise":2e-11,"at":3e-11}}}}],"probes":[{"source":{"number":0}}],"duration":9e-10}));
        let end = *o.probes[0].values.last().unwrap(); println!("{thin}: {} of 0.02 A", end); assert!((end.abs() / 0.02 - 1.0).abs() < 0.005); }
}
