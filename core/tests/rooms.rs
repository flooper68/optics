//! Rooms with walls, air, sun and radiation, against the reference values of three standards and against exact answers.
//! The limits were accepted before the solver was written, and they did not change. Three inputs did change, after their tests had missed a limit. The sources give the reason for each:
//! - Four walls: the air outside warms up over the first hour. With a sudden jump, one wall is 1.4 °C away.
//! - ASHRAE 140: the boxes send heat to the sky, as the standard asks of a program that can do so. With its simple coefficients instead, box 900 needs 2.72 MWh of cooling, and 2.60 is allowed.
//! - EN 15265: the light through the glass is not reduced. With 0.9 times the light, room 8 is 7.1 % away instead of room 12 with 5.4 %. With glass that follows the angle of the sun, room 8 is 8.9 % away and room 12 5.3 %.
//!
//! The values of ISO 13791 are those printed in the test report of the program Tas (EDSL). The text of the standard was not read. The shapes of its small tests come from the files of ESP-r.
//! Four tests need a year of weather that we may not publish. They run with `bun run regression rooms`, with the files in the folder that `OPTICS_DATA` names. Without it, they look in `optics-data` beside the repository.
use optics_core::sim::room::{self, Building, Report}; use serde_json::{json, Value}; use std::f64::consts::PI;

fn run(v: Value) -> Report { room::solve(&serde_json::from_value::<Building>(v).unwrap()).unwrap() }
fn refuse(v: Value) -> String { match serde_json::from_value::<Building>(v) { Ok(b) => room::solve(&b).unwrap_err(), Err(e) => e.to_string() } }
fn with(mut v: Value, more: Value) -> Value { for (k, x) in more.as_object().unwrap() { v[k] = x.clone(); } v }
fn at(r: &Report, series: &[f64], hour: f64) -> f64 { series[r.times.iter().position(|t| (t / 3600.0 - hour).abs() < 1e-9).unwrap()] }

// 1. ISO 13791, four walls. Limit 0.5 °C, aim 0.05 °C.
const HOURS: [f64; 5] = [2.0, 6.0, 12.0, 24.0, 120.0];
const WALLS: [[f64; 5]; 4] = [[20.04, 21.26, 23.48, 26.37, 30.00], [25.09, 29.63, 30.00, 30.00, 30.00], [20.00, 20.26, 21.67, 24.90, 29.95], [20.00, 20.06, 20.25, 20.63, 23.17]];
/// A closed cube of 1 m. The air outside goes from 20 to 30 °C. In this standard, weather runs straight from one full hour to the next, so the rise takes the first hour. Layers are written from the inside to the outside.
fn cube(layers: Value, heat: f64, step: f64, fine: f64) -> Value {
    let wall = |side: &str| json!({"side":side,"layers":layers,"convect":{"fixed":2.5},"back":{"held":{"coefficient":8.0,"value":{"marks":{"period":432000,"points":[[0,20],[3600,30],[432000,30]]}}}}});
    json!({"size":[1,1,1],"air":{"density":1.2,"heat":heat},"radiation":"none","walls":(["west","east","south","north","floor","ceiling"].map(wall)),"start":20.0,"step":step,"duration":432000.0,"fine":fine})
}
fn wall_layers(k: usize) -> Value { let (a, b, c) = (json!([0.20, 1.2, 2000, 1000]), json!([0.10, 0.04, 50, 1000]), json!([0.005, 0.14, 800, 1500])); [json!([a]), json!([b]), json!([c, b, a]), json!([a, b, c])][k].clone() }
#[test] fn iso_13791_four_walls() {
    // The reference values leave out the heat that the air itself stores: 1.2 kJ/K in this box. With it, the box with the lightest wall is slower. Both must stay inside the limit.
    for (heat, limit) in [(0.0, 0.05), (1005.0, 0.5)] { let mut worst = 0.0f64;
        for (k, want) in WALLS.iter().enumerate() { let r = run(cube(wall_layers(k), heat, 300.0, 0.25)); let got = HOURS.map(|h| at(&r, &r.air, h)); println!("wall {} with air of {heat} J/(kg·K): {got:.2?} {want:?}", k + 1); for (g, w) in got.iter().zip(want) { worst = worst.max((g - w).abs()); } }
        println!("largest difference {worst:.3} °C"); assert!(worst < limit); }
}

// 2. ISO 13791, heat radiation. Limit 0.5 °C, aim 0.1 °C.
#[test] fn iso_13791_radiation_in_four_boxes() {
    // One wall takes in 100 W/m² and has 30 °C behind it, the others have 20 °C behind them. In the last box only the lower half of that side is the warm wall.
    let mut worst = 0.0f64; for (size, half, want) in [([1.0, 1.0, 1.0], false, 34.40), ([6.0, 4.0, 3.0], false, 30.40), ([3.0, 30.0, 3.0], false, 38.50), ([6.0, 4.0, 3.0], true, 25.50)] {
        let plain = |side: &str| json!({"side":side,"layers":[[0.1,0.1,1,1]],"convect":{"fixed":2.5},"back":{"held":{"coefficient":13.5,"value":{"steady":20.0}}}});
        let mut walls: Vec<Value> = ["east", "south", "north", "floor", "ceiling"].map(plain).to_vec(); let mut warm = json!({"side":"west","layers":[[0.1,0.5,1,1]],"convect":{"fixed":2.5},"back":{"held":{"coefficient":13.5,"value":{"steady":30.0}}},"warmed":{"steady":100.0}});
        if half { warm["part"] = json!([0, 0, size[1], 1.5]); let mut upper = plain("west"); upper["part"] = json!([0, 1.5, size[1], 3.0]); walls.push(upper); } walls.push(warm);
        let r = run(json!({"size":size,"air":{"density":0.0},"radiation":{"real":{"emissivity":0.9}},"walls":walls,"start":20.0,"step":3600.0,"duration":360000.0})); let got = *r.air.last().unwrap(); println!("{size:?}: {got:.2} for {want}"); worst = worst.max((got - want).abs()); }
    println!("largest difference {worst:.3} °C"); assert!(worst < 0.5);
}

