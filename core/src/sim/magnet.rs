//! Magnets and coils as formulas: their vector potential and their field at any point and moment. They need no cells.
//!
//! A body that is magnetized evenly follows from one vector, g(r) = ∫ (r − r′) / |r − r′|³ dV′, the pull of a body of even density:
//! A = Br × g / 4π, and B = −∇(Br · g) / 4π, plus Br inside. So each shape only brings g and its slopes.
use super::{coil::Coil, fields::MU0, problem::Signal};
use serde::Deserialize;
use std::f64::consts::PI;

type V = [f64; 3];
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Magnet { pub body: Body, /** Without it, the magnet stands still. */ #[serde(default)] pub turn: Option<Turn> }
/// `strength` is what stays magnetized in the material (remanence), in tesla.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "lowercase", deny_unknown_fields)]
pub enum Body {
    /// A magnet that is small against its distance, in A·m².
    Dot { at: V, moment: V },
    Block { center: V, size: V, strength: V },
    Ball { center: V, radius: f64, strength: V },
    /// A round rod along one axis.
    Rod { center: V, axis: usize, radius: f64, length: f64, strength: V },
    /// A thin wire through these points and back to the first one, in ampere. A thick coil is [`Body::Coil`].
    Loop { points: Vec<V>, current: Signal },
    /// A round coil with many turns.
    Coil(Coil),
}
/// Turns the magnet as one piece about a line. At the start it is already turned by `phase`, in turns.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Turn { pub axis: V, pub through: V, /** Turns per second. */ #[serde(default)] pub speed: f64, #[serde(default)] pub phase: f64 }

pub fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn dot(a: V, b: V) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn less(a: V, b: V) -> V { std::array::from_fn(|i| a[i] - b[i]) }
/// asinh(z / p), where a point on the line itself counts as a tiny distance away.
fn ash(z: f64, p: f64) -> f64 { (z / p.max(1e-12 * (1.0 + z.abs()))).asinh() }

impl Turn {
    fn spin(&self, v: V, angle: f64) -> V { let l = dot(self.axis, self.axis).sqrt(); let k = self.axis.map(|a| a / l); let (s, c) = angle.sin_cos(); let (w, d) = (cross(k, v), dot(k, v)); std::array::from_fn(|i| v[i] * c + w[i] * s + k[i] * d * (1.0 - c)) }
}
impl Magnet {
    pub fn check(&self) -> Result<(), String> {
        let good = match &self.body { Body::Dot { .. } => true, Body::Block { size, .. } => size.iter().all(|s| *s > 0.0), Body::Ball { radius, .. } => *radius > 0.0, Body::Rod { axis, radius, length, .. } => *axis < 3 && *radius > 0.0 && *length > 0.0, Body::Loop { points, .. } => points.len() > 1, Body::Coil(c) => { c.check()?; true } };
        if !good { return Err("A magnet is empty.".into()); } if self.turn.as_ref().is_some_and(|t| dot(t.axis, t.axis) == 0.0) { return Err("A magnet turns about no axis.".into()); } Ok(())
    }
    /// How strong the magnet is at a moment, against [`Self::shape`]. Only a current changes.
    pub fn strength(&self, now: f64) -> f64 { match &self.body { Body::Loop { current, .. } | Body::Coil(Coil { current, .. }) => current.value(now), _ => 1.0 } }
    /// Whether the pattern of its field stays where it is.
    pub fn still(&self) -> bool { self.turn.as_ref().is_none_or(|t| t.speed == 0.0) }
    /// Vector potential (V·s/m) and field (tesla).
    pub fn field(&self, p: V, now: f64) -> (V, V) { let (a, b) = self.shape(p, now); let s = self.strength(now); (a.map(|v| v * s), b.map(|v| v * s)) }
    /// The same for a coil with one ampere.
    pub fn shape(&self, p: V, now: f64) -> (V, V) {
        let Some(t) = &self.turn else { return self.body.field(p) }; let angle = 2.0 * PI * (t.phase + t.speed * now); let q = t.spin(less(p, t.through), -angle); let (a, b) = self.body.field(std::array::from_fn(|i| q[i] + t.through[i])); (t.spin(a, angle), t.spin(b, angle))
    }
}
/// All magnets together.
pub fn field(all: &[Magnet], p: V, now: f64) -> (V, V) { let mut o = ([0.0; 3], [0.0; 3]); for m in all { let (a, b) = m.field(p, now); for i in 0..3 { o.0[i] += a[i]; o.1[i] += b[i]; } } o }

impl Body {
    fn field(&self, p: V) -> (V, V) {
        match self {
            Body::Coil(c) => c.shape(p),
            Body::Dot { at, moment } => { let r = less(p, *at); let d = dot(r, r).sqrt(); let k = MU0 / (4.0 * PI) / d.powi(3); let m = 3.0 * dot(*moment, r) / (d * d); (cross(*moment, r).map(|v| v * k), std::array::from_fn(|i| k * (m * r[i] - moment[i]))) }
            Body::Block { center, size, strength } => { let r = less(p, *center); let r: V = std::array::from_fn(|a| within(r[a], size[a] / 2.0)); even(*strength, block(r, size.map(|s| s / 2.0)), (0..3).all(|a| r[a].abs() <= size[a] / 2.0)) }
            Body::Ball { center, radius, strength } => { let r = less(p, *center); let d = dot(r, r).sqrt(); let inside = d <= *radius; let k = 4.0 * PI / 3.0 * if inside { 1.0 } else { (radius / d).powi(3) }; even(*strength, (r.map(|v| v * k), std::array::from_fn(|i| std::array::from_fn(|j| k * ((i == j) as u8 as f64 - if inside { 0.0 } else { 3.0 * r[i] * r[j] / (d * d) })))), inside) }
            Body::Rod { center, axis, radius, length, strength } => {
                // The rod is worked out along z, with the axes turned around in a circle.
                let to = |v: V| -> V { std::array::from_fn(|i| v[(axis + 1 + i) % 3]) }; let back = |v: V| -> V { std::array::from_fn(|i| v[(i + 5 - axis) % 3]) }; let r = to(less(p, *center)); let side = r[0].hypot(r[1]); let s = if side > 0.0 { within(side, *radius) / side } else { 1.0 }; let r = [r[0] * s, r[1] * s, within(r[2], length / 2.0)]; let (a, b) = even(to(*strength), rod(r, *radius, length / 2.0), r[0].hypot(r[1]) <= *radius && r[2].abs() <= length / 2.0); (back(a), back(b))
            }
            Body::Loop { points, .. } => { let k = MU0 / (4.0 * PI); let (mut a, mut b) = ([0.0; 3], [0.0; 3]);
                for (i, s) in points.iter().enumerate() { let e = points[(i + 1) % points.len()]; let l = less(e, *s); let len = dot(l, l).sqrt(); if len == 0.0 { continue; } let t = l.map(|v| v / len); let (u, w) = (less(*s, p), less(e, p)); let (lo, hi) = (dot(u, t), dot(w, t)); let off: V = std::array::from_fn(|i| u[i] - lo * t[i]); let q = dot(off, off).sqrt();
                    let v = ash(hi, q) - ash(lo, q); let turn = cross(off, t); let c = if q > 1e-12 * len { (hi / dot(w, w).sqrt() - lo / dot(u, u).sqrt()) / (q * q) } else { 0.0 }; for j in 0..3 { a[j] += k * v * t[j]; b[j] += k * c * turn[j]; } } (a, b) }
        }
    }
}
/// The field jumps at a face. A point on it gets the value just inside.
fn within(x: f64, half: f64) -> f64 { if (x.abs() / half - 1.0).abs() < 1e-7 { x.signum() * half * (1.0 - 1e-7) } else { x } }
/// Potential and field of an evenly magnetized body from its vector g and the slopes of g.
fn even(br: V, (g, s): (V, [V; 3]), inside: bool) -> (V, V) { (cross(br, g).map(|v| v / (4.0 * PI)), std::array::from_fn(|i| if inside { br[i] } else { 0.0 } - (0..3).map(|j| br[j] * s[i][j]).sum::<f64>() / (4.0 * PI))) }
pub(super) fn block(p: V, half: V) -> (V, [V; 3]) {
    let (mut g, mut s) = ([0.0; 3], [[0.0; 3]; 3]);
    // At each corner, three logarithms and three angles are enough, one for each axis.
    for k in 0..8usize { let sign = if k.count_ones() % 2 == 1 { 1.0 } else { -1.0 }; let d: V = std::array::from_fn(|a| if k >> a & 1 == 1 { half[a] - p[a] } else { -half[a] - p[a] }); let q = d.map(|v| v * v); let r = (q[0] + q[1] + q[2]).sqrt();
        let line: V = std::array::from_fn(|a| { let off = (q[(a + 1) % 3] + q[(a + 2) % 3]).sqrt().max(1e-12 * (1.0 + d[a].abs())); ((d[a].abs() + r) / off).ln().copysign(d[a]) });
        for a in 0..3 { let (u, v) = ((a + 1) % 3, (a + 2) % 3); let turn = if d[a] == 0.0 { 0.0 } else { (d[u] * d[v] / (d[a] * r)).atan() }; g[a] += sign * (d[v] * line[u] + d[u] * line[v] - d[a] * turn); s[a][a] += sign * turn; s[u][a] -= sign * line[v]; s[v][a] -= sign * line[u]; } } (g, s)
}
fn rod(p: V, radius: f64, half: f64) -> (V, [V; 3]) {
    // A sum over the angle, away from the direction of the point to both sides. Its pieces double in length, and the first is as short as the distance to the side or to the plane of an end.
    const GAUSS: [(f64, f64); 4] = [(0.1834346424956498, 0.362683783378362), (0.525532409916329, 0.3137066458778873), (0.7966664774136267, 0.2223810344533745), (0.9602898564975363, 0.1012285362903763)];
    let (side, toward) = (p[0].hypot(p[1]), p[1].atan2(p[0])); let first = [side - radius, half - p[2], half + p[2]].iter().fold(0.4 * radius, |m, v| m.min(v.abs())).max(1e-8 * radius) / radius; let mut ends = vec![0.0, first]; while ends[ends.len() - 1] < PI { let e = ends[ends.len() - 1]; ends.push(if 2.5 * e > PI { PI } else { 2.0 * e }); }
    let points: Vec<(f64, f64)> = ends.windows(2).flat_map(|e| { let (m, h) = ((e[0] + e[1]) / 2.0, (e[1] - e[0]) / 2.0); GAUSS.iter().flat_map(move |(x, w)| [(m + h * x, h * w), (m - h * x, h * w)]) }).flat_map(|(a, w)| [(toward + a, w), (toward - a, w)]).collect();
    let (mut g, mut s) = ([0.0; 3], [[0.0; 3]; 3]);
    for (angle, w) in points { let (y, x) = angle.sin_cos(); let (dx, dy) = (p[0] - radius * x, p[1] - radius * y); let q = dx.hypot(dy); let u = p[0] * x + p[1] * y;
        for (z, sign) in [(half - p[2], 1.0), (-half - p[2], -1.0)] { let r = q.hypot(z); let c = w * radius * sign; let v = ash(z, q); g[0] += c * x * v; g[1] += c * y * v; let slope = -c * z / (q * q * r); s[0][0] += slope * dx * x; s[0][1] += slope * dx * y; s[1][0] += slope * dy * x; s[1][1] += slope * dy * y; s[2][0] -= c * x / r; s[2][1] -= c * y / r;
            let far = (p[0] * p[0] + p[1] * p[1] + z * z).sqrt(); let off = (far * far - u * u).max(0.0).sqrt(); g[2] += w * sign * (r - far + u * (ash(radius - u, off) + ash(u, off))); } }
    let cross = (s[0][1] + s[1][0]) / 2.0; s[0][1] = cross; s[1][0] = cross; s[0][2] = s[2][0]; s[1][2] = s[2][1]; s[2][2] = if p[0].hypot(p[1]) < radius && p[2].abs() < half { 4.0 * PI } else { 0.0 } - s[0][0] - s[1][1]; (g, s)
}
