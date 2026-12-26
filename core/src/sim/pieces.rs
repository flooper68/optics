//! Which parts of a conducting material hang together. A gap can be narrower than the cells and curved, and then no cell lies in it. Without this, current would run across it.
//!
//! The material around every node is sampled, and samples that touch belong together. Each node then stands for one part of the material, and a bar conducts only where the parts of its two nodes touch right there.
//! A bridge somewhere else does not count, because the way over the bridge has bars of its own.
//!
//! A round gap is seen when it is wider than about 1/48 of a cell. A narrower one is not, and there is no message.
use super::{problem::Problem, shape::Shape};
use std::collections::HashMap;

/// Samples around one node along each axis, and the number of the part that each one belongs to (0: no material). `before` parts were found before this node.
struct Spot { along: [Vec<(f64, f64)>; 3], part: Vec<u32>, before: usize }
impl Spot {
    fn count(&self) -> [usize; 3] { std::array::from_fn(|a| self.along[a].len()) }
    fn place(&self, i: usize) -> [usize; 3] { let n = self.count(); [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])] }
    fn at(&self, i: usize) -> ([f64; 3], f64) { let k = self.place(i); (std::array::from_fn(|a| self.along[a][k[a]].0), (0..3).map(|a| self.along[a][k[a]].1).product()) }
}
/// A part around one node: the node, how well it conducts, the best conductivity in it, its middle, and the parts around the next nodes that it touches.
struct Part { node: [usize; 3], sum: f64, hold: f64, middle: [f64; 3], next: Vec<usize> }
/// Which parts are joined so far. Each set is named by one of its parts.
#[derive(Default)] struct Joined(HashMap<usize, usize>);
impl Joined {
    fn top(&mut self, i: usize) -> usize { let mut k = i; while let Some(up) = self.0.get(&k).copied() { if let Some(next) = self.0.get(&up).copied() { self.0.insert(k, next); } k = up; } k }
    fn join(&mut self, i: usize, j: usize) { let (a, b) = (self.top(i), self.top(j)); if a != b { self.0.insert(a, b); } }
}
pub struct Pieces { parts: Vec<Part>, of: HashMap<[usize; 3], usize> }