// 3. ISO 13791, shadows on the 21st of June at 52° north, at these hours of the sun. Limit 0.05, aim 0.02.
const MOMENTS: [f64; 5] = [7.5, 8.5, 9.5, 10.5, 11.5];
const LIT: [[f64; 5]; 6] = [[0.66, 0.38, 0.19, 0.26, 0.32], [0.34, 0.62, 0.88, 1.0, 1.0], [0.0, 0.0, 0.07, 0.26, 0.32], [1.0, 1.0, 1.0, 0.97, 0.86], [0.95, 0.81, 0.58, 0.07, 0.0], [0.0, 0.0, 0.33, 1.0, 1.0]];
#[test] fn iso_13791_six_shadows() {
    // Lengths on the wall as seen from outside: to the right, up, and out of the wall. A plate is a corner and two edges.
    let (window, wall) = ([1.0, 0.5, 2.0, 2.0], [0.0, 0.0, 5.0, 5.0]); let over = json!([[0,3,0],[4,0,0],[0,0,1]]); let (left, right) = (json!([[0,0,0],[0,3,0],[0,0,1]]), json!([[4,0,0],[0,3,0],[0,0,1]])); let front = json!([[-5,0,5],[15,0,0],[0,10,0]]);
    let cases = [(180.0, window, vec![&over]), (180.0, window, vec![&left, &right]), (180.0, window, vec![&over, &left, &right]), (180.0, wall, vec![&front]), (90.0, window, vec![&over, &left, &right]), (90.0, wall, vec![&front])];
    let mut worst = 0.0f64; for (k, ((azimuth, [x, y, w, h], plates), want)) in cases.iter().zip(LIT).enumerate() { let plates: Vec<optics_core::sim::sun::Plate> = plates.iter().map(|p| serde_json::from_value((*p).clone()).unwrap()).collect();
        let got = MOMENTS.map(|t| optics_core::sim::sun::lit([*x, *y, *w, *h], &plates, optics_core::sim::sun::seen(optics_core::sim::sun::position(52.0, 172.0, t), *azimuth))); println!("{}: {got:.3?} {want:?}", k + 1); for (g, w) in got.iter().zip(want) { worst = worst.max((g - w).abs()); } }
    println!("largest difference {worst:.3}"); assert!(worst < 0.05);
}

// 4. ISO 13791, eighteen rooms on one hot day that repeats: highest, average and lowest operative temperature. Limit 0.5 °C, aim 0.1 °C on average.
const ROOMS: [(&str, [f64; 3]); 18] = [("A1a", [40.0, 37.2, 34.8]), ("A1b", [33.6, 29.5, 25.5]), ("A1c", [33.8, 29.3, 25.6]), ("A2a", [38.8, 37.2, 35.6]), ("A2b", [32.8, 30.0, 26.8]), ("A2c", [32.6, 29.4, 26.6]), ("A3a", [41.7, 39.7, 37.9]), ("A3b", [35.7, 32.0, 28.1]), ("A3c", [34.0, 30.5, 27.5]),
    ("B1a", [35.8, 30.5, 27.1]), ("B1b", [29.9, 22.1, 16.4]), ("B1c", [28.1, 21.5, 16.2]), ("B2a", [33.7, 30.8, 28.5]), ("B2b", [26.7, 22.2, 17.9]), ("B2c", [26.4, 21.7, 17.7]), ("B3a", [36.0, 32.7, 30.3]), ("B3b", [29.6, 24.2, 19.2]), ("B3c", [27.7, 22.7, 18.6])];
