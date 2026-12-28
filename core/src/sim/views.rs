//! How much the sides of a box see of each other, and what they send each other as heat.
use std::f64::consts::PI;

/// A rectangle on one of the six sides of a box: the axis it stands on, the place on this axis, and its range on the two other axes in rising order.
#[derive(Clone, Copy, Debug)] pub struct Patch { pub axis: usize, pub at: f64, pub range: [[f64; 2]; 2] }
impl Patch { pub fn area(&self) -> f64 { self.range.iter().map(|[a, b]| b - a).product() } fn along(&self, axis: usize) -> [f64; 2] { self.range[if axis == (0..3).find(|a| *a != self.axis).unwrap() { 0 } else { 1 }] } }
fn corners(a: [f64; 2], b: [f64; 2], c: [f64; 2], d: [f64; 2], g: impl Fn(f64, f64, f64, f64) -> f64) -> f64 { (0..16).map(|i| { let on = |k: usize| i >> k & 1; (if (i as u32).count_ones() % 2 == 0 { 1.0 } else { -1.0 }) * g(a[on(0)], b[on(1)], c[on(2)], d[on(3)]) }).sum::<f64>() / (2.0 * PI) }
/// Area of the first rectangle times the share of its heat radiation that meets the second. Exact, with the closed formulas for parallel rectangles and for rectangles at a right angle (Howell, Catalog of configuration factors, C-13 and C-15).
pub fn seen(p: &Patch, q: &Patch) -> f64 {
    if p.axis == q.axis { let z = (p.at - q.at).abs(); if z == 0.0 { return 0.0; }
        let part = |u: f64, v: f64| { let r = (u * u + z * z).sqrt(); v * r * (v / r).atan() };
        return corners(p.range[0], p.range[1], q.range[1], q.range[0], |x, y, e, k| { let (u, v) = (x - k, y - e); part(u, v) + part(v, u) - z * z / 2.0 * (u * u + v * v + z * z).ln() }); }
    // Distances from the line in which the two planes meet, and the axis along that line.
    let line = 3 - p.axis - q.axis; let far = |r: [f64; 2], from: f64| { let (a, b) = ((r[0] - from).abs(), (r[1] - from).abs()); [a.min(b), a.max(b)] };
    corners(far(p.along(q.axis), q.at), p.along(line), q.along(line), far(q.along(p.axis), p.at), |x, y, e, k| { let (s, d) = (x * x + k * k, y - e); let r = s.sqrt(); (if r > 0.0 { d * r * (d / r).atan() } else { 0.0 }) - if s + d * d > 0.0 { (s - d * d) / 4.0 * (s + d * d).ln() } else { 0.0 } })
}
/// Table of [`seen`] between surfaces that consist of patches.
pub fn table(surfaces: &[Vec<Patch>]) -> Vec<Vec<f64>> { surfaces.iter().map(|a| surfaces.iter().map(|b| a.iter().flat_map(|p| b.iter().map(move |q| seen(p, q))).sum()).collect()) .collect() }
/// Conductances between black emitters: the heat from i to j is `k[i][j]·(Eᵢ − Eⱼ)`, with all reflections between grey surfaces of one emissivity.
pub fn exchange(seen: &[Vec<f64>], areas: &[f64], emissivity: f64) -> Vec<Vec<f64>> {
    // What leaves i and is taken in by j, directly or after reflections: G = ε F + (1 − ε) F G. The sum goes on until the rest is too small to matter.
    let n = areas.len(); let share: Vec<Vec<f64>> = (0..n).map(|i| (0..n).map(|j| seen[i][j] / areas[i]).collect()).collect(); let mut g = vec![vec![0.0; n]; n]; let mut on: Vec<Vec<f64>> = share.clone();
    let mut left = 1.0; while left > 1e-16 { for i in 0..n { for j in 0..n { g[i][j] += emissivity * on[i][j]; } } if emissivity == 1.0 { break; } on = (0..n).map(|i| (0..n).map(|j| (1.0 - emissivity) * (0..n).map(|m| on[i][m] * share[m][j]).sum::<f64>()).collect()).collect(); left *= 1.0 - emissivity; }
    // Both directions must carry the same heat to the last digit, or the books do not close.
    (0..n).map(|i| (0..n).map(|j| if i == j { 0.0 } else { emissivity * (areas[i] * g[i][j] + areas[j] * g[j][i]) / 2.0 }).collect()).collect()
}
#[cfg(test)] mod tests {
    use super::*;
    fn sides(s: [f64; 3]) -> Vec<Patch> { (0..3).flat_map(|axis| { let o: Vec<usize> = (0..3).filter(|a| *a != axis).collect(); [0.0, s[axis]].map(|at| Patch { axis, at, range: [[0.0, s[o[0]]], [0.0, s[o[1]]]] }) }).collect() }
    #[test] fn a_cube_sees_itself_as_in_the_books() { let p = sides([1.0; 3]); assert!((seen(&p[0], &p[1]) - 0.199825).abs() < 1e-6); assert!((seen(&p[0], &p[2]) - 0.200044).abs() < 1e-6); }
    #[test] fn every_side_sees_the_whole_rest() {
        let mut s: Vec<Vec<Patch>> = sides([6.0, 4.0, 3.0]).into_iter().map(|p| vec![p]).collect(); let hole = Patch { axis: 0, at: 0.0, range: [[1.0, 3.0], [0.5, 2.5]] }; let cut = |a, b, c, d| Patch { axis: 0, at: 0.0, range: [[a, b], [c, d]] };
        s[0] = vec![cut(0.0, 1.0, 0.0, 3.0), cut(3.0, 4.0, 0.0, 3.0), cut(1.0, 3.0, 0.0, 0.5), cut(1.0, 3.0, 2.5, 3.0)]; s.push(vec![hole]); let t = table(&s); let a: Vec<f64> = s.iter().map(|s| s.iter().map(Patch::area).sum()).collect();
        for i in 0..s.len() { assert!((t[i].iter().sum::<f64>() / a[i] - 1.0).abs() < 1e-10, "{i}"); for j in 0..s.len() { assert!((t[i][j] - t[j][i]).abs() < 1e-10); } }
        // A black room sends what it sees. A grey room sends less, but its sides still lose exactly what the others get.
        let k = exchange(&t, &a, 1.0); assert!((k[1][2] - t[1][2]).abs() < 1e-12); let g = exchange(&t, &a, 0.9); for i in 0..s.len() { let sum: f64 = g[i].iter().sum(); assert!(sum < 0.9 * a[i] && sum > 0.8 * a[i]); }
    }
}
