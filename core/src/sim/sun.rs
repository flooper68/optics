//! The sun: where it stands, what shades a wall, and what sheets of glass let through.
use serde::Deserialize;
use std::f64::consts::PI;

/// Angle of the day in the year. Day 1 is the 1st of January.
fn turn(day: f64) -> f64 { 2.0 * PI * (day - 1.0) / 365.0 }
/// Angle of the sun above the equator in radians, after Spencer (1971).
fn height(day: f64) -> f64 { let b = turn(day); 0.006918 - 0.399912 * b.cos() + 0.070257 * b.sin() - 0.006758 * (2.0 * b).cos() + 0.000907 * (2.0 * b).sin() - 0.002697 * (3.0 * b).cos() + 0.00148 * (3.0 * b).sin() }
/// Hours by which the sun runs ahead of an even clock, after Spencer (1971).
pub fn ahead(day: f64) -> f64 { let b = turn(day); 229.18 / 60.0 * (0.000075 + 0.001868 * b.cos() - 0.032077 * b.sin() - 0.014615 * (2.0 * b).cos() - 0.04089 * (2.0 * b).sin()) }
/// Direction to the sun: east, north, up. The hour is solar time: the sun is in the south at 12.
pub fn position(latitude: f64, day: f64, hour: f64) -> [f64; 3] { let (d, l, w) = (height(day), latitude.to_radians(), (15.0 * (hour - 12.0)).to_radians()); [-d.cos() * w.sin(), l.cos() * d.sin() - l.sin() * d.cos() * w.cos(), l.sin() * d.sin() + l.cos() * d.cos() * w.cos()] }
/// The same direction as somebody sees it who looks at a wall from outside: to the right, up, and out of the wall. A wall with azimuth 180° faces south, one with 90° faces east.
pub fn seen([east, north, up]: [f64; 3], azimuth: f64) -> [f64; 3] { let (s, c) = azimuth.to_radians().sin_cos(); [north * s - east * c, up, east * s + north * c] }

/// Something flat in front of a wall that casts a shadow: a corner and two edges, each to the right, up, and out of the wall.
pub type Plate = [[f64; 3]; 3];
/// Share of a rectangle on the wall that the sun reaches: its left edge, lower edge, width and height. The plates must not reach behind the wall.
///
/// Every plate is pushed along the rays onto the wall. The length of the shadow along upright lines is straight between the corners and crossings of these shapes, so the sum is exact.
pub fn lit([x, y, w, h]: [f64; 4], plates: &[Plate], sun: [f64; 3]) -> f64 {
    if sun[2] <= 1e-9 || sun[1] <= 0.0 { return 0.0; }
    let shapes: Vec<[[f64; 2]; 4]> = plates.iter().map(|[o, a, b]| [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)].map(|(s, t)| { let p: [f64; 3] = std::array::from_fn(|k| o[k] + s * a[k] + t * b[k]); [p[0] - p[2] * sun[0] / sun[2], p[1] - p[2] * sun[1] / sun[2]] })).collect();
    let mut edges: Vec<[[f64; 2]; 2]> = shapes.iter().flat_map(|s| (0..4).map(move |i| [s[i], s[(i + 1) % 4]])).collect(); edges.extend([[[x, y], [x + w, y]], [[x, y + h], [x + w, y + h]]]);
    let mut cuts = vec![x, x + w]; for (i, [a, b]) in edges.iter().enumerate() { cuts.extend([a[0], b[0]]); for [c, d] in &edges[..i] { let (u, v) = ([b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]); let det = u[0] * v[1] - u[1] * v[0]; if det.abs() > 1e-14 { cuts.push(a[0] + u[0] * ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / det); } } }
    cuts.retain(|c| *c >= x && *c <= x + w); cuts.sort_by(f64::total_cmp);
    let mut dark = 0.0; for c in cuts.windows(2) { let m = (c[0] + c[1]) / 2.0; if c[1] - c[0] < 1e-12 { continue; }
        let mut spans: Vec<(f64, f64)> = shapes.iter().filter_map(|s| { let at: Vec<f64> = (0..4).filter_map(|i| { let (a, b) = (s[i], s[(i + 1) % 4]); ((a[0] < m) != (b[0] < m)).then(|| a[1] + (b[1] - a[1]) * (m - a[0]) / (b[0] - a[0])) }).collect(); let (lo, hi) = at.iter().fold((f64::MAX, f64::MIN), |(l, u), v| (l.min(*v), u.max(*v))); (lo < hi).then_some((lo.max(y), hi.min(y + h))) }).filter(|(lo, hi)| lo < hi).collect(); spans.sort_by(|a, b| a.0.total_cmp(&b.0));
        let (mut top, mut length) = (y, 0.0); for (lo, hi) in spans { if hi > top { length += hi - lo.max(top); top = hi; } } dark += length * (c[1] - c[0]); }
    (1.0 - dark / (w * h)).clamp(0.0, 1.0)
}