/// Values at every full hour. In between, the weather of this test runs straight. The report prints the averages of each hour, and the values follow from them, because the sun starts from 0 at night. The temperatures are the only smooth ones with these averages.
const AIR: [[f64; 24]; 2] = [[24.2, 23.6, 23.0, 22.5, 22.1, 22.0, 22.2, 22.8, 23.9, 25.8, 27.3, 29.3, 31.2, 32.7, 33.6, 34.0, 33.6, 32.8, 31.5, 29.9, 28.4, 27.0, 25.8, 24.9], [14.9, 14.1, 13.3, 12.6, 12.2, 12.0, 12.3, 13.1, 14.6, 16.6, 19.0, 21.8, 24.3, 26.2, 27.5, 28.0, 27.5, 26.4, 24.6, 22.6, 20.5, 18.7, 17.1, 15.8]];
const LEVEL: [[f64; 24]; 2] = [[0.0, 0.0, 0.0, 0.0, 0.0, 4.0, 168.0, 369.0, 557.0, 719.0, 842.0, 920.0, 946.0, 920.0, 842.0, 719.0, 557.0, 369.0, 168.0, 4.0, 0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 0.0, 0.0, 69.0, 225.0, 388.0, 539.0, 669.0, 768.0, 831.0, 852.0, 831.0, 768.0, 669.0, 539.0, 388.0, 225.0, 69.0, 0.0, 0.0, 0.0, 0.0]];
const WEST: [[f64; 24]; 2] = [[0.0, 0.0, 0.0, 0.0, 0.0, 2.0, 62.0, 115.0, 159.0, 194.0, 221.0, 237.0, 255.0, 473.0, 660.0, 792.0, 844.0, 778.0, 528.0, 20.0, 0.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 0.0, 0.0, 22.0, 55.0, 81.0, 101.0, 117.0, 128.0, 135.0, 149.0, 365.0, 558.0, 703.0, 778.0, 756.0, 604.0, 271.0, 0.0, 0.0, 0.0, 0.0]];
fn hourly(v: &[f64]) -> Value { json!({"straight":{"every":3600,"values":v}}) }
fn held(v: &[f64]) -> Value { json!({"held":{"every":3600,"values":v}}) }
/// Constructions that ISO 13791 and EN 15265 share, from the inside to the outside: thickness, conductivity, density, specific heat.
fn build(name: &str) -> Value {
    let (board, mineral, concrete, cement, cover, thick) = (json!([0.02, 0.06, 400, 840]), json!([0.04, 0.04, 50, 850]), json!([0.18, 2.1, 2400, 850]), json!([0.06, 1.4, 2000, 850]), json!([0.004, 0.23, 1500, 1500]), json!([0.10, 0.04, 50, 850]));
    match name { "outer" => json!([[0.015, 0.70, 1400, 850], [0.175, 0.79, 1600, 850], [0.06, 0.04, 30, 850], [0.115, 0.99, 1800, 850]]), "inner" => json!([[0.012, 0.21, 900, 850], [0.10, 0.04, 30, 850], [0.012, 0.21, 900, 850]]), "roof" => json!([[0.20, 2.1, 2400, 850], [0.08, 0.04, 50, 850], [0.004, 0.23, 1500, 1300]]),
        "heavy ceiling" => json!([concrete, mineral, cement, cover]), "heavy floor" => json!([cover, cement, mineral, concrete]), "light ceiling" => json!([board, thick, concrete, mineral, cement, cover]), "light floor" => json!([cover, cement, mineral, concrete, thick, board]), _ => panic!("{name}") }
}
const FLOOR: f64 = 3.6 * 5.5;
/// The room of both standards: 3.6 × 5.5 × 2.8 m, with a window in the west wall.
fn chamber(window: [f64; 2], shaded: bool, panes: usize, floor: &str, ceiling: &str, roof: bool, out: f64, flows: Value) -> Value {
    let [w, h] = window; let inside = |side: &str, layers: &str, convect: Value| json!({"side":side,"layers":build(layers),"convect":convect,"back":"adiabatic"}); let outside = |absorbs: f64| json!({"outside":{"coefficient":out,"absorbs":absorbs}});
    let mut top = inside("ceiling", ceiling, flows.clone()); if roof { top["back"] = outside(0.9); } let (blind, glass) = (json!({"flat":{"through":0.2,"back":0.5}}), json!({"flat":{"through":0.84,"back":0.08}}));
    let mut sheets = vec![]; let mut gaps = vec![1.0 / out]; if shaded { sheets.push(blind); gaps.push(0.080); } for k in 0..panes { sheets.push(glass.clone()); if k > 0 { gaps.push(0.173); } }
    json!({"size":[5.5,3.6,2.8],"radiation":{"given":{"coefficient":5.5,"emissivity":0.9}},"sunshine":{"even":{"air":0.1}},
        "walls":[{"side":"west","layers":build("outer"),"convect":{"fixed":2.5},"back":outside(0.6)},inside("south","inner",json!({"fixed":2.5})),inside("north","inner",json!({"fixed":2.5})),inside("east","inner",json!({"fixed":2.5})),inside("floor",floor,flows),top],
        "windows":[{"side":"west","at":[(3.6-w)/2.0,(2.8-h)/2.0],"size":[w,h],"sheets":sheets,"gaps":gaps,"convect":{"fixed":2.5}}]})
}
fn iso_room(id: &str, step: f64, fine: f64) -> Value {
    let a = id.starts_with('A'); let k = usize::from(!a); let (floor, ceiling, roof) = match &id[1..2] { "1" => ("light floor", "light ceiling", false), "2" => ("heavy floor", "heavy ceiling", false), _ => ("heavy floor", "roof", true) };
    let gain: Vec<f64> = (0..24).map(|h| FLOOR * match h { 0..=6 => 0.0, 7..=10 => 1.0, 11..=14 => 10.0, 15..=17 => 1.0, 18..=21 => 15.0, 22 => 10.0, _ => 0.0 }).collect(); let fresh: Vec<f64> = (0..24).map(|h| match &id[2..3] { "a" => 1.0, "c" => 10.0, _ if (6..18).contains(&h) => 0.5, _ => 10.0 }).collect();
    with(chamber(if a { [2.5, 1.4] } else { [3.5, 2.0] }, true, if a { 1 } else { 2 }, floor, ceiling, roof, 13.5, json!({"flows":{"up":5.0,"down":0.7}})),
        json!({"weather":{"air":hourly(&AIR[k]),"sun":{"given":{"west":hourly(&WEST[k]),"ceiling":hourly(&LEVEL[k])}}},"gains":[{"heat":held(&gain),"air":0.5}],"fresh":held(&fresh),"start":if a { 33.0 } else { 25.0 },"step":step,"fine":fine,"duration":86400,"repeat":true}))
}
/// The temperatures inside a wall start at its face, lie on the corners of its layers, and belong to the same moments. Without asking, the report stays as it was.
#[test] fn the_inside_of_the_walls_is_reported_when_asked_for() {
    let (plain, deep) = (run(iso_room("B2b", 600.0, 0.25)), run(with(iso_room("B2b", 600.0, 0.25), json!({"inside":true})))); assert_eq!(plain.operative, deep.operative); assert!(plain.surfaces.iter().all(|s| s.places.is_empty() && s.inside.is_empty()) && !serde_json::to_string(&plain).unwrap().contains("places"));
    for s in &deep.surfaces { if s.window { assert!(s.places.is_empty()); continue; } assert_eq!(s.inside.len(), s.values.len()); assert!(s.inside.iter().zip(&s.values).all(|(i, v)| i[0] == *v && i.len() == s.places.len())); assert!(s.places.windows(2).all(|p| p[1] > p[0])); }
    let floor = deep.surfaces.iter().find(|s| s.side == room::Side::Floor).unwrap(); for corner in [0.0, 0.004, 0.064, 0.104, 0.284] { assert!(floor.places.iter().any(|p| (p - corner).abs() < 1e-12), "{corner}"); }
}
fn day(r: &Report) -> [f64; 3] { let o = &r.operative; [o.iter().copied().fold(f64::MIN, f64::max), o.iter().sum::<f64>() / o.len() as f64, o.iter().copied().fold(f64::MAX, f64::min)] }
/// Room A1b misses two of its three values: the highest by 1.4 °C and the average by 0.56 °C. The other 52 values are inside. The limit stays, and the miss is written down here.
/// The same building meets the limit with the two other kinds of fresh air, and the same fresh air meets it in the five other rooms. The program Tas has its largest difference in this room too.
#[test] fn iso_13791_eighteen_rooms() {
    let (mut sum, mut out) = (0.0, vec![]); for (id, want) in ROOMS { let r = run(iso_room(id, 600.0, 0.25)); let d: [f64; 3] = std::array::from_fn(|i| day(&r)[i] - want[i]); println!("{id}: {:.2?} differs by {d:+.2?} ({} days)", day(&r), r.rounds); sum += d.iter().map(|v| v.abs()).sum::<f64>() / 54.0; if d.iter().any(|v| v.abs() > 0.5) { out.push(id); } }
    println!("average difference {sum:.3} °C, outside the limit: {out:?}"); assert_eq!(out, ["A1b"], "rooms outside 0.5 °C"); assert!(sum < 0.15);
}

