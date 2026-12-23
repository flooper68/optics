//! Surface integral equations for single objects in uniform surroundings.
//!
//! Electric and magnetic currents on the surface, expanded in edge functions on triangles (Rao, Wilton and Glisson), reproduce the fields on both
//! sides. The combination of Poggio, Miller, Chang, Harrington, Wu and Tsai has no false resonances. Neighbouring triangles are integrated with
//! the coordinates of Sauter and Schwab, which remove the singularity exactly.
use crate::{math::*, outcome::*, scene::*, solid::*, volume3::uniform_surroundings};
use faer::prelude::*;
use std::{collections::HashMap, f64::consts::PI};

type V3 = [f64; 3];
fn minus(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: V3, b: V3) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn len(a: V3) -> f64 { dot(a, a).sqrt() }

#[derive(Default)]
pub struct Mesh { pub v: Vec<V3>, pub t: Vec<[usize; 3]> }
impl Mesh {
    pub fn volume(&self) -> f64 { self.t.iter().map(|t| dot(self.v[t[0]], cross(self.v[t[1]], self.v[t[2]])) / 6.0).sum() }
    /// Surface of one shape with the topology of a cube: a top face, a bottom face and a ring of sides, with nodes on every edge of the shape.
    pub fn shape(o: &Object, m: usize, nz: usize) -> Mesh {
        let q = &o.shape; let m = (m / 2).max(1) * 2; let around = 4 * m; let corners = q.plan.corners(); let round = q.profile == Profile::Ellipse; let tip = |s: f64| { let (_, w, _) = q.plan_at(s); w < 1e-9 };
        // Outline at position t along the perimeter, 0 ≤ t < 4m.
        let outline = |t: f64| -> (f64, f64) { if corners.is_empty() { let a = 2.0 * PI * t / around as f64 - 0.75 * PI; return (a.cos(), a.sin()); } let k = corners.len(); let at = |j: usize| (around * j) as f64 / k as f64; let cut: Vec<f64> = (0..=k).map(|j| at(j).round()).collect(); let t = t.rem_euclid(around as f64); let j = cut.partition_point(|c| *c <= t).clamp(1, k) - 1; let f = (t - cut[j]) / (cut[j + 1] - cut[j]); let (a, b) = (corners[j], corners[(j + 1) % k]); (a.0 + (b.0 - a.0) * f, a.1 + (b.1 - a.1) * f) };
        // Perimeter position of a node of the square grid, measured on its own ring.
        let place = |i: usize, j: usize| -> (f64, f64) { let (a, b) = (i as f64 * 2.0 / m as f64 - 1.0, j as f64 * 2.0 / m as f64 - 1.0); let r = a.abs().max(b.abs()); if r < 1e-12 { return (0.0, 0.0); } let (a, b) = (a / r, b / r); let u = if b <= -1.0 + 1e-9 { (a + 1.0) / 2.0 } else if a >= 1.0 - 1e-9 { 1.0 + (b + 1.0) / 2.0 } else if b >= 1.0 - 1e-9 { 2.0 + (1.0 - a) / 2.0 } else { 3.0 + (1.0 - b) / 2.0 }; ((u * m as f64) % around as f64, r) };
        let (open, close) = (tip(0.0), tip(1.0)); let (first, last) = if round { (0.3, 0.7) } else { (if open { 0.3 } else { 0.0 }, if close { 0.7 } else { 1.0 }) }; let bend = if q.profile == Profile::Sine { 2.0 } else { 1.0 };
        let depth = |f: f64| if round { (1.0 - (PI * f).cos()) / 2.0 } else { f }; let point = |t: f64, r: f64, s: f64| -> V3 { let (u, v) = outline(t); let (x, w, d) = q.plan_at(s); let (co, si) = q.turn; let (a, b) = (u * w / 2.0 * r, v * d / 2.0 * r); [x + a * co - b * si, q.y + a * si + b * co, o.z0 + o.h * s] };
        let mut find: HashMap<(usize, usize, usize), usize> = HashMap::new(); let mut mesh = Mesh::default(); let mut node = |i: usize, j: usize, k: usize, mesh: &mut Mesh| -> usize { *find.entry((i, j, k)).or_insert_with(|| { let (t, r) = place(i, j);
            mesh.v.push(if k == 0 { if round || open { point(t, 1.0, depth(first * r.powf(bend)).max(1e-9)) } else { point(t, r, 0.0) } } else if k == nz { if round || close { point(t, 1.0, depth(1.0 - (1.0 - last) * r.powf(bend)).min(1.0 - 1e-9)) } else { point(t, r, 1.0) } } else { point(t, 1.0, depth(first + (last - first) * k as f64 / nz as f64)) }); mesh.v.len() - 1 }) };
        let mut quad = |a: [(usize, usize, usize); 4], turn: bool, mesh: &mut Mesh| { let n = a.map(|a| node(a.0, a.1, a.2, mesh)); let l = |a: usize, b: usize| len(minus(mesh.v[a], mesh.v[b])); for t in if l(n[0], n[2]) <= l(n[1], n[3]) { [[n[0], n[1], n[2]], [n[0], n[2], n[3]]] } else { [[n[0], n[1], n[3]], [n[1], n[2], n[3]]] } { mesh.t.push(if turn { [t[0], t[2], t[1]] } else { t }); } };
        for i in 0..m { for j in 0..m { quad([(i, j, 0), (i + 1, j, 0), (i + 1, j + 1, 0), (i, j + 1, 0)], true, &mut mesh); quad([(i, j, nz), (i + 1, j, nz), (i + 1, j + 1, nz), (i, j + 1, nz)], false, &mut mesh); } }
        for i in 0..m { for k in 0..nz { quad([(i, 0, k), (i + 1, 0, k), (i + 1, 0, k + 1), (i, 0, k + 1)], false, &mut mesh); quad([(i, m, k), (i + 1, m, k), (i + 1, m, k + 1), (i, m, k + 1)], true, &mut mesh); quad([(0, i, k), (0, i + 1, k), (0, i + 1, k + 1), (0, i, k + 1)], true, &mut mesh); quad([(m, i, k), (m, i + 1, k), (m, i + 1, k + 1), (m, i, k + 1)], false, &mut mesh); } }
        if mesh.volume() < 0.0 { for t in &mut mesh.t { t.swap(1, 2); } }
        // Flat triangles cut the corners of a curved outline. A small stretch restores the volume.
        if corners.is_empty() || round || q.profile == Profile::Sine { let n = 400; let v: f64 = (0..n).map(|i| { let (_, w, d) = q.plan_at((i as f64 + 0.5) / n as f64); w * d * q.plan.share() }).sum::<f64>() * o.h / n as f64; let f = v / mesh.volume(); let mid = o.z0 + o.h / 2.0; for p in &mut mesh.v { let s = ((p[2] - o.z0) / o.h).clamp(0.0, 1.0); let x = q.plan_at(s).0; if round { let g = f.cbrt(); p[0] = x + (p[0] - x) * g; p[1] = q.y + (p[1] - q.y) * g; p[2] = mid + (p[2] - mid) * g; } else { let g = f.sqrt(); p[0] = x + (p[0] - x) * g; p[1] = q.y + (p[1] - q.y) * g; } } }
        mesh
    }
}