/// One sheet of a window.
#[derive(Clone, Debug, Deserialize)] #[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum Sheet {
    /// Lets this share through and sends this share back, at every angle. It takes in the rest.
    Flat { through: f64, back: f64 },
    /// Clear glass: index, loss per metre, and thickness in metres.
    Glass { index: f64, loss: f64, thick: f64 },
}
impl Sheet {
    pub fn check(&self) -> Result<(), String> { match self { Sheet::Flat { through, back } if *through >= 0.0 && *back >= 0.0 && *back < 1.0 && through + back <= 1.0 => Ok(()), Sheet::Glass { index, loss, thick } if *index > 1.0 && *loss >= 0.0 && *thick > 0.0 && (index + loss + thick).is_finite() => Ok(()), _ => Err("A sheet of a window lets through more light than it gets, sends all of it back, or its glass is not possible.".into()) } }
    /// Shares that go through and back, for one polarization. `cos` belongs to the angle in the air.
    fn shares(&self, cos: f64, p: bool) -> [f64; 2] { match *self { Sheet::Flat { through, back } => [through, back], Sheet::Glass { index: n, loss, thick } => {
        let inside = (1.0 - (1.0 - cos * cos) / (n * n)).sqrt(); let (a, b) = if p { (n * cos, inside) } else { (cos, n * inside) }; let face = ((a - b) / (a + b)).powi(2); let pass = (-loss * thick / inside).exp(); let t = pass * (1.0 - face).powi(2) / (1.0 - (pass * face).powi(2)); [t, face * (1.0 + pass * t)] } } }
}
/// What becomes of light on several sheets: the share that goes through, and what each sheet takes in. The rest goes back.
#[derive(Clone, Debug, PartialEq)] pub struct Split { pub through: f64, pub taken: Vec<f64> }
impl Split { pub fn back(&self) -> f64 { 1.0 - self.through - self.taken.iter().sum::<f64>() } }
/// Light from one direction. The first sheet is hit first.
pub fn beam(sheets: &[Sheet], cos: f64) -> Split {
    let mut all = Split { through: 0.0, taken: vec![0.0; sheets.len()] };
    for p in [false, true] { let s: Vec<[f64; 2]> = sheets.iter().map(|s| s.shares(cos.clamp(0.0, 1.0), p)).collect();
        // What the sheets from here on send back, counted from the last one.
        let mut back = vec![0.0; s.len() + 1]; for (i, [t, r]) in s.iter().enumerate().rev() { back[i] = r + t * t * back[i + 1] / (1.0 - r * back[i + 1]); }
        let mut on = 0.5; for (i, [t, r]) in s.iter().enumerate() { let next = on * t / (1.0 - r * back[i + 1]); all.taken[i] += (1.0 - t - r) * (on + next * back[i + 1]); on = next; } all.through += on; }
    all
}
/// Light that comes evenly from all sides.
pub fn haze(sheets: &[Sheet]) -> Split {
    let n = 200; let mut all = Split { through: 0.0, taken: vec![0.0; sheets.len()] }; for i in 0..n { let b = beam(sheets, ((i as f64 + 0.5) / n as f64).sqrt()); all.through += b.through / n as f64; for (a, b) in all.taken.iter_mut().zip(b.taken) { *a += b / n as f64; } } all
}