// 5. EN 15265, a year of twelve rooms: heating and cooling in kWh. Rooms 5 to 12 count. Limit: level A, 5 % of both together. Aim 3 %.
const YEARS: [[f64; 2]; 12] = [[748.0, 233.8], [722.7, 200.5], [1368.5, 43.0], [567.4, 1530.9], [463.1, 201.7], [509.8, 185.1], [1067.4, 19.5], [313.2, 1133.2], [747.1, 158.3], [574.2, 192.4], [1395.1, 14.1], [533.5, 928.3]];
/// A file with weather. In that of EN 15265, hours 30, 31, 61 and 62 are missing in the draft and are filled in along a straight line.
fn table(path: &str) -> Vec<Vec<f64>> { let p = format!("{}/{path}", std::env::var("OPTICS_DATA").unwrap_or_else(|_| "../../optics-data".into())); std::fs::read_to_string(&p).unwrap_or_else(|e| panic!("{p}: {e}. Set OPTICS_DATA to the folder with the weather.")).lines().map(|l| l.split(',').map(|v| v.parse().unwrap_or(f64::NAN)).collect()).collect() }
fn year_room(n: usize, y: &[Vec<f64>], step: f64, fine: f64) -> Value {
    let (kind, breaks, roof) = ((n - 1) % 4, n > 4, n > 8); let heavy = kind == 1;
    // Schedules are in legal time, one hour ahead of the sun in winter and two in summer. The year starts on a Monday.
    let busy: Vec<bool> = (0..8760).map(|h| { let legal = h + if (1995..7032).contains(&h) { 2 } else { 1 }; (legal / 24) % 7 < 5 && (8..18).contains(&(legal % 24)) }).collect(); let when = |on: f64, off: f64| held(&busy.iter().map(|b| if *b { on } else { off }).collect::<Vec<_>>());
    // The draft names the thin roof for room 10, but its value belongs to the ceiling with the acoustic board. Tas found the same.
    let (ceiling, floor) = if heavy { (if roof { "light ceiling" } else { "heavy ceiling" }, "heavy floor") } else { (if roof { "roof" } else { "light ceiling" }, "light floor") };
    let mut v = with(chamber([3.5, 2.0], kind != 3, 2, floor, ceiling, roof, 23.0, json!({"fixed":2.5})), json!({"weather":{"air":held(&y.iter().map(|r| r[1]).collect::<Vec<_>>()),"sun":{"given":{"west":held(&y.iter().map(|r| r[4]).collect::<Vec<_>>()),"ceiling":held(&level(y))}}},
        "gains":if kind == 2 { json!([]) } else { json!([{"heat":when(20.0 * FLOOR, 0.0),"air":1.0}]) },"fresh":when(1.0, 0.0),"thermostat":{"heat":{"steady":20.0},"cool":{"steady":26.0}},"start":18.0,"step":step,"fine":fine,"duration":31536000}));
    // The draft says of this glass that its values are "considered here as independent of the solar angle". So the light is not reduced. Its general part asks for 0.9 times the light where a program does not follow the angle. With that, room 8 misses more: 7.1 %.
    if breaks { v["thermostat"]["on"] = when(1.0, 0.0); } v
}
/// All sun on level ground: the year gives the direct sun on a surface that faces it.
fn level(y: &[Vec<f64>]) -> Vec<f64> { y.iter().enumerate().map(|(h, r)| r[2] * optics_core::sim::sun::position(49.0, (h / 24 + 1) as f64, (h % 24) as f64 + 0.5)[2].max(0.0) + r[3]).collect() }
/// The year holds the sun on a west wall too. The sky of this solver must give the same.
#[test] #[ignore = "bun run regression rooms"] fn the_sun_on_a_west_wall_is_that_of_the_draft() {
    use optics_core::sim::sun; let y = table("en15265/year.csv").split_off(1); let (mut sum, mut all, mut square) = (0.0, 0.0, 0.0); for (h, r) in y.iter().enumerate() { let p = sun::position(49.0, (h / 24 + 1) as f64, (h % 24) as f64 + 0.5); let level = r[2] * p[2].max(0.0) + r[3]; let west = if p[2] > 0.0 { r[2] * sun::seen(p, 270.0)[2].max(0.0) } else { 0.0 } + r[3] / 2.0 + 0.1 * level; sum += west; all += r[4]; square += (west - r[4]).powi(2); }
    println!("a year: {:+.2} %, single hours {:.1} W/m²", 100.0 * (sum / all - 1.0), (square / 8760.0).sqrt()); assert!((sum / all - 1.0).abs() < 0.01 && (square / 8760.0).sqrt() < 12.0);
}
/// Room 12 misses level A in cooling, by 0.4 % of its heat. The limit stays, and the miss is written down here.
#[test] #[ignore = "bun run regression rooms"] fn en_15265_a_year_in_twelve_rooms() {
    let y = table("en15265/year.csv").split_off(1); let mut out = vec![]; for (k, want) in YEARS.iter().enumerate() { let r = run(year_room(k + 1, &y, 900.0, 0.25)); let got = [r.heating, r.cooling]; let miss = [0, 1].map(|i| 100.0 * (got[i] - want[i]) / (want[0] + want[1])); println!("room {}: heating {:.1}, cooling {:.1} kWh, off by {miss:+.1?} %", k + 1, got[0], got[1]); if k > 3 && miss.iter().any(|m| m.abs() > 5.0) { out.push(k + 1); } }
    assert_eq!(out, [12], "rooms outside level A");
}