/// Points and weights on a triangle, as barycentric coordinates. Weights add up to 1.
fn rule(n: usize) -> Vec<([f64; 3], f64)> {
    match n { 1 => vec![([1.0 / 3.0; 3], 1.0)], 3 => (0..3).map(|i| { let mut b = [1.0 / 6.0; 3]; b[i] = 2.0 / 3.0; (b, 1.0 / 3.0) }).collect(),
        7 => { let s = 15f64.sqrt(); let mut o = vec![([1.0 / 3.0; 3], 0.225)]; for (a, w) in [((6.0 - s) / 21.0, (155.0 - s) / 1200.0), ((6.0 + s) / 21.0, (155.0 + s) / 1200.0)] { for i in 0..3 { let mut b = [a; 3]; b[i] = 1.0 - 2.0 * a; o.push((b, w)); } } o }
        n => { let g = gauss(n); let mut o = vec![]; for (a, u) in &g { for (b, v) in &g { let (x, y) = ((a + 1.0) / 2.0, (b + 1.0) / 2.0); o.push(([1.0 - x, x * (1.0 - y), x * y], u * v * x / 2.0)); } } o } }
}
/// Pairs of points on two triangles that share 1, 2 or 3 leading vertices, with weights that absorb the singularity. Weights add up to 1.
fn touching(shared: usize, n: usize) -> Vec<([f64; 3], [f64; 3], f64)> {
    let g: Vec<(f64, f64)> = gauss(n).into_iter().map(|(x, w)| ((x + 1.0) / 2.0, w / 2.0)).collect(); let mut o = vec![]; let bary = |x: (f64, f64)| [1.0 - x.0, x.0 - x.1, x.1];
    for (s, w0) in &g { for (a, w1) in &g { for (b, w2) in &g { for (d, w3) in &g { let (s, a, b, d) = (*s, *a, *b, *d); let w = w0 * w1 * w2 * w3 * 4.0 * s * s * s; let mut add = |x: (f64, f64), y: (f64, f64), j: f64| o.push((bary((s * x.0, s * x.1)), bary((s * y.0, s * y.1)), w * j));
        match shared {
            3 => { let j = a * a * b; let p = [((1.0, 1.0 - a + a * b), (1.0 - a * b * d, 1.0 - a)), ((1.0, a * (1.0 - b + b * d)), (1.0 - a * b, a * (1.0 - b))), ((1.0 - a * b * d, a * (1.0 - b * d)), (1.0, a * (1.0 - b)))]; for (x, y) in p { add(x, y, j); add(y, x, j); } }
            2 => { add((1.0, a * d), (1.0 - a * b, a * (1.0 - b)), a * a); let j = a * a * b; add((1.0, a), (1.0 - a * b * d, a * b * (1.0 - d)), j); add((1.0 - a * b, a * (1.0 - b)), (1.0, a * b * d), j); add((1.0 - a * b * d, a * b * (1.0 - d)), (1.0, a), j); add((1.0 - a * b * d, a * (1.0 - b * d)), (1.0, a * b), j); }
            _ => { add((1.0, a), (b, b * d), b); add((b, b * d), (1.0, a), b); } } } } } }
    o
}
struct Tri { p: [V3; 3], area: f64, n: V3, mid: V3, size: f64, body: usize }
impl Tri { fn at(&self, b: &[f64; 3]) -> V3 { std::array::from_fn(|d| self.p[0][d] * b[0] + self.p[1][d] * b[1] + self.p[2][d] * b[2]) } }
/// G and (1/R) dG/dR for exp(ikR)/(4πR).
fn green(k: c64, r: f64) -> (c64, c64) { let g = (I * k * r).exp() / (4.0 * PI * r); (g, g * (I * k * r - 1.0) / (r * r)) }
/// Integrals over a pair of triangles for the three edge functions on each, without edge lengths and signs.
fn pair(a: &Tri, b: &Tri, k: c64, pts: &mut dyn Iterator<Item = (V3, V3, f64)>) -> ([[c64; 3]; 3], [[c64; 3]; 3]) {
    let (mut l, mut m) = ([[ZERO; 3]; 3], [[ZERO; 3]; 3]); let k2 = (k * k).inv(); let same = std::ptr::eq(a, b);
    for (x, y, w) in pts { let d = minus(x, y); let r = len(d); let (g, s) = green(k, r); let (g, s) = (g * w, s * w); let (u, v): ([V3; 3], [V3; 3]) = (a.p.map(|p| minus(x, p)), b.p.map(|p| minus(y, p))); let charge = g * k2 * 4.0; for i in 0..3 { let ud = cross(u[i], d); for j in 0..3 { l[i][j] += g * dot(u[i], v[j]) - charge; if !same { m[i][j] += s * dot(ud, v[j]); } } } }
    let f = c(0.25); (l.map(|r| r.map(|v| I * v * f)), m.map(|r| r.map(|v| v * f)))
}
/// exp(ikr) by linear steps, accurate to a few parts in a million. Pictures need it hundreds of millions of times.
struct Phase { step: f64, v: Vec<c64> }
impl Phase { fn new(k: c64, reach: f64) -> Phase { let n = ((reach * k.norm() / 0.005).ceil() as usize).clamp(2, 200_000); let step = reach / n as f64; Phase { step, v: (0..n + 2).map(|i| (I * k * (i as f64 * step)).exp()).collect() } }
    #[inline] fn at(&self, r: f64) -> c64 { let u = r / self.step; let i = (u as usize).min(self.v.len() - 2); let t = u - i as f64; self.v[i] * (1.0 - t) + self.v[i + 1] * t } }
/// Currents and their sources at one point of a triangle, times the area they stand for.
struct Spot { at: V3, j: [c64; 3], m: [c64; 3], dj: c64, dm: c64 }
struct Surface { tris: Vec<Tri>, /** For each triangle its three edges: number and signed length. The edge lies opposite the vertex with the same index. */ edges: Vec<[(usize, f64); 3]>, count: usize }
impl Surface {
    fn new(meshes: &[Mesh]) -> Surface { let (mut tris, mut edges) = (vec![], vec![]); let mut find: HashMap<(usize, usize, usize), usize> = HashMap::new(); for (q, m) in meshes.iter().enumerate() { for t in &m.t { let p = t.map(|i| m.v[i]); let n = cross(minus(p[1], p[0]), minus(p[2], p[0])); let a = len(n); tris.push(Tri { p, area: a / 2.0, n: n.map(|v| v / a), mid: std::array::from_fn(|d| (p[0][d] + p[1][d] + p[2][d]) / 3.0), size: (0..3).map(|i| len(minus(p[i], p[(i + 1) % 3]))).fold(0.0, f64::max), body: q });
            edges.push(std::array::from_fn(|i| { let (a, b) = (t[(i + 1) % 3], t[(i + 2) % 3]); let next = find.len(); let e = *find.entry((q, a.min(b), a.max(b))).or_insert(next); (e, len(minus(m.v[a], m.v[b])) * if a < b { 1.0 } else { -1.0 }) })); } } Surface { count: find.len(), tris, edges } }
    /// A point that almost touches the surface moves a little away from it, on its own side. The sums cannot resolve the jump there, and the field on each side is smooth.
    fn aside(&self, r: V3, inside: Option<usize>) -> V3 {
        let mut o = r; let mut best = f64::MAX; for t in &self.tris { let d = minus(r, t.mid); let h = dot(d, t.n); let gap = 0.08 * t.size; if h.abs() > gap || dot(d, d) > t.size * t.size { continue; } let l = dot(d, d); if l < best { best = l; let to = if inside == Some(t.body) { -gap } else { gap }; o = std::array::from_fn(|i| r[i] + t.n[i] * (to - h)); } } o
    }
    /// The currents at the points of a rule, triangle by triangle.
    fn spots(&self, x: &[c64], rule: &[([f64; 3], f64)]) -> Vec<Spot> {
        self.tris.iter().zip(&self.edges).flat_map(|(t, ed)| rule.iter().map(move |(b, w)| { let y = t.at(b); let mut o = Spot { at: y, j: [ZERO; 3], m: [ZERO; 3], dj: ZERO, dm: ZERO }; for (i, (n, l)) in ed.iter().enumerate() { let u = minus(y, t.p[i]); let f = l * w / 2.0; for q in 0..3 { o.j[q] += x[*n] * (u[q] * f); o.m[q] += x[self.count + n] * (u[q] * f); } o.dj += x[*n] * (l * w); o.dm += x[self.count + n] * (l * w); } o })).collect()
    }
    /// Radiated E and H of the currents at a point, seen from a medium with permittivity e.
    fn field(&self, x: &[c64], e: c64, r: V3, only: Option<usize>, rules: &[Vec<([f64; 3], f64)>; 3], spots: &[Vec<Spot>; 2], phase: &Phase) -> [c64; 6] {
        let k = wave_sqrt(e); let ie = e.inv(); let mut o = [ZERO; 6]; for (nt, (t, ed)) in self.tris.iter().zip(&self.edges).enumerate() { if only.is_some_and(|b| b != t.body) { continue; } let far = len(minus(r, t.mid)) / t.size;
            if far > 3.0 { let v = usize::from(far <= 7.0); let m = rules[v].len(); for p in &spots[v][nt * m..(nt + 1) * m] { let d = minus(r, p.at); let r2 = dot(d, d); let l = r2.sqrt(); let g = phase.at(l) / (4.0 * PI * l); let s = g * (I * k * l - 1.0) / r2; let (a, b) = (s * p.dj * ie, s * p.dm * ie);
                for q in 0..3 { let (u, w) = ((q + 1) % 3, (q + 2) % 3); o[q] += I * (g * p.j[q] + a * d[q]) - s * (p.m[w] * d[u] - p.m[u] * d[w]); o[3 + q] += I * e * (g * p.m[q] + b * d[q]) + s * (p.j[w] * d[u] - p.j[u] * d[w]); } } continue; }
            let far = len(minus(r, t.mid)) / t.size; let (mut dj, mut dm) = (ZERO, ZERO); for (n, l) in ed { dj += x[*n] * (l / t.area); dm += x[self.count + n] * (l / t.area); }
            let mut put = |y: V3, w: f64, least: f64| { let d = minus(r, y); let (g, s) = green(k, len(d).max(least)); let (g, s) = (g * w, s * w); let (mut j, mut m) = ([ZERO; 3], [ZERO; 3]); for (i, (n, l)) in ed.iter().enumerate() { let u = minus(y, t.p[i]); let f = l / (2.0 * t.area); for q in 0..3 { j[q] += x[*n] * (u[q] * f); m[q] += x[self.count + n] * (u[q] * f); } }
                for q in 0..3 { let (a, b) = ((q + 1) % 3, (q + 2) % 3); let cm = m[b] * d[a] - m[a] * d[b]; let cj = j[b] * d[a] - j[a] * d[b]; o[q] += I * (g * j[q] + s * d[q] * dj / e) - s * cm; o[3 + q] += I * e * (g * m[q] + s * d[q] * dm / e) + s * cj; } };
            if far > 1.5 { for (b, w) in &rules[2] { put(t.at(b), w * t.area, 0.0); } continue; }
            // Close by, the triangle is divided until every part is far away for its size.
            let mut parts = vec![(t.p, 0)]; while let Some((p, depth)) = parts.pop() { let mid: V3 = std::array::from_fn(|d| (p[0][d] + p[1][d] + p[2][d]) / 3.0); let size = t.size / (1 << depth) as f64; if depth < 5 && len(minus(r, mid)) < 1.3 * size { let h = |a: usize, b: usize| -> V3 { std::array::from_fn(|d| (p[a][d] + p[b][d]) / 2.0) }; let (u, v, w) = (h(0, 1), h(1, 2), h(2, 0)); for q in [[p[0], u, w], [u, p[1], v], [w, v, p[2]], [u, v, w]] { parts.push((q, depth + 1)); } continue; }
                let area = t.area / (1 << (2 * depth)) as f64; for (b, w) in &rules[2] { put(std::array::from_fn(|d| p[0][d] * b[0] + p[1][d] * b[1] + p[2][d] * b[2]), w * area, 0.3 * size); } } } o
    }
}
pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let eb = uniform_surroundings(sc)?; let list: Vec<&Object> = sc.objects.iter().filter(|o| o.shape.wt.max(o.shape.wb) > 0.0 && (o.shape.eps - eb).norm() > 1e-9).collect(); if list.is_empty() { return Err("Add at least one shape.".into()); } let mut notes = vec![];
    let bounds = |o: &Object| -> [(f64, f64); 3] { let mut b = [(f64::MAX, f64::MIN), (f64::MAX, f64::MIN), (o.z0, o.z0 + o.h)]; for i in 0..=20 { let (x, w, d) = o.shape.plan_at(i as f64 / 20.0); let r = o.shape.reach(w, d); b[0] = (b[0].0.min(x - r.0), b[0].1.max(x + r.0)); b[1] = (b[1].0.min(o.shape.y - r.1), b[1].1.max(o.shape.y + r.1)); } b }; let boxes: Vec<_> = list.iter().map(|o| bounds(o)).collect();
    for i in 0..list.len() { for j in 0..i { if (0..3).all(|d| boxes[i][d].0 < boxes[j][d].1 + 1e-6 && boxes[j][d].0 < boxes[i][d].1 + 1e-6) { return Err("Shapes must not touch or contain each other for this method. Leave a gap between them.".into()); } } }
    let sizes = |h: f64| -> Vec<(usize, usize)> { list.iter().zip(&boxes).map(|(o, b)| { let (x, y) = (b[0].1 - b[0].0, b[1].1 - b[1].0); let side = if o.shape.plan == Plan::Ellipse { PI * (x + y) / 8.0 } else { (x + y) / 2.0 }; let m = ((side / h / 2.0).round() as usize).max(1) * 2; (m, ((o.h * if o.shape.profile == Profile::Ellipse { 0.8 } else { 1.0 } / h).round() as usize).max(1)) }).collect() };
    let total = |h: f64| sizes(h).iter().map(|(m, n)| 4 * m * m + 8 * m * n).sum::<usize>(); let cap = 720; let mut h = 2.0 * PI / (sc.max_index().min(5.0) * set.resolution.max(4.0) * 0.6); let mut least = h; while total(least) < 190 { least *= 0.93; } h = least; let h0 = h; while total(h) > cap { h *= 1.04; } if h > h0 { notes.push(format!("The triangles were enlarged to about {:.0} nm to limit memory and time.", h / sc.k0)); }
    let meshes: Vec<Mesh> = list.iter().zip(sizes(h)).map(|(o, (m, n))| Mesh::shape(o, m, n)).collect(); let s = Surface::new(&meshes); let (nt, ne) = (s.tris.len(), s.count); let corner: Vec<[(usize, usize); 3]> = meshes.iter().enumerate().flat_map(|(q, m)| m.t.iter().map(move |t| t.map(|i| (q, i)))).collect();
    let rules = [rule(3), rule(7), rule(5)]; let views = [rule(1), rule(3), rule(7)]; let near: Vec<_> = (1..=3).map(|k| touching(k, if k == 1 { 3 } else { 4 })).collect(); let mut a: CMat = Mat::zeros(2 * ne, 2 * ne);
    for i in 0..nt { for j in i..nt { let (p, q) = (&s.tris[i], &s.tris[j]); let mut media = vec![c(eb)]; if p.body == q.body { media.push(list[p.body].shape.eps); } let same: Vec<(usize, usize)> = (0..3).flat_map(|a| (0..3).map(move |b| (a, b))).filter(|(a, b)| corner[i][*a] == corner[j][*b]).collect();
        for e in media { let k = wave_sqrt(e); let (l, m) = if same.is_empty() { let d = len(minus(p.mid, q.mid)) / p.size.max(q.size); let r = &rules[if d > 3.0 { 0 } else if d > 1.4 { 1 } else { 2 }]; let y: Vec<(V3, f64)> = r.iter().map(|(b, w)| (q.at(b), *w)).collect(); pair(p, q, k, &mut r.iter().flat_map(|(b, w)| { let x = p.at(b); y.iter().map(move |(y, v)| (x, *y, w * v)) })) }
            else { // Shared vertices come first, in the same order on both triangles.
                let order = |side: usize| -> [usize; 3] { let mut o: Vec<usize> = same.iter().map(|s| if side == 0 { s.0 } else { s.1 }).collect(); for v in 0..3 { if !o.contains(&v) { o.push(v); } } [o[0], o[1], o[2]] }; let (u, v) = (order(0), order(1)); let turn = |t: &Tri, o: [usize; 3], b: &[f64; 3]| { let mut c0 = [0.0; 3]; for d in 0..3 { c0[o[d]] = b[d]; } t.at(&c0) }; pair(p, q, k, &mut near[same.len() - 1].iter().map(|(x, y, w)| (turn(p, u, x), turn(q, v, y), *w))) };
            for x in 0..3 { for y in 0..3 { let ((r, lr), (t, lt)) = (s.edges[i][x], s.edges[j][y]); let f = lr * lt; let (l, m) = (l[x][y] * f, m[x][y] * f); let mut put = |r: usize, t: usize| { a[(r, t)] += l; a[(ne + r, ne + t)] += l * e; a[(r, ne + t)] -= m; a[(ne + r, t)] += m; }; put(r, t); if i != j { put(t, r); } } } } } }
    let inc = Wave::incident(sc, &flat(sc)); let mut b = vec![ZERO; 2 * ne]; for (t, ed) in s.tris.iter().zip(&s.edges) { for (q, w) in &rules[1] { let r = t.at(q); let l = inc.level(r[2], sc.sup); let ph = inc.phase(r[0], r[1]) * *w; for (i, (n, f)) in ed.iter().enumerate() { let u = minus(r, t.p[i]); for d in 0..3 { b[*n] -= l[d] * ph * (u[d] * f / 2.0); b[ne + n] -= l[3 + d] * ph * (u[d] * f / 2.0); } } } }
    let x = to_vec(&a.partial_piv_lu().solve(&col(&b))); if x.iter().any(|v| !v.re.is_finite()) { return Err("The calculation became numerically unstable.".into()); }
    let mut cur = Currents::default(); for (t, ed) in s.tris.iter().zip(&s.edges) { for (q, w) in &rules[1] { let r = t.at(q); let l = inc.level(r[2], sc.sup); let ph = inc.phase(r[0], r[1]); let (mut j, mut m) = ([ZERO; 3], [ZERO; 3]); for (i, (n, f)) in ed.iter().enumerate() { let u = minus(r, t.p[i]); for d in 0..3 { j[d] += x[*n] * (u[d] * f / 2.0 * w); m[d] += x[ne + n] * (u[d] * f / 2.0 * w); } }
        for d in 0..3 { cur.extinction += ((l[d] * ph).conj() * j[d]).re + ((l[3 + d] * ph).conj() * m[d]).re; let (a, b) = ((d + 1) % 3, (d + 2) % 3); let jn = j[a].conj() * t.n[b] - j[b].conj() * t.n[a]; cur.absorption += (jn * m[d]).re / (t.area * w); } cur.add(r, sc.sup, j.map(|v| I * v)); cur.add_magnetic(r, sc.sup, m.map(|v| -I * v)); } }
    let mut o = finish(sc, &cur, 2 * ne); o.notes.extend(notes); o.notes.push(format!("{nt} triangles."));
    let fill = |tp: &mut Tap| { let spots = [s.spots(&x, &views[0]), s.spots(&x, &views[1])]; let size = |b: &[(f64, f64); 3]| b.iter().map(|b| (b.1 - b.0).powi(2)).sum::<f64>().sqrt(); let all: [(f64, f64); 3] = std::array::from_fn(|d| { let own = [&tp.x, &tp.y, &tp.z][d]; own.iter().map(|v| (*v, *v)).chain(boxes.iter().map(|b| b[d])).fold((f64::MAX, f64::MIN), |a, b| (a.0.min(b.0), a.1.max(b.1))) });
        let outer = Phase::new(c(eb).sqrt(), size(&all)); let inner: Vec<Phase> = list.iter().zip(&boxes).map(|(o, b)| Phase::new(wave_sqrt(o.shape.eps), 1.05 * size(b))).collect(); for z in &tp.z { let l = inc.level(*z, sc.sup); for y in &tp.y { for x0 in &tp.x { let r = [*x0, *y, *z]; let inside = list.iter().position(|o| { let s = (z - o.z0) / o.h; (0.0..=1.0).contains(&s) && o.shape.gauge(*x0, *y, s) < 1.0 }); let r = s.aside(r, inside); tp.out.push(match inside { Some(q) => s.field(&x, list[q].shape.eps, r, Some(q), &views, &spots, &inner[q]).map(|v| -v), None => { let p = inc.phase(*x0, *y); let v = s.field(&x, sc.sup, r, None, &views, &spots, &outer); std::array::from_fn(|d| v[d] + l[d] * p) } }); } } } };
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, fill)); } if let Some(t) = tap { fill(t); } Ok(o)
}
#[cfg(test)]
mod tests {
    use super::*;
    /// Smooth integrands must not depend on how the pair of triangles is cut up.
    #[test]
    fn singular_rules_integrate_smooth_functions() { let g = rule(8); let f = |x: &[f64; 3], y: &[f64; 3]| (x[0] - 0.3 * y[1] + 0.2).powi(3) * (1.0 + y[2] * x[1]); let all: f64 = g.iter().map(|(x, u)| g.iter().map(|(y, v)| f(x, y) * u * v).sum::<f64>()).sum(); for k in 1..=3 { let s: f64 = touching(k, 7).iter().map(|(x, y, w)| f(x, y) * w).sum(); assert!((s - all).abs() < 1e-10, "{k}: {s} {all}"); } }
}