impl Pieces {
    /// `borders` are the planes between the nodes along each axis. None: the material is one single shape, so there is nothing to tell apart.
    pub fn new(p: &Problem, borders: &[Vec<f64>; 3]) -> Result<Option<Pieces>, String> {
        if p.fill.len() < 2 { return Ok(None); }
        let reach: Vec<_> = p.fill.iter().map(|s| s.shape.bounds()).collect();
        // Samples stop at the sides of blocks, so a gap between blocks always holds one. A round gap can slip in between two samples, so there the way from one to the next is looked at too.
        let round: Vec<_> = p.fill.iter().zip(&reach).filter(|(s, _)| !matches!(s.shape, Shape::Block { .. })).map(|(_, b)| b).collect();
        let near = |a: usize, k: usize| p.fill.iter().zip(&reach).any(|(s, b)| s.hold > 0.0 && b.1[a] > borders[a][k] && b.0[a] < borders[a][k + 1]);
        let points: [Vec<Vec<(f64, f64)>>; 3] = std::array::from_fn(|a| (0..borders[a].len() - 1).map(|k| if near(a, k) { p.points(a, borders[a][k], borders[a][k + 1], 6.0) } else { vec![] }).collect());
        let bent = |q: [usize; 3]| round.iter().any(|b| (0..3).all(|a| { let (lo, hi) = (borders[a][q[a]], borders[a][q[a] + 1]); b.1[a] >= lo - (hi - lo) && b.0[a] <= hi + (hi - lo) }));
        let (mut thin, mut rim) = (0.0, 0.0); let (mut spots, mut parts): (HashMap<[usize; 3], Spot>, Vec<Part>) = (HashMap::new(), vec![]);
        for z in 0..points[2].len() { for y in 0..points[1].len() { for x in 0..points[0].len() {
            let q = [x, y, z]; if [&points[0][x], &points[1][y], &points[2][z]].iter().any(|v| v.is_empty()) { continue; } let bent = bent(q); let before = parts.len();
            // Only the shapes that reach this block or the ones beside it.
            let close: Vec<_> = p.fill.iter().zip(&reach).filter(|(_, b)| (0..3).all(|a| b.1[a] >= borders[a][q[a].saturating_sub(1)] && b.0[a] <= borders[a][(q[a] + 2).min(borders[a].len() - 1)])).map(|(s, _)| s).collect(); let holds = |r: [f64; 3]| close.iter().rfind(|s| s.shape.holds(r, 0.0)).map_or(0.0, |s| s.hold);
            let way = |a: [f64; 3], b: [f64; 3], steps: usize| (1..steps).all(|k| holds(std::array::from_fn(|i| a[i] + (b[i] - a[i]) * k as f64 / steps as f64)) > 0.0);
            let look = |many: usize| -> (Spot, Vec<Part>) {
                let along: [Vec<(f64, f64)>; 3] = std::array::from_fn(|a| if many == 1 { points[a][q[a]].clone() } else { p.points(a, borders[a][q[a]], borders[a][q[a] + 1], 6.0 * many as f64) }); let mut s = Spot { along, part: vec![], before };
                let count = s.count(); let total: usize = count.iter().product(); let real: Vec<f64> = (0..total).map(|i| holds(s.at(i).0)).collect(); s.part = vec![0; total]; let (mut own, mut stack) = (vec![], vec![]);
                for first in 0..total { if real[first] == 0.0 || s.part[first] > 0 { continue; } let name = own.len() as u32 + 1; let (mut sum, mut hold, mut middle) = (0.0, 0.0f64, [0.0; 3]); s.part[first] = name; stack.push(first);
                    while let Some(i) = stack.pop() { let ((r, w), k) = (s.at(i), s.place(i)); let c = w * real[i]; sum += c; hold = hold.max(real[i]); for a in 0..3 { middle[a] += c * r[a]; } let mut step = 1; for a in 0..3 { for (there, j) in [(k[a] > 0, i.wrapping_sub(step)), (k[a] + 1 < count[a], i + step)] { if there && real[j] > 0.0 && s.part[j] == 0 && (!bent || way(r, s.at(j).0, 8 / many)) { s.part[j] = name; stack.push(j); } } step *= count[a]; } }
                    own.push(Part { node: q, sum, hold, middle: middle.map(|m| m / sum), next: vec![] }); }
                (s, own) };
            // A thin round wall falls into crumbs when the samples are too far from each other. They get closer until one part holds a good share of the material and keeps it.
            let share = |v: &Vec<Part>| { let all: f64 = v.iter().map(|p| p.sum).sum(); if v.is_empty() { 0.0 } else { v.iter().map(|p| p.sum).fold(0.0, f64::max) / all } }; let mut found = look(1);
            // Round walls thinner than an eighth of a cell would still break. How thick the material is at a sample: the shortest way through it along the three axes, in steps of 1/48 of a cell. Flat sheets do not break, so one of the ends must lie at a round shape.
            if bent && found.0.part.contains(&0) { let s = &found.0; for i in (0..s.part.len()).filter(|i| s.part[*i] > 0) { let (r, w) = s.at(i); rim += w; let slim = (0..3).any(|a| { let step = (borders[a][q[a] + 1] - borders[a][q[a]]) / 48.0; let run = |way: f64| { let to = |k: usize| { let mut o = r; o[a] += way * k as f64 * step; o }; let k = (1..7).find(|k| holds(to(*k)) == 0.0).unwrap_or(7); (k, k < 7 && close.iter().any(|s| !matches!(s.shape, Shape::Block { .. }) && s.shape.holds(to(k), 0.0) != s.shape.holds(to(k - 1), 0.0))) }; let (up, down) = (run(1.0), run(-1.0)); up.0 + down.0 < 7 && (up.1 || down.1) }); if slim { thin += w; } } }
            if bent && found.0.part.contains(&0) { for many in [2, 4] { let old = share(&found.1); found = look(many); let new = share(&found.1); if (new > 0.3 || found.1.is_empty()) && (new - old).abs() < 0.1 { break; } } }
            let (s, own) = found; if own.is_empty() { continue; } parts.extend(own);
            // Parts that touch across the plane to the node before, along each axis. The samples on both sides can be spaced differently, so each one looks at the nearest nine on the other side.
            for a in 0..3 { if q[a] == 0 { continue; } let mut o = q; o[a] -= 1; let Some(t) = spots.get(&o) else { continue }; let mut pairs = vec![];
                for (one, two, first) in [(&s, t, true), (t, &s, false)] { let (n, m) = (one.count(), two.count()); let nearest = |b: usize, x: f64| { let v = &two.along[b]; let k = v.partition_point(|p| p.0 < x); if k == 0 { 0 } else if k == v.len() || x - v[k - 1].0 < v[k].0 - x { k - 1 } else { k } };
                    for i in (0..one.part.len()).filter(|i| one.part[*i] > 0 && one.place(*i)[a] == if first { 0 } else { n[a] - 1 }) { let r = one.at(i).0; let k: [usize; 3] = std::array::from_fn(|b| if b != a { nearest(b, r[b]) } else if first { m[a] - 1 } else { 0 }); let (u, v) = ((a + 1) % 3, (a + 2) % 3);
                        for c in 0..9 { let mut k = k; k[u] = (k[u] + c % 3).wrapping_sub(1); k[v] = (k[v] + c / 3).wrapping_sub(1); if k[u] >= m[u] || k[v] >= m[v] { continue; } let j = (k[2] * m[1] + k[1]) * m[0] + k[0]; if two.part[j] == 0 { continue; }
                            let pair = (one.before + one.part[i] as usize - 1, two.before + two.part[j] as usize - 1); let pair = if first { pair } else { (pair.1, pair.0) }; if !pairs.contains(&pair) && way(two.at(j).0, r, 8) { pairs.push(pair); } } } }
                for (i, j) in pairs { parts[i].next.push(j); parts[j].next.push(i); } }
            spots.insert(q, s); } } }
        if thin > 0.05 * rim { return Err("Some of the material is thinner than an eighth of a cell. Use smaller cells.".into()); }
        // A node stands for the part that conducts best around it.
        let mut of: HashMap<[usize; 3], usize> = HashMap::new(); for (i, v) in parts.iter().enumerate() { let best = of.entry(v.node).or_insert(i); if v.sum > parts[*best].sum * (1.0 + 1e-9) { *best = i; } }
        // The other parts around a node are left out. Close to a narrow gap, the current can need one of them: then the way over the parts that are kept is much narrower than the way through it, and the heat comes out far too low.
        // A way is as wide as its smallest part. The rule is careful: it asks whether a way is lost, not how much current it carries, and so it can refuse a grid that is only a little off.
        let kept = |i: usize| of[&parts[i].node] == i; let width = |i: usize, j: usize| parts[i].sum.min(parts[j].sum); let mut seen = vec![false; parts.len()];
        for first in 0..parts.len() { if seen[first] || kept(first) { continue; } seen[first] = true; let (mut group, mut k) = (vec![first], 0); let mut through = vec![];
            while k < group.len() { let i = group[k]; for n in &parts[i].next { through.push((width(i, *n), i, *n)); if !kept(*n) && !seen[*n] { seen[*n] = true; group.push(*n); } } k += 1; }
            let mut beside: Vec<usize> = group.iter().flat_map(|g| { let q = parts[*g].node; (0..27).filter_map(move |c| Some([(q[0] + c % 3).checked_sub(1)?, (q[1] + c / 3 % 3).checked_sub(1)?, (q[2] + c / 9).checked_sub(1)?])) }).filter_map(|q| of.get(&q).copied()).collect(); beside.sort_unstable(); beside.dedup();
            let mut past: Vec<_> = beside.iter().flat_map(|i| parts[*i].next.iter().filter(|n| *n > i && beside.binary_search(n).is_ok()).map(|n| (width(*i, *n), *i, *n))).collect();
            let full = through.iter().map(|(_, i, n)| parts[*i].hold.max(parts[*n].hold)).fold(0.0, f64::max); for ways in [&mut through, &mut past] { ways.sort_by(|a, b| b.0.total_cmp(&a.0)); }
            // Both kinds of ways are joined from wide to narrow. When a way through the group joins two kept parts, the ways past it that are nearly as wide must have joined them already.
            let (mut inner, mut outer) = (Joined::default(), Joined::default()); let mut face: HashMap<usize, usize> = HashMap::new(); let mut done = 0;
            for (x, i, n) in through { let least = (0.9 * x).min(x - 0.02 * full); if least <= 0.0 { break; } while done < past.len() && past[done].0 >= least { outer.join(past[done].1, past[done].2); done += 1; }
                let (a, b) = (inner.top(i), inner.top(n)); if a == b { continue; } let of_side = |top: usize, one: usize| face.get(&top).copied().or(kept(one).then_some(one)); let sides = (of_side(a, i), of_side(b, n)); inner.join(i, n);
                if let (Some(c), Some(d)) = sides { if outer.top(c) != outer.top(d) { return Err("Beside a narrow gap, the grid is too coarse for the material. Use smaller cells.".into()); } }
                if let Some(c) = sides.0.or(sides.1) { face.insert(inner.top(i), c); } } }
        Ok(Some(Pieces { parts, of }))
    }
    /// Whether two parts touch, directly or over parts around the nodes that `near` allows.
    fn touch(&self, a: usize, b: usize, near: impl Fn([usize; 3]) -> bool) -> bool {
        let (mut seen, mut k) = (vec![a], 0); while k < seen.len() { if seen[k] == b { return true; } for n in &self.parts[seen[k]].next { if near(self.parts[*n].node) && !seen.contains(n) { seen.push(*n); } } k += 1; } false
    }
    /// At a surface, a node can have no material around it. Bars may end there, if the parts on all its sides touch close by. Otherwise it lies in a gap.
    fn end(&self, q: [usize; 3]) -> bool {
        let around: Vec<usize> = (0..6).filter_map(|i| { let mut o = q; let a = i / 2; if i % 2 == 1 { o[a] += 1; } else { o[a] = o[a].checked_sub(1)?; } self.of.get(&o).copied() }).collect();
        around.windows(2).all(|w| self.touch(w[0], w[1], |n| (0..3).all(|a| n[a].abs_diff(q[a]) < 2)))
    }
    /// Whether current can run in the bar between two nodes.
    pub fn joined(&self, a: [usize; 3], b: [usize; 3]) -> bool {
        match (self.of.get(&a), self.of.get(&b)) { (Some(i), Some(j)) => self.touch(*i, *j, |n| n == a || n == b), (Some(_), None) => self.end(b), (None, Some(_)) => self.end(a), _ => false }
    }
    /// The middle of the material around a node.
    pub fn middle(&self, q: [usize; 3]) -> Option<[f64; 3]> { self.of.get(&q).map(|i| self.parts[*i].middle) }
}