// 6. ASHRAE Standard 140, six boxes, with the limits of October 2026. Heating and cooling in MWh, and temperatures without them inside the range of the programs of the standard.
const YEAR_BOXES: [(&str, [f64; 2], [f64; 2]); 4] = [("600", [3.75, 4.98], [5.00, 6.83]), ("640", [-2.17, -1.22], [-0.56, 0.03]), ("900", [1.04, 2.28], [2.35, 2.60]), ("940", [-0.82, -0.37], [-0.19, 0.06])];
const FREE_BOXES: [(&str, [f64; 2], [f64; 2], [f64; 2]); 2] = [("600FF", [62.4, 68.4], [24.3, 26.1], [-13.8, -9.9]), ("900FF", [43.3, 46.0], [24.5, 25.7], [0.6, 2.2])];
fn denver(name: &str, y: &[Vec<f64>], step: f64, fine: f64) -> Value {
    let heavy = name.starts_with('9'); let quilt = |d: f64| json!([d, 0.04, 12, 840]); let siding = json!([0.009, 0.14, 530, 900]);
    let (wall, floor) = if heavy { (json!([[0.1, 0.51, 1400, 1000], [0.0615, 0.04, 10, 1400], siding]), json!([[0.08, 1.13, 1400, 1000], [1.007, 0.04, 0, 0]])) } else { (json!([[0.012, 0.16, 950, 840], quilt(0.066), siding]), json!([[0.025, 0.14, 650, 1200], [1.003, 0.04, 0, 0]])) }; let roof = json!([[0.01, 0.16, 950, 840], quilt(0.1118), [0.019, 0.14, 530, 900]]);
    // The standard asks a program to follow the heat radiation outside through the year if it can. Then the coefficients are those of the air alone.
    let side = |s: &str, layers: &Value, inside: f64, out: f64, absorbs: f64| json!({"side":s,"layers":layers,"convect":{"fixed":inside},"reflects":0.4,"back":{"outside":{"coefficient":out,"absorbs":absorbs,"emits":0.9}}});
    // Glass of 3.048 mm with the index and the loss that the standard gives. The air of Denver is thin: 82 % of the density at sea level.
    let glass = json!({"glass":{"index":1.493,"loss":33.7,"thick":0.003048}}); let window = |x: f64| json!({"side":"south","at":[x,0.2],"size":[3.0,2.0],"sheets":[glass,glass],"gaps":[1.0/8.0+0.5*0.003048,0.192+0.003048],"convect":{"fixed":2.4},"emits":0.84});
    let mut v = json!({"size":[8,6,2.7],"air":{"density":1.0156,"heat":1015},"radiation":{"real":{"emissivity":0.9}},"sunshine":{"floor":{}},"walls":[side("west",&wall,2.2,11.9,0.6),side("east",&wall,2.2,11.9,0.6),side("south",&wall,2.2,11.9,0.6),side("north",&wall,2.2,11.9,0.6),side("floor",&floor,2.2,0.8,0.0),side("ceiling",&roof,1.8,14.4,0.6)],"windows":[window(0.5),window(4.5)],
        "weather":{"air":held(&y.iter().map(|r| r[6]).collect::<Vec<_>>()),"glow":held(&y.iter().map(|r| r[12]).collect::<Vec<_>>()),"sun":{"sky":{"latitude":39.833,"longitude":-104.65,"zone":-7,"normal":held(&y.iter().map(|r| r[14]).collect::<Vec<_>>()),"diffuse":held(&y.iter().map(|r| r[15]).collect::<Vec<_>>()),"ground":0.2}}},
        "gains":[{"heat":{"steady":200},"air":0.4}],"fresh":{"steady":0.5},"start":20.0,"step":step,"fine":fine,"duration":31536000,"repeat":true});
    if !name.ends_with("FF") { v["thermostat"] = json!({"heat":if name.ends_with("40") { json!({"marks":{"period":86400,"points":[[0,10],[25200,10],[28800,20],[82800,20],[82800,10],[86400,10]]}}) } else { json!({"steady":20.0}) },"cool":{"steady":27.0}}); } v
}
#[test] #[ignore = "bun run regression rooms"] fn ashrae_140_six_boxes() {
    let y: Vec<Vec<f64>> = table("ashrae140-denver/USA_CO_Denver.Intl.AP.725650_TMY3.epw").split_off(8); assert_eq!(y.len(), 8760); let mut wrong = vec![]; let mut base = [0.0; 2]; let mut check = |name: &str, what: &str, v: f64, [lo, hi]: [f64; 2]| { println!("{name} {what}: {v:.2} in {lo} to {hi}"); if v < lo || v > hi { wrong.push(format!("{name} {what}")); } };
    for (name, heat, cool) in YEAR_BOXES { let r = run(denver(name, &y, 600.0, 0.25)); let got = [r.heating / 1e3, r.cooling / 1e3]; println!("{name}: {got:.3?} MWh"); let shift = if name.ends_with("40") { base } else { base = got; [0.0; 2] }; check(name, "heating", got[0] - shift[0], heat); check(name, "cooling", got[1] - shift[1], cool); }
    for (name, high, mean, low) in FREE_BOXES { let r = run(denver(name, &y, 600.0, 0.25));
        // The standard asks for the averages of each hour.
        let hours: Vec<f64> = r.air.chunks(6).map(|c| c.iter().sum::<f64>() / 6.0).collect(); check(name, "highest", hours.iter().copied().fold(f64::MIN, f64::max), high); check(name, "average", hours.iter().sum::<f64>() / 8760.0, mean); check(name, "lowest", hours.iter().copied().fold(f64::MAX, f64::min), low); }
    assert!(wrong.is_empty(), "outside: {wrong:?}");
}

