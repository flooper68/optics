//! How ideal metal cuts the edges and faces of a grid.
use super::{mesh::Mesh, shape::Shape};
use std::collections::HashMap;

/// Free shares of the edges (by axis and node) and of the faces (by normal axis and node) that metal touches. What is not listed is free.
#[derive(Clone, Default)]
pub struct Cuts { pub edges: [HashMap<usize, f64>; 3], pub faces: [HashMap<usize, f64>; 3] }
/// Free part of the straight piece a–b beside all shapes. Each shape may cover a start, an end or everything.
fn free(shapes: &[Shape], a: [f64; 3], b: [f64; 3], slack: f64) -> f64 {
    let (mut lo, mut hi) = (0.0f64, 1.0f64);
    for s in shapes { match (s.holds(a, slack), s.holds(b, slack)) { (true, true) => return 0.0, (true, false) => lo = lo.max(1.0 - s.free(a, b, slack)), (false, true) => hi = hi.min(s.free(a, b, slack)), _ => {} } }
    (hi - lo).max(0.0)
}
impl Cuts {
    pub fn new(m: &Mesh, shapes: &[Shape]) -> Cuts {
        let mut out = Cuts::default(); if shapes.is_empty() { return out; } let n = m.nodes(); let slack = 1e-6 * (0..3).map(|a| m.smallest(a)).fold(f64::INFINITY, f64::min); let id = |q: [usize; 3]| (q[2] * n[1] + q[1]) * n[0] + q[0]; let at = |q: [usize; 3]| [m.at[0][q[0]], m.at[1][q[1]], m.at[2][q[2]]];
        let step = |a: usize| [1, n[0], n[0] * n[1]][a];
        for l in 0..n[2] { for j in 0..n[1] { for i in 0..n[0] { let q = [i, j, l]; for a in 0..3 { if q[a] + 1 == n[a] { continue; } let mut e = q; e[a] += 1; let f = free(shapes, at(q), at(e), slack); if f < 1.0 - 1e-5 { out.edges[a].insert(id(q), if f < 1e-5 { 0.0 } else { f }); } } } } }
        for a in 0..3 { let (u, v) = ((a + 1) % 3, (a + 2) % 3); let f = |x: &HashMap<usize, f64>, i: usize| x.get(&i).copied().unwrap_or(1.0);
            let mut seen: Vec<usize> = out.edges[u].keys().flat_map(|i| [Some(*i), i.checked_sub(step(v))]).chain(out.edges[v].keys().flat_map(|i| [Some(*i), i.checked_sub(step(u))])).flatten().collect(); seen.sort_unstable(); seen.dedup();
            for i in seen { let q = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; if q[u] + 1 >= n[u] || q[v] + 1 >= n[v] { continue; }
                let k = 16; let p = at(q); let (du, dv) = (m.size(u, q[u]), m.size(v, q[v])); let area = (0..k).map(|s| { let mut b = p; b[v] += dv * (s as f64 + 0.5) / k as f64; let mut e = b; e[u] += du; free(shapes, b, e, slack) }).sum::<f64>() / k as f64;
                // Thin slices are widened just enough that they do not ask for a smaller time step.
                let (wu, wv) = (1.0 / (dv * dv), 1.0 / (du * du)); let rim = ((f(&out.edges[u], i) + f(&out.edges[u], i + step(v))) * wu + (f(&out.edges[v], i) + f(&out.edges[v], i + step(u))) * wv) / (2.0 * (wu + wv));
                out.faces[a].insert(i, area.max(rim)); } }
        out
    }
}
