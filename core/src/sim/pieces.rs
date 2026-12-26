//! Which parts of a conducting material hang together. A gap can be narrower than the cells and curved, and then no cell lies in it. Without this, current would run across it.
//!
//! The material around every node is sampled, and samples that touch belong together. Each node then stands for one piece of material, and a bar conducts only between two nodes of the same piece.
use super::{problem::Problem, shape::Shape};
use std::collections::HashMap;

/// Samples around one node: how many along each axis, the number of the piece that each one belongs to (0: no material), and how many pieces were found before this node.
struct Spot { count: [usize; 3], part: Vec<u32>, before: usize }
pub struct Pieces { of: HashMap<[usize; 3], (usize, [f64; 3])> }
fn root(up: &mut [usize], mut i: usize) -> usize { while up[i] != i { up[i] = up[up[i]]; i = up[i]; } i }

impl Pieces {
    /// `borders` are the planes between the nodes along each axis. None: the material is one single shape, so there is nothing to tell apart.
    pub fn new(p: &Problem, borders: &[Vec<f64>; 3]) -> Option<Pieces> {
        if p.fill.len() < 2 { return None; }
        let reach: Vec<_> = p.fill.iter().map(|s| s.shape.bounds()).collect(); let holds = |r: [f64; 3]| p.fill.iter().rfind(|s| s.shape.holds(r, 0.0)).map_or(0.0, |s| s.hold);
        // Samples stop at the sides of blocks, so a gap between blocks always holds one. A round gap can slip in between two samples, so there the way from one to the next is looked at too.
        let round: Vec<bool> = p.fill.iter().map(|s| !matches!(s.shape, Shape::Block { .. })).collect();
        let near = |a: usize, k: usize| p.fill.iter().zip(&reach).any(|(s, b)| s.hold > 0.0 && b.1[a] > borders[a][k] && b.0[a] < borders[a][k + 1]);
        let points: [Vec<Vec<(f64, f64)>>; 3] = std::array::from_fn(|a| (0..borders[a].len() - 1).map(|k| if near(a, k) { p.points(a, borders[a][k], borders[a][k + 1]) } else { vec![] }).collect());
        let bent = |q: [usize; 3]| reach.iter().zip(&round).any(|(b, r)| *r && (0..3).all(|a| b.1[a] >= borders[a][q[a]] - (borders[a][q[a] + 1] - borders[a][q[a]]) && b.0[a] <= borders[a][q[a] + 1] + (borders[a][q[a] + 1] - borders[a][q[a]])));
        let way = |a: [f64; 3], b: [f64; 3]| (1..8).all(|k| holds(std::array::from_fn(|i| a[i] + (b[i] - a[i]) * k as f64 / 8.0)) > 0.0);
        let (mut spots, mut up, mut all): (HashMap<[usize; 3], Spot>, Vec<usize>, Vec<(f64, [f64; 3])>) = (HashMap::new(), vec![], vec![]);
        for z in 0..points[2].len() { for y in 0..points[1].len() { for x in 0..points[0].len() {
            let q = [x, y, z]; let along = [&points[0][x], &points[1][y], &points[2][z]]; let count = along.map(|v| v.len()); let total: usize = count.iter().product(); if total == 0 { continue; }
            let at = |i: usize| -> ([f64; 3], f64) { let k = [i % count[0], i / count[0] % count[1], i / (count[0] * count[1])]; (std::array::from_fn(|a| along[a][k[a]].0), (0..3).map(|a| along[a][k[a]].1).product()) };
            let real: Vec<f64> = (0..total).map(|i| holds(at(i).0)).collect(); if real.iter().all(|v| *v == 0.0) { continue; } let bent = bent(q);
            let mut part = vec![0u32; total]; let before = up.len(); let mut stack = vec![];
            for first in 0..total { if real[first] == 0.0 || part[first] > 0 { continue; } let own = up.len(); up.push(own); let name = (own - before + 1) as u32; let (mut sum, mut middle) = (0.0, [0.0; 3]); part[first] = name; stack.push(first);
                while let Some(i) = stack.pop() { let (r, w) = at(i); let c = w * real[i]; sum += c; for a in 0..3 { middle[a] += c * r[a]; } let mut step = 1; for a in 0..3 { let k = i / step % count[a]; for (there, j) in [(k > 0, i.wrapping_sub(step)), (k + 1 < count[a], i + step)] { if there && real[j] > 0.0 && part[j] == 0 && (!bent || way(r, at(j).0)) { part[j] = name; stack.push(j); } } step *= count[a]; } }
                all.push((sum, middle.map(|m| m / sum))); }
            // Pieces that touch across the plane to the node before, along each axis.
            let mut step = 1; for a in 0..3 { if q[a] > 0 { let mut o = q; o[a] -= 1; if let Some(s) = spots.get(&o) { let wide = [1, s.count[0], s.count[0] * s.count[1]]; let last = points[a][o[a]][s.count[a] - 1].0;
                for i in (0..total).filter(|i| i / step % count[a] == 0 && part[*i] > 0) { let k = [i % count[0], i / count[0] % count[1], i / (count[0] * count[1])]; let j: usize = (0..3).map(|b| wide[b] * if b == a { s.count[a] - 1 } else { k[b] }).sum(); if s.part[j] == 0 { continue; } let (m, n) = (root(&mut up, s.before + s.part[j] as usize - 1), root(&mut up, before + part[i] as usize - 1)); if m == n { continue; }
                    let r = at(i).0; let mut o = r; o[a] = last; if !bent || way(o, r) { up[n] = m; } } } } step *= count[a]; }
            spots.insert(q, Spot { count, part, before }); } } }
        // A node stands for the piece that conducts best around it.
        let mut of = HashMap::new(); for (q, s) in &spots { let parts = *s.part.iter().max().unwrap() as usize; let mut sums: Vec<(usize, f64, [f64; 3])> = vec![]; for k in s.before..s.before + parts { let r = root(&mut up, k); let (w, m) = all[k]; match sums.iter_mut().find(|v| v.0 == r) { Some(v) => { v.2 = std::array::from_fn(|a| (v.2[a] * v.1 + m[a] * w) / (v.1 + w)); v.1 += w; } None => sums.push((r, w, m)) } }
            let best = sums.into_iter().reduce(|a, b| if b.1 > a.1 * (1.0 + 1e-9) { b } else { a }).unwrap(); of.insert(*q, (best.0, best.2)); }
        Some(Pieces { of })
    }
    /// The piece that a node stands for. At a surface it can have no material around it. Then it belongs to its neighbours, if they are all of one piece.
    fn piece(&self, q: [usize; 3]) -> Option<usize> {
        if let Some(v) = self.of.get(&q) { return Some(v.0); }
        let mut found = None; for a in 0..3 { for up in [false, true] { let mut o = q; if up { o[a] += 1; } else if o[a] == 0 { continue; } else { o[a] -= 1; } if let Some(v) = self.of.get(&o) { if found.is_some_and(|f| f != v.0) { return None; } found = Some(v.0); } } } found
    }
    /// Whether a bar between two nodes stays in one piece.
    pub fn joined(&self, a: [usize; 3], b: [usize; 3]) -> bool { self.piece(a).is_some_and(|p| self.piece(b) == Some(p)) }
    /// The middle of the piece around a node.
    pub fn middle(&self, q: [usize; 3]) -> Option<[f64; 3]> { self.of.get(&q).map(|v| v.1) }
}