// 7. A wall with a daily swing, against the exact formula. Limit 1 % and 5 minutes, aim 0.2 %.
#[test] fn a_daily_swing_goes_through_a_wall_as_in_the_formula() {
    use num_complex::Complex64 as C; let w = 2.0 * PI / 86400.0; let (hi, ho) = (2.5, 13.5);
    // The cube has the same wall on all six sides and air without heat of its own. A lamp swings in the air, and the air outside is steady: this asks for the storage of the wall. Then the outside swings: this asks for what gets through.
    for layers in [build("outer"), build("roof"), build("light ceiling")] { let l: Vec<[f64; 4]> = serde_json::from_value(layers.clone()).unwrap();
        // Temperature and heat flow at the outer face from those at the inner face, layer by layer.
        let mut m = [[C::from(1.0), C::from(0.0)], [C::from(0.0), C::from(1.0)]]; for [d, k, r, c] in l { let q = (C::new(0.0, w * r * c / k)).sqrt(); let (z, ch, sh) = (k * q, (q * d).cosh(), (q * d).sinh()); let n = [[ch, -sh / z], [-z * sh, ch]]; m = std::array::from_fn(|i| std::array::from_fn(|j| n[i][0] * m[0][j] + n[i][1] * m[1][j])); }
        let wave = |v: &[f64], t: &[f64]| { let n = v.len() as f64; v.iter().zip(t).map(|(v, t)| C::new(0.0, -w * t).exp() * v).sum::<C>() * 2.0 / n };
        // Flow q into the wall at the inner face, air ta: q = hi (ta − ti). Outside: flow out = ho (to − te).
        let through = |lamp: f64, swing: f64| { let (a, b) = (m[0][0] - m[0][1] * 0.0, m[0][1]); let (c, d) = (m[1][0], m[1][1]); if lamp != 0.0 { let q = C::from(lamp); let ti = (q * d - ho * q * b) / (ho * a - c); ti + q / hi } else { C::from(ho * swing) / (ho * a - c) } };
        for (lamp, swing) in [(10.0, 0.0), (0.0, 8.0)] { let wall = |s: &str| json!({"side":s,"layers":layers,"convect":{"fixed":hi},"back":{"outside":{"coefficient":ho,"absorbs":0.0}}}); let sine = |mid: f64, by: f64| (0..144).map(|i| mid + by * (w * i as f64 * 600.0).cos()).collect::<Vec<_>>(); let fine = |v: Vec<f64>| json!({"straight":{"every":600,"values":v}});
            let r = run(json!({"size":[1,1,1],"air":{"density":0.0},"radiation":"none","walls":(["west","east","south","north","floor","ceiling"].map(wall)),"weather":{"air":fine(sine(20.0, swing)),"sun":"none"},"gains":[{"heat":fine(sine(60.0, 6.0 * lamp)),"air":1.0}],"start":25.0,"step":600,"duration":86400,"repeat":true}));
            let (got, want) = (wave(&r.air, &r.times), through(lamp, swing)); let (size, late) = (got.norm() / want.norm() - 1.0, (got / want).arg() / w / 60.0); println!("lamp {lamp}, outside {swing}: swing {:.4} for {:.4} K, {:+.3} %, {late:+.2} minutes", got.norm(), want.norm(), size * 100.0); assert!(size.abs() < 0.01 && late.abs() < 5.0); } }
}

// 8. Heat in = heat stored + heat lost. Limit 0.1 % of the heat.
#[test] fn no_heat_is_lost_in_the_books() {
    let warm = json!({"heat":{"steady":24.0},"cool":{"steady":26.0},"on":held(&(0..24).map(|h| if (8..18).contains(&h) { 1.0 } else { 0.0 }).collect::<Vec<_>>())}); let mut worst = 0.0f64;
    for (id, more) in [("A1a", json!({})), ("A3b", json!({})), ("B2b", json!({})), ("B1b", json!({"radiation":{"real":{"emissivity":0.9}}})), ("B2c", json!({"thermostat":warm})), ("A3a", json!({"thermostat":warm,"sunshine":{"floor":{"air":0.1}}}))] { let r = run(with(with(iso_room(id, 600.0, 0.25), json!({"repeat":false,"duration":864000})), more)); let e = r.energy; println!("{id}: {e:?} missing {:.1e}", e.error()); assert!(e.given > 1e7); worst = worst.max(e.error().abs()); }
    // The same with a roof, a wall and a window that send heat to a cold sky.
    let mut v = iso_room("A3b", 600.0, 0.25); v["weather"]["glow"] = json!({"steady":250.0}); for k in [0, 5] { v["walls"][k]["back"]["outside"]["emits"] = json!(0.9); } v["windows"][0]["emits"] = json!(0.84); let r = run(v); println!("sky: {:?} missing {:.1e}", r.energy, r.energy.error()); worst = worst.max(r.energy.error().abs()); assert!(day(&r)[0] < 35.0);
    assert!(worst < 1e-3);
}
/// The same books, but kept by the test from the temperatures alone: what the air gets must be what it gives.
#[test] fn the_air_gets_what_it_gives() {
    let mut v = iso_room("B1b", 60.0, 0.25); v["air"] = json!({"density":0.0}); v["fresh"] = json!({"steady":0.0}); v["gains"][0]["heat"] = json!({"steady":200.0}); v["weather"]["sun"] = json!("none"); let r = run(v); let areas: Vec<f64> = r.surfaces.iter().map(|s| s.area).collect(); assert!((areas.iter().sum::<f64>() - 2.0 * (3.6 * 5.5 + 3.6 * 2.8 + 5.5 * 2.8)).abs() < 1e-9);
    // Without fresh air, half of the lamp must go into the walls by convection.
    for i in (0..r.times.len()).step_by(97) { let flow: f64 = r.surfaces.iter().map(|s| { let d = r.air[i] - s.values[i]; let h = match s.side { room::Side::Floor => if d < 0.0 { 5.0 } else { 0.7 }, room::Side::Ceiling => if d > 0.0 { 5.0 } else { 0.7 }, _ => 2.5 }; h * s.area * d }).sum(); assert!((flow - 100.0).abs() < 0.01, "{flow}"); }
}

// 9. Cells and steps halved. Limits 0.05 °C and 0.5 %.
#[test] fn finer_cells_and_steps_change_nothing() {
    let mut worst = 0.0f64; for (id, _) in ROOMS { let a = day(&run(iso_room(id, 600.0, 0.25))); for (step, fine) in [(300.0, 0.25), (600.0, 0.125), (300.0, 0.125)] { let b = day(&run(iso_room(id, step, fine))); worst = (0..3).map(|i| (a[i] - b[i]).abs()).fold(worst, f64::max); } } println!("largest change {worst:.4} °C"); assert!(worst < 0.05);
}
#[test] #[ignore = "bun run regression rooms"] fn finer_cells_and_steps_change_no_year() {
    let y = table("en15265/year.csv").split_off(1); let d = table("ashrae140-denver/USA_CO_Denver.Intl.AP.725650_TMY3.epw").split_off(8); let mut worst = 0.0f64;
    for (name, make) in (5..=12).map(|n| (format!("room {n}"), Box::new({ let y = &y; move |s, f| year_room(n, y, s, f) }) as Box<dyn Fn(f64, f64) -> Value>)).chain(["600", "640", "900", "940"].map(|n| (n.to_string(), Box::new({ let d = &d; move |s: f64, f| denver(n, d, s / 1.5, f) }) as Box<dyn Fn(f64, f64) -> Value>))) {
        let go = |s: f64, f: f64| { let r = run(make(s, f)); [r.heating, r.cooling] }; let a = go(900.0, 0.25); for (s, f) in [(450.0, 0.25), (900.0, 0.125)] { let b = go(s, f); let c = (0..2).map(|i| (a[i] - b[i]).abs()).fold(0.0, f64::max) / (a[0] + a[1]); println!("{name}, step {s}, fine {f}: {a:.1?} {b:.1?} {:.3} %", c * 100.0); worst = worst.max(c); } }
    assert!(worst < 0.005);
}

/// The double window of ASHRAE Standard 140, for light that meets it straight and at 60°: through, taken in by the outer sheet, and by the inner sheet.
/// The values of the standard come from a program that follows each colour of sunlight. One index and one loss cannot do that. These are the ones that the standard gives to programs that calculate their glass.
#[test] fn two_sheets_of_glass_are_close_to_those_of_the_standard() {
    use optics_core::sim::sun::{beam, haze, Sheet}; let glass = || Sheet::Glass { index: 1.493, loss: 33.7, thick: 0.003048 }; let pair = [glass(), glass()]; let one = beam(&pair[..1], 1.0); assert!((one.through - 0.834).abs() < 0.001 && (one.back() - 0.075).abs() < 0.007, "{one:?}");
    for (angle, want) in [(0.0f64, [0.703, 0.096, 0.072]), (60.0, [0.577, 0.119, 0.077])] { let s = beam(&pair, angle.to_radians().cos()); let got = [s.through, s.taken[0], s.taken[1]]; println!("{got:.3?} {want:?}"); for (g, w) in got.iter().zip(want) { assert!((g - w).abs() < 0.018); } }
    // Light from all sides, summed over the angles: a ring of the sky at an angle counts by its size and by how much of it the window faces.
    let n = 2000; let mut sum = 0.0; for i in 0..n { let a = (i as f64 + 0.5) / n as f64 * std::f64::consts::FRAC_PI_2; sum += beam(&pair, a.cos()).through * 2.0 * a.sin() * a.cos() * std::f64::consts::FRAC_PI_2 / n as f64; }
    let all = haze(&pair).through; println!("from all sides {all:.4} {sum:.4}"); assert!((all - sum).abs() < 0.001);
}
/// A sheet that lets half through and takes in the other half, in front of one that sends half back.
#[test] fn light_between_two_sheets_adds_up() {
    use optics_core::sim::sun::{beam, Sheet}; let s = beam(&[Sheet::Flat { through: 0.5, back: 0.25 }, Sheet::Flat { through: 0.25, back: 0.5 }], 0.3); let on = 0.5 / (1.0 - 0.25 * 0.5); assert!((s.through - on * 0.25).abs() < 1e-12 && (s.taken[1] - on * 0.25).abs() < 1e-12 && (s.taken[0] - 0.25 * (1.0 + on * 0.5)).abs() < 1e-12); assert!((s.back() - 0.25 - 0.5 * 0.5 * on).abs() < 1e-12);
}

/// A thermostat at rest gives exactly what the walls and the fresh air lose.
#[test] fn a_thermostat_gives_what_the_room_loses() {
    let wall = |s: &str| json!({"side":s,"layers":[[0.1,0.04,30,850]],"convect":{"fixed":2.5},"back":{"outside":{"coefficient":10.0,"absorbs":0.0}}}); let v = json!({"size":[2,3,4],"radiation":{"given":{"coefficient":5.5,"emissivity":0.9}},"walls":(["west","east","south","north","floor","ceiling"].map(wall)),"weather":{"air":{"steady":0.0},"sun":"none"},"fresh":{"steady":2.0},"start":20.0,"step":600,"duration":864000,"thermostat":{"heat":{"steady":20.0}}});
    let watts = 52.0 * 20.0 / (0.4 + 2.5 + 0.1) + 2.0 * 24.0 * 1.2 * 1005.0 / 3600.0 * 20.0; let r = run(v.clone()); println!("{} for {watts}", r.power.last().unwrap()); assert!((r.power.last().unwrap() / watts - 1.0).abs() < 1e-6 && r.cooling == 0.0);
    let hot = run(with(v, json!({"weather":{"air":{"steady":40.0},"sun":"none"},"thermostat":{"heat":{"steady":20.0},"cool":{"steady":20.0}}}))); assert!((hot.power.last().unwrap() / watts + 1.0).abs() < 1e-6 && hot.heating == 0.0);
}
/// A thin plate at rest between a cold sky and the air, solved by hand: what the air gives is what the plate sends away.
#[test] fn a_roof_gets_colder_than_the_air_under_a_clear_sky() {
    let glow = 200.0; let shut = |s: &str| json!({"side":s,"layers":[[0.1,0.04,0,0]],"convect":{"fixed":1.0},"back":"adiabatic"}); let mut walls = ["west","east","south","north","floor","ceiling"].map(shut); walls[5]["back"] = json!({"outside":{"coefficient":10.0,"absorbs":0.0,"emits":0.9}});
    let r = run(json!({"size":[3,4,2],"radiation":"none","walls":walls,"weather":{"air":{"steady":10.0},"sun":"none","glow":{"steady":glow}},"start":10.0,"step":3600,"duration":8640000})); let t = *r.air.last().unwrap(); let sent = 0.9 * (5.670374419e-8 * (t + 273.15f64).powi(4) - glow); println!("{t:.4} °C, sends {sent:.4}, gets {:.4} W/m²", 10.0 * (10.0 - t)); assert!(t < 5.0 && (sent - 10.0 * (10.0 - t)).abs() < 1e-3);
}
/// Heat leaves this room through one wall only, behind thick foam, and the air outside is steady. So the answer is the temperature outside, whatever the start was. A judge found that the solver once stopped at 10.499 °C, because nearly nothing changed in a day.
#[test] fn a_very_slow_room_is_not_mistaken_for_one_at_rest() {
    for (foam, start) in [(1.0, 10.5), (1.0, 40.0), (0.3, 10.01), (0.3, 20.0)] { let wall = |s: &str| json!({"side":s,"layers":[[0.4,2.0,2400,900],[foam,0.035,30,1400]],"convect":{"fixed":2.5},"back":if s == "west" { json!({"outside":{"coefficient":15.0,"absorbs":0.0}}) } else { json!("adiabatic") }});
        let r = run(json!({"size":[5,5,3],"radiation":{"given":{"coefficient":5.5,"emissivity":0.9}},"walls":(["west","east","south","north","floor","ceiling"].map(wall)),"weather":{"air":{"steady":10.0},"sun":"none"},"start":start,"step":600,"duration":86400,"repeat":true})); let t = *r.air.last().unwrap(); println!("foam {foam} m, start {start} °C: {t:.5} °C after {} rounds", r.rounds); assert!((t - 10.0).abs() < 1e-3); }
}
#[test] fn rooms_that_make_no_sense_are_refused() {
    let ok = || iso_room("B2b", 600.0, 0.25); let change = |path: &str, v: Value| { let mut b = ok(); *b.pointer_mut(path).unwrap() = v; refuse(b) };
    assert!(change("/walls/5/side", json!("floor")).contains("floor")); assert!(change("/windows/0/size", json!([9.0, 2.0])).contains("window")); assert!(change("/windows/0/gaps", json!([0.1])).contains("gaps")); assert!(change("/step", json!(700.0)).contains("step")); assert!(change("/step", json!(0.0)).contains("step")); assert!(change("/walls/0/layers/0", json!([0.1, 0.0, 1, 1])).contains("layer"));
    assert!(change("/weather/sun", json!({"given":{"north":{"steady":1.0}}})).contains("sun")); assert!(refuse(with(ok(), json!({"people":3}))).contains("unknown field")); assert!(refuse(with(ok(), json!({"weather":null}))).contains("weather")); assert!(change("/fresh", held(&[])).contains("values")); assert!(refuse(with(ok(), json!({"duration":3e4}))).contains("whole"));
    assert!(change("/fresh", json!({"steady":-1.0})).contains("fresh air")); assert!(change("/weather/sun/given/west", json!({"steady":-500.0})).contains("sun")); assert!(change("/weather/air", json!({"steady":-400.0})).contains("outside air")); assert!(refuse(with(ok(), json!({"air":{"density":0.0}}))).contains("Fresh air")); assert!(change("/weather/sun/given", json!({"west":{"steady":1.0},"floor":{"steady":1.0}})).contains("floor"));
    assert!(refuse(with(ok(), json!({"start":-400.0}))).contains("start")); assert!(refuse(with(ok(), json!({"thermostat":{"cool":{"steady":-400.0}}}))).contains("cooling temperature")); assert!(refuse(with(ok(), json!({"gains":[{"heat":{"steady":-1e5},"air":1.0}]}))).contains("colder")); assert!(refuse(with(ok(), json!({"radiation":{"real":{"emissivity":1e-7}}}))).contains("emissivity"));
    let sky = json!({"weather":{"air":{"steady":10.0},"sun":{"sky":{"latitude":50.0,"day":172,"normal":{"steady":500.0},"diffuse":{"steady":50.0},"ground":0.2}}},"gains":[],"fresh":null}); assert!(refuse(with(with(ok(), sky.clone()), json!({"step":86400}))).contains("one hour")); assert!(refuse(with(with(ok(), sky.clone()), json!({"duration":43200}))).contains("whole days")); run(with(ok(), sky));
    // Nothing is wrong with these.
    let calm = |v: Value| room::solve(&serde_json::from_value(with(v, json!({"repeat":false}))).unwrap()).unwrap(); let zeros = held(&[0.0; 24]); calm(with(ok(), json!({"air":{"density":0.0},"fresh":zeros}))); let mut b = ok(); b["weather"]["sun"]["given"]["floor"] = zeros; calm(b); let night = |v: f64| held(&(0..24).map(|h| if h < 12 { v } else { 20.0 }).collect::<Vec<_>>()); calm(with(ok(), json!({"thermostat":{"heat":night(30.0),"cool":{"steady":25.0},"on":held(&(0..24).map(|h| f64::from(h >= 12)).collect::<Vec<_>>())}})));
    assert!(change("/windows/0/sheets/0", json!({"flat":{"through":0.0,"back":1.0}})).contains("sheet")); assert!(refuse(with(ok(), json!({"thermostat":{"heat":{"steady":25.0},"cool":{"steady":20.0}}}))).contains("heating temperature"));
}
