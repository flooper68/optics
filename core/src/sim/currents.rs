//! Method `spread` for a curl: currents that changing magnetic fields drive in a material at rest. The magnets are formulas, and the grid holds only the answer of the material.
//!
//! The unknown `a` is the line integral of the vector potential along each edge, and `f` is the current through the area around it. One step solves (c · M + K) a = b.
//! M is how well the edges conduct, and K is the curl of the curl. Nothing holds a current in empty space, so b and f = K a live in the material alone. Two things make a step quick:
//!
//! - **Empty space is turned around exactly.** Currents that close in themselves have a potential without divergence. For it, K is three separate sums of slopes, and each of them
//!   falls apart along the three axes ([`Space`]). No grid of the box is ever walked through while a step is solved.
//! - **Every guess is a closed current.** A small set of equations on the nodes of the material takes out whatever would pile up charge ([`Closed`]).
//!
//! What is left settles in about ten rounds, on any grid.
use super::{clock::March, coil::Coil, equation::*, fields::*, magnet, mesh::Mesh, pieces::Pieces, problem::*, record::Energy, Stepper};
use num_complex::Complex64 as C;
use faer::{prelude::*, sparse::{linalg::solvers::Llt, SparseColMat, Triplet}, Side as Half};

/// One axis: the patterns of a value on edges along it, and of one on its nodes, with the slope that belongs to each. Only the places from `from` on are kept, `len` of them.
struct Axis { edges: Patterns, nodes: Patterns }
struct Patterns { count: usize, slopes: Vec<f64>, /** Place by pattern. */ rows: Vec<f64>, /** Pattern by place. */ turned: Vec<f64>, from: usize, len: usize }
impl Patterns {
    /// Patterns of a symmetric matrix with three diagonals, scaled by `scale`.
    fn new(main: &[f64], off: &[f64], scale: &[f64]) -> Result<Patterns, String> {
        let n = main.len(); let m = Mat::<f64>::from_fn(n, n, |i, j| if i == j { main[i] } else if i + 1 == j { off[i] } else if j + 1 == i { off[j] } else { 0.0 }); let e = m.self_adjoint_eigen(Half::Lower).map_err(|e| format!("The eigenvalue solver did not converge ({e:?})."))?;
        let mut p = Patterns { count: n, slopes: (0..n).map(|k| e.S().column_vector()[k].max(0.0)).collect(), rows: (0..n * n).map(|i| scale[i / n] * e.U()[(i / n, i % n)]).collect(), turned: vec![], from: 0, len: n }; p.keep(0, n); Ok(p)
    }
    fn keep(&mut self, from: usize, len: usize) { let n = self.count; self.rows = self.rows[(from - self.from) * n..(from - self.from + len) * n].to_vec(); self.turned = (0..n * len).map(|i| self.rows[(i % len) * n + i / len]).collect(); self.from = from; self.len = len; }
    fn part(&self, from: usize, len: usize) -> Patterns { let mut p = Patterns { count: self.count, slopes: self.slopes.clone(), rows: self.rows.clone(), turned: vec![], from: self.from, len: self.len }; p.keep(from, len); p }
}
impl Axis {
    fn new(m: &Mesh, a: usize) -> Result<Axis, String> {
        let cells = m.at[a].len() - 1; if cells < 3 { return Err("The box needs at least three cells along each axis.".into()); } let h: Vec<f64> = (0..cells).map(|i| m.size(a, i)).collect(); let d: Vec<f64> = (0..=cells).map(|i| m.dual(a, i)).collect();
        // The value on a side of the box is 0, so the nodes count from 1 to cells − 1.
        let nodes = Patterns::new(&(1..cells).map(|i| (1.0 / h[i - 1] + 1.0 / h[i]) / d[i]).collect::<Vec<_>>(), &(1..cells - 1).map(|i| -1.0 / h[i] / (d[i] * d[i + 1]).sqrt()).collect::<Vec<_>>(), &(1..cells).map(|i| 1.0 / d[i].sqrt()).collect::<Vec<_>>())?;
        let edges = Patterns::new(&(0..cells).map(|i| (if i > 0 { 1.0 / d[i] } else { 0.0 } + if i + 1 < cells { 1.0 / d[i + 1] } else { 0.0 }) / h[i]).collect::<Vec<_>>(), &(0..cells - 1).map(|i| -1.0 / d[i + 1] / (h[i] * h[i + 1]).sqrt()).collect::<Vec<_>>(), &h.iter().map(|h| h.sqrt()).collect::<Vec<_>>())?; Ok(Axis { edges, nodes })
    }
}
/// Takes the first axis of a block of numbers through a table and puts it last.
fn through(x: &[f64], table: &[f64], from: usize, to: usize, out: &mut Vec<f64>) {
    let rest = x.len() / from; out.clear(); out.resize(rest * to, 0.0);
    for (i, row) in table.chunks_exact(to).enumerate().take(from) { let x = &x[i * rest..(i + 1) * rest]; for (v, o) in x.iter().zip(out.chunks_exact_mut(to)) { if *v != 0.0 { for (o, r) in o.iter_mut().zip(row) { *o += v * r; } } } }
}
/// From the currents in the material to the potential that they make in a box of empty space.
struct Space { /** For each direction of a current: patterns of the axes z, y, x at the places of the material. */ near: [[Patterns; 3]; 3], pass: f64 }
impl Space {
    fn make(&self, c: usize, f: &[f64], whole: Option<&[Patterns; 3]>) -> Vec<f64> {
        let n = &self.near[c]; let (mut a, mut b) = (vec![], vec![]); through(f, &n[0].rows, n[0].len, n[0].count, &mut a); through(&a, &n[1].rows, n[1].len, n[1].count, &mut b); through(&b, &n[2].rows, n[2].len, n[2].count, &mut a);
        let mut k = 0; for z in &n[0].slopes { for y in &n[1].slopes { for x in &n[2].slopes { a[k] /= self.pass * (x + y + z); k += 1; } } }
        let o = whole.unwrap_or(n); through(&a, &o[0].turned, o[0].count, o[0].len, &mut b); through(&b, &o[1].turned, o[1].count, o[1].len, &mut a); through(&a, &o[2].turned, o[2].count, o[2].len, &mut b); b
    }
}
/// The small equations that keep currents closed: no charge may pile up on a node of the material.
pub(super) struct Closed { /** Node at the start and at the end of each edge. */ ends: Vec<[usize; 2]>, count: usize, solve: Llt<usize, f64> }
impl Closed {
    pub fn new(ends: Vec<[usize; 2]>, count: usize, holds: &[f64]) -> Result<Closed, String> {
        // One node of every separate piece is held, because only differences count.
        let mut piece: Vec<usize> = (0..count).collect(); fn top(p: &mut [usize], mut i: usize) -> usize { while p[i] != i { p[i] = p[p[i]]; i = p[i]; } i } for e in &ends { let (a, b) = (top(&mut piece, e[0]), top(&mut piece, e[1])); piece[a] = b; }
        let mut t = vec![]; let mut own = vec![0.0; count]; for (e, h) in ends.iter().zip(holds) { own[e[0]] += h; own[e[1]] += h; t.push(Triplet::new(e[0].max(e[1]), e[0].min(e[1]), -h)); } for i in 0..count { t.push(Triplet::new(i, i, own[i] * if piece[i] == i { 2.0 } else { 1.0 })); }
        let m = SparseColMat::<usize, f64>::try_new_from_triplets(count, count, &t).map_err(|e| format!("Equations of the material: {e:?}"))?; Ok(Closed { ends, count, solve: m.sp_cholesky(Half::Lower).map_err(|e| format!("Equations of the material: {e:?}"))? })
    }
    /// The closed current that is closest to `c · holds · r`.
    pub fn part(&self, c: f64, holds: &[f64], r: &[f64]) -> Vec<f64> { let mut b = Col::<f64>::zeros(self.count); for ((e, h), r) in self.ends.iter().zip(holds).zip(r) { b[e[0]] -= h * r; b[e[1]] += h * r; } self.solve.solve_in_place(b.as_mut()); self.ends.iter().zip(holds).zip(r).map(|((e, h), r)| c * h * (r - b[e[1]] + b[e[0]])).collect() }
}

/// An edge in the material: its direction on the grid, its number and its length there.
///
/// The current does not run on the grid itself. Every node stands for the material around it, and at a surface that is only on one side. So the nodes are moved into their material, and the current runs
/// from one to the next: by `step`, through `at`. All loops close, and so the work of the magnets is the heat, and a potential without a field does nothing.
/// `links` says how the potential on the grid is read there: direction, place in the block of that direction, weight.
struct Edge { along: usize, id: usize, long: f64, at: [f64; 3], step: [f64; 3], links: Vec<(usize, usize, f64)> }
pub struct Currents { p: Problem, f: Fields, edges: Vec<Edge>, holds: Vec<f64>, blocks: [usize; 3], space: Space, whole: [[Patterns; 3]; 3], closed: Closed, dt: f64, now: f64, /** Potential of the magnets along each edge, and their field across it. */ drive: Vec<f64>, across: Vec<[f64; 3]>, /** Fields of the magnets that do not move, at full strength. */ calm: Vec<Option<Vec<([f64; 3], [f64; 3])>>>, old: Vec<f64>, flow: Vec<f64>, before: Vec<f64>, given: f64, heat: f64, /** Rounds that the equations took so far. */ pub rounds: usize, threads: bool, /** The last currents of [`Currents::tone`], and what the equations make of them. All belong to one frequency. */ known: Vec<(Vec<C>, Vec<C>)> }
impl Currents {
    pub fn new(p: &Problem, eq: &Equation) -> Result<Currents, String> {
        if !eq.quiet() { return Err("The method “spread” needs an equation with a slope, or the one for currents.".into()); } p.only(&["fill", "magnets", "step", "duration", "energy", "scan"])?;
        if p.space.sides.is_some_and(|s| s.iter().any(|s| *s != Side::Metal)) { return Err("The box of this equation ends in ideal metal. Make it larger instead of open.".into()); } for m in &p.magnets { m.check()?; } if p.fill.iter().any(|s| !(s.hold >= 0.0)) { return Err("A conductivity is negative.".into()); }
        let mut f = Fields::new(p, eq)?; let m = f.mesh.clone(); let n = f.n; let hold = |r: [f64; 3]| p.fill.iter().rfind(|s| s.shape.holds(r, 0.0)).map_or(0.0, |s| s.hold);
        // Each edge conducts as the material in the bar around it.
        let side = |b: usize, k: usize| (if k == 0 { m.at[b][0] } else { m.middle(b, k - 1) }, if k + 1 == n[b] { m.at[b][k] } else { m.middle(b, k) });
        let pieces = Pieces::new(p, &std::array::from_fn(|b| (0..n[b]).map(|k| side(b, k).0).chain([m.at[b][n[b] - 1]]).collect()))?;
        let (mut edges, mut holds) = (vec![], vec![]); let mut ends = vec![]; let mut names = std::collections::HashMap::new(); let mut range = [[[usize::MAX, 0]; 3]; 3];
        for c in 0..3 { let (u, v) = ((c + 1) % 3, (c + 2) % 3); for j in 0..n[v] { for i in 0..n[u] {
            let (mut lo, mut hi) = ([0.0; 3], [0.0; 3]); (lo[u], hi[u]) = side(u, i); (lo[v], hi[v]) = side(v, j);
            let shut = |k: usize| pieces.as_ref().is_some_and(|s| { let mut q = [0; 3]; q[c] = k; q[u] = i; q[v] = j; let mut next = q; next[c] += 1; !s.joined(q, next) });
            for (k, bar) in p.line(c, &m.at[c], lo, hi, &shut).into_iter().enumerate() { let Some((sum, middle)) = bar else { continue }; let mut q = [0; 3]; q[c] = k; q[u] = i; q[v] = j; let id = f.id(q);
            if (0..3).any(|b| if b == c { q[b] == 0 || q[b] + 2 == n[b] } else { q[b] == 0 || q[b] + 1 == n[b] }) { return Err("The material must keep a free cell of distance to the sides of the box.".into()); }
            let long = m.size(c, q[c]); let area: f64 = (0..3).filter(|b| *b != c).map(|b| hi[b] - lo[b]).product();
            let count = names.len(); let a = *names.entry(id).or_insert(count); let count = names.len(); let b = *names.entry(id + f.step(c)).or_insert(count); ends.push([a, b]); edges.push(Edge { along: c, id, long, at: middle, step: [0.0; 3], links: vec![] }); holds.push(sum * area / long); } } } }
        if edges.is_empty() { return Err("There is no material that conducts.".into()); } if (0..3).any(|c| edges.iter().all(|e| e.along != c)) { return Err("The material is thinner than the grid. Use smaller cells.".into()); }
        // Where the nodes stand. A sum over the middles of cells misses h²/24 times the change of the slope from one end to the other, for cells of length h. The last node makes up for it when it moves on towards the surface
        // by h²/24w, where w is how much material is around it. Inside, cells of unequal length need two thirds of the way from the plane of the grid to the middle of the material around the node.
        // Along an axis with only one node in the material, as across a thin plate, both ends cancel and the node stands in the middle. Currents that turn over within the thickness of such a plate are not seen: they need at least four cells across.
        // A node with no material around it takes the middle of its bars.
        let place = |id: usize| [id % n[0], id / n[0] % n[1], id / (n[0] * n[1])]; let around: std::collections::HashMap<usize, [f64; 3]> = names.keys().filter_map(|id| { let q = place(*id); match &pieces { Some(s) => s.middle(q), None => { let s: [(f64, f64); 3] = std::array::from_fn(|b| side(b, q[b])); p.middle(s.map(|s| s.0), s.map(|s| s.1)) } }.map(|v| (*id, v)) }).collect();
        let mut nodes = vec![None; names.len()]; for (id, v) in &around { let q = place(*id); nodes[names[id]] = Some(std::array::from_fn(|b| { let go = |up: bool| { let mut o = q; if up { o[b] += 1; } else { o[b] -= 1; } around.contains_key(&f.id(o)) && pieces.as_ref().is_none_or(|s| s.joined(q, o)) }; let at = m.at[b][q[b]];
            match (go(false), go(true)) { (true, true) => at + (v[b] - at) * 2.0 / 3.0, (false, false) => v[b], (below, _) => { let (lo, hi) = side(b, q[b]); let (w, h, way) = if below { (2.0 * (v[b] - lo), m.size(b, q[b] - 1), 1.0) } else { (2.0 * (hi - v[b]), m.size(b, q[b]), -1.0) }; v[b] + way * (h * h / 24.0 / w).min(w / 2.0) } } })); }
        let mut mean = vec![([0.0; 3], 0.0); names.len()]; for (e, ends) in edges.iter().zip(&ends) { for k in ends { for b in 0..3 { mean[*k].0[b] += e.at[b]; } mean[*k].1 += 1.0; } } let nodes: Vec<[f64; 3]> = nodes.into_iter().zip(mean).map(|(v, (s, count))| v.unwrap_or(s.map(|s| s / count))).collect();
        let mut reads: Vec<Vec<(usize, [usize; 3], f64)>> = vec![]; for (e, [a, b]) in edges.iter_mut().zip(&ends) { let (a, b) = (nodes[*a], nodes[*b]); e.at = std::array::from_fn(|k| (a[k] + b[k]) / 2.0); e.step = std::array::from_fn(|k| b[k] - a[k]);
            let cell: [usize; 3] = std::array::from_fn(|b| m.cell(b, e.at[b])); let up: [f64; 3] = std::array::from_fn(|b| { let u = (e.at[b] - m.at[b][cell[b]]) / m.size(b, cell[b]); if u < 1e-9 { 0.0 } else if u > 1.0 - 1e-9 { 1.0 } else { u } }); let mut own = vec![];
            for c in 0..3 { let share = e.step[c] / m.size(c, cell[c]); if share.abs() < 1e-9 { continue; } let (u, v) = ((c + 1) % 3, (c + 2) % 3); for (i, x) in [(0, 1.0 - up[u]), (1, up[u])] { for (j, y) in [(0, 1.0 - up[v]), (1, up[v])] { if x * y > 0.0 { let mut q = cell; q[u] += i; q[v] += j; for b in 0..3 { range[c][b] = [range[c][b][0].min(q[b]), range[c][b][1].max(q[b])]; } own.push((c, q, share * x * y)); } } } } reads.push(own); }
        // In a plate with one node across, nothing flows across it. Its block then holds one empty place.
        for r in &mut range { if r[0][0] == usize::MAX { *r = [[1, 1]; 3]; } }
        let axes = [Axis::new(&m, 0)?, Axis::new(&m, 1)?, Axis::new(&m, 2)?]; let of = |c: usize, b: usize| if b == c { &axes[b].edges } else { &axes[b].nodes }; let shift = |c: usize, b: usize| (b != c) as usize;
        let near = std::array::from_fn(|c| [2, 1, 0].map(|b: usize| of(c, b).part(range[c][b][0] - shift(c, b), range[c][b][1] - range[c][b][0] + 1))); let whole = std::array::from_fn(|c| [2, 1, 0].map(|b: usize| { let w = of(c, b); w.part(0, w.len) }));
        let wide = |c: usize, b: usize| range[c][b][1] - range[c][b][0] + 1; for (e, own) in edges.iter_mut().zip(reads) { e.links = own.into_iter().map(|(c, q, w)| { let k = |b: usize| q[b] - range[c][b][0]; (c, (k(2) * wide(c, 1) + k(1)) * wide(c, 0) + k(0), w) }).collect(); }
        let blocks = std::array::from_fn(|c| (0..3).map(|b| wide(c, b)).product()); let count = names.len(); let closed = Closed::new(ends, count, &holds)?;
        f.live = std::array::from_fn(|_| vec![false; n[0] * n[1] * n[2]]); for e in &edges { f.live[e.along][e.id] = true; } f.holds = (0..n[0] * n[1] * n[2]).map(|i| { let q = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; if (0..3).any(|a| q[a] + 1 == n[a]) { 0.0 } else { hold(std::array::from_fn(|a| m.middle(a, q[a]))) as f32 } }).collect(); f.magnets = p.magnets.clone(); f.fill = p.fill.clone(); if pieces.is_some() { f.seats = std::array::from_fn(|_| vec![[0.0; 3]; n[0] * n[1] * n[2]]); for e in &edges { f.seats[e.along][e.id] = e.at.map(|v| v as f32); } }
        let zero = vec![0.0; edges.len()]; let threads = blocks.iter().sum::<usize>() > 12_000 && std::thread::available_parallelism().is_ok_and(|v| v.get() > 2);
        let mut s = Currents { p: p.clone(), f, holds, blocks, space: Space { near, pass: eq.pass }, whole, closed, dt: p.step, now: 0.0, drive: vec![], across: vec![], calm: vec![], old: zero.clone(), flow: zero.clone(), before: zero, given: 0.0, heat: 0.0, rounds: 0, threads, known: vec![], edges }; s.calm = p.magnets.iter().map(|m| m.still().then(|| s.each(|e| m.shape(e.at, 0.0)))).collect(); (s.drive, s.across) = s.magnets(0.0); Ok(s)
    }
    /// Asks something of every edge, on several threads if there are many.
    fn each<T: Send>(&self, f: impl Fn(&Edge) -> T + Sync) -> Vec<T> { if !self.threads { return self.edges.iter().map(f).collect(); } let f = &f; std::thread::scope(|s| { let all: Vec<_> = self.edges.chunks(self.edges.len().div_ceil(4)).map(|c| s.spawn(move || c.iter().map(f).collect::<Vec<T>>())).collect(); all.into_iter().flat_map(|h| h.join().unwrap()).collect() }) }
    fn magnets(&self, now: f64) -> (Vec<f64>, Vec<[f64; 3]>) {
        let (mut a, mut b) = (vec![0.0; self.edges.len()], vec![[0.0; 3]; self.edges.len()]);
        for (m, calm) in self.p.magnets.iter().zip(&self.calm) { let s = m.strength(now); let moved; let all = if let Some(c) = calm { c } else { moved = self.each(|e| m.shape(e.at, now)); &moved }; for (i, (e, (p, q))) in self.edges.iter().zip(all).enumerate() { a[i] += s * (0..3).map(|k| p[k] * e.step[k]).sum::<f64>(); for k in 0..3 { b[i][k] += s * q[k]; } } } (a, b)
    }
    fn blocks(&self, f: &[f64]) -> [Vec<f64>; 3] { let mut b = self.blocks.map(|n| vec![0.0; n]); for (e, v) in self.edges.iter().zip(f) { for (c, k, w) in &e.links { b[*c][*k] += w * v; } } b }
    /// Potential that closed currents make along the edges of the material.
    fn answer(&self, f: &[f64]) -> Vec<f64> {
        let b = self.blocks(f); let a: [Vec<f64>; 3] = if self.threads { std::thread::scope(|s| std::array::from_fn::<_, 3, _>(|c| { let b = &b; s.spawn(move || self.space.make(c, &b[c], None)) }).map(|h| h.join().unwrap())) } else { std::array::from_fn(|c| self.space.make(c, &b[c], None)) }; self.edges.iter().map(|e| e.links.iter().map(|(c, k, w)| w * a[*c][*k]).sum()).collect()
    }
    /// Finds the closed current f with f / (c · M) + answer(f) = b / (c · M), up to a gradient. `f` brings a first guess.
    ///
    /// A gradient drives no closed current, but it can be large. Multiplied with the rounding errors of the closed currents it would keep the rounds from settling, so it is taken out each time.
    fn solve(&mut self, c: f64, b: &[f64], f: &mut [f64], sharp: f64) -> Result<(), String> {
        let sum = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(a, b)| a * b).sum::<f64>(); let ch: Vec<f64> = self.holds.iter().map(|h| h * c).collect(); let per = |z: &[f64]| z.iter().zip(&ch).map(|(z, h)| z / h).collect::<Vec<f64>>(); let start = self.closed.part(c, &self.holds, &per(b)); let want = per(&start); let scale = sum(&start, &want); if scale == 0.0 { f.fill(0.0); return Ok(()); }
        let wrong = || Err("The equations of the currents are not positive.".to_string()); if !(scale > 0.0) { return wrong(); }
        f.copy_from_slice(&self.closed.part(c, &self.holds, &per(f))); let a = self.answer(f); let mut r: Vec<f64> = (0..f.len()).map(|i| want[i] - f[i] / ch[i] - a[i]).collect(); let mut z = self.closed.part(c, &self.holds, &r); r = per(&z); let mut rz = sum(&r, &z); let mut d = z.clone();
        for _ in 0..500 { if rz <= sharp * sharp * scale { return Ok(()); } self.rounds += 1; let a = self.answer(&d); let ad: Vec<f64> = (0..d.len()).map(|i| d[i] / ch[i] + a[i]).collect(); let bend = sum(&d, &ad); if !(bend > 0.0) { return wrong(); } let t = rz / bend; for i in 0..d.len() { f[i] += t * d[i]; r[i] -= t * ad[i]; } z = self.closed.part(c, &self.holds, &r); r = per(&z); let new = sum(&r, &z); let turn = new / rz; rz = new; for i in 0..d.len() { d[i] = z[i] + turn * d[i]; } } Err("The equations did not settle.".into())
    }
}
impl Currents {
    /// Whether the winding of a coil lies in the material, as the cells show it. Beside a round body, the middle of a bar can lie a little outside, and then it does not count.
    pub(super) fn meets(&self, c: &Coil) -> bool { let slack = 1e-9 * c.outer; self.edges.iter().any(|e| { let r = (e.at[0] - c.center[0]).hypot(e.at[1] - c.center[1]); r > c.inner + slack && r < c.outer - slack && (e.at[2] - c.center[2]).abs() < c.length / 2.0 - slack && self.p.fill.iter().rfind(|s| s.shape.holds(e.at, slack)).is_some_and(|s| s.hold > 0.0) }) }
    /// Push and heat, from the currents that run now.
    fn feel(&mut self) {
        let (mut force, mut torque, mut heat) = ([0.0; 3], [0.0; 3], 0.0); for (((e, f), h), field) in self.edges.iter().zip(&self.flow).zip(&self.holds).zip(&self.across) { let push = magnet::cross(e.step.map(|s| s * f), *field); let turn = magnet::cross(e.at, push); for i in 0..3 { force[i] += push[i]; torque[i] += turn[i]; } heat += f * f / h; }
        self.f.force = force; self.f.torque = torque; self.f.heat = heat;
    }
    /// The settled currents of one frequency for one ampere in a coil, and what they add to its impedance.
    ///
    /// Conjugate gradients for a symmetric complex matrix. The square of the currents that the coil drives at first is positive, so they do not stop early.
    /// In a scan, neighbouring places have similar currents. So each place starts from the best mixture of the last ones, for which nothing has to be calculated anew.
    pub(super) fn tone(&mut self, omega: f64, coil: &Coil) -> Result<(Vec<C>, C), String> {
        let shape = self.each(|e| coil.shape(e.at)); let drive: Vec<f64> = self.edges.iter().zip(&shape).map(|(e, (a, _))| (0..3).map(|k| a[k] * e.step[k]).sum()).collect(); self.across = shape.into_iter().map(|s| s.1).collect(); let n = drive.len();
        let split = |z: &[C]| -> (Vec<f64>, Vec<f64>) { z.iter().map(|v| (v.re, v.im)).unzip() }; let join = |a: Vec<f64>, b: Vec<f64>| -> Vec<C> { a.into_iter().zip(b).map(|(a, b)| C::new(a, b)).collect() };
        let shown = |z: &[C]| { let (x, y) = split(z); let part = |v: &[f64]| self.closed.part(1.0, &self.holds, v); let (x, y) = if self.threads { std::thread::scope(|s| { let y = s.spawn(|| part(&y)); (part(&x), y.join().unwrap()) }) } else { (part(&x), part(&y)) }; join(x, y) }; let per = |z: &[C]| z.iter().zip(&self.holds).map(|(z, h)| z / h).collect::<Vec<C>>();
        let sum = |a: &[C], b: &[C]| a.iter().zip(b).map(|(a, b)| a * b).sum::<C>(); let norm = |z: &[C]| z.iter().zip(&self.holds).map(|(z, h)| z.norm_sqr() / h).sum::<f64>();
        let push: Vec<C> = drive.iter().map(|d| C::new(*d, 0.0)).collect(); let mut z = shown(&push); let whole = norm(&z); let (mut r, mut f) = (per(&z), vec![C::default(); n]);
        if !self.known.is_empty() { let k = &self.known; let m = Mat::<C>::from_fn(k.len(), k.len(), |i, j| sum(&k[i].0, &k[j].1)); let c = m.partial_piv_lu().solve(Mat::<C>::from_fn(k.len(), 1, |i, _| sum(&k[i].0, &push)));
            let mut left = push.clone(); let mut start = f.clone(); for (j, (f, a)) in k.iter().enumerate() { for i in 0..n { start[i] += c[(j, 0)] * f[i]; left[i] -= c[(j, 0)] * a[i]; } } let y = shown(&left); if norm(&y) < norm(&z) { z = y; r = per(&z); f = start; } }
        let mut d = z.clone(); let mut rz = sum(&r, &z);
        for _ in 0..1000 { if norm(&z) <= 1e-12 * whole { let turn = C::new(0.0, -omega);
                // With what is left of the equation, the error of the sum is the square of the error of the currents.
                let impedance = -turn * turn * (0..n).map(|i| f[i] * (push[i] + r[i])).sum::<C>(); if self.known.len() == 6 { self.known.remove(0); } self.known.push((f.clone(), (0..n).map(|i| push[i] - r[i]).collect())); return Ok((f.into_iter().map(|f| f * turn).collect(), impedance)); }
            self.rounds += 1; let (x, y) = split(&d); let a = join(self.answer(&x), self.answer(&y)); let ad: Vec<C> = (0..n).map(|i| d[i] / self.holds[i] + C::new(0.0, omega) * a[i]).collect(); let t = rz / sum(&d, &ad); for i in 0..n { f[i] += t * d[i]; r[i] -= t * ad[i]; } z = shown(&r); r = per(&z); let new = sum(&r, &z); let turn = new / rz; rz = new; for i in 0..n { d[i] = z[i] + turn * d[i]; } }
        Err("The equations of a tone did not settle.".into())
    }
    /// Shows the settled currents at one moment, for a coil at its place.
    pub(super) fn settle(&mut self, flow: &[C], omega: f64, now: f64, coil: &Coil, noticed: [[f64; 2]; 2]) {
        let Signal::Wave { value, .. } = coil.current else { return }; let turn = C::from_polar(value, omega * now); self.flow = flow.iter().map(|f| (f * turn).re).collect(); self.now = now; self.f.magnets = vec![super::magnet::Magnet { body: super::magnet::Body::Coil(coil.clone()), turn: None }];
        let one = std::mem::take(&mut self.across); let strong = coil.current.value(now); self.across = one.iter().map(|b| b.map(|v| v * strong)).collect(); self.feel(); self.across = one; self.f.noticed = noticed;
    }
}
impl March for Currents {
    fn dt(&self) -> f64 { self.dt }
    /// The middle of the step decides (Crank–Nicolson), after four short steps with its end that calm a sudden start (Rannacher).
    fn step(&mut self, n: usize) -> Result<(), String> {
        let parts: &[(f64, f64)] = if n == 0 { &[(0.25, 1.0); 4] } else { &[(1.0, 0.5)] }; let mut at = n as f64 * self.dt;
        for (share, end) in parts {
            let dt = self.dt * share; let (drive, across) = self.magnets(at + dt); let c = 1.0 / (dt * end); let push: Vec<f64> = drive.iter().zip(&self.drive).map(|(a, b)| -(a - b) / dt).collect();
            let b: Vec<f64> = (0..push.len()).map(|i| (self.holds[i] * push[i] - (1.0 - end) * self.flow[i]) / end + c * self.holds[i] * self.old[i]).collect(); let mut f: Vec<f64> = if n > 0 { self.flow.iter().zip(&self.before).map(|(a, b)| 2.0 * a - b).collect() } else { self.flow.clone() }; self.solve(c, &b, &mut f, 1e-6)?;
            for i in 0..f.len() { let mid = end * f[i] + (1.0 - end) * self.flow[i]; self.given += dt * mid * push[i]; self.heat += dt * mid * mid / self.holds[i]; self.old[i] = (b[i] - f[i]) / (c * self.holds[i]); } self.before = std::mem::replace(&mut self.flow, f); self.drive = drive; self.across = across; at += dt;
        }
        self.now = at; self.feel(); Ok(())
    }
}
impl Stepper for Currents {
    fn fields(&self) -> &Fields { &self.f }
    /// Works out the field in the whole box. Force and heat do not need it.
    fn show(&mut self) {
        let n = self.f.n; self.f.now = self.now; for (e, (v, h)) in self.edges.iter().zip(self.flow.iter().zip(&self.holds)) { self.f.e[e.along][e.id] = (v / h / e.long) as f32; }
        let b = self.blocks(&self.flow); let mut a: [Vec<f64>; 3] = std::array::from_fn(|_| vec![0.0; n[0] * n[1] * n[2]]); for c in 0..3 { let part = self.space.make(c, &b[c], Some(&self.whole[c])); let w: [usize; 3] = [2, 1, 0].map(|b| n[b] - if b == c { 1 } else { 2 }); let up = [2, 1, 0].map(|b: usize| (b != c) as usize); for (k, v) in part.iter().enumerate() { let q = [k / (w[1] * w[2]) + up[0], k / w[2] % w[1] + up[1], k % w[2] + up[2]]; a[c][(q[0] * n[1] + q[1]) * n[0] + q[2]] = *v; } }
        for c in 0..3 { let (u, v) = ((c + 1) % 3, (c + 2) % 3); let (su, sv) = (self.f.step(u), self.f.step(v)); for i in 0..a[c].len() { let q = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; if q[u] + 1 == n[u] || q[v] + 1 == n[v] { continue; } self.f.h[c][i] = (self.space.pass * (a[u][i] + a[v][i + su] - a[u][i + sv] - a[v][i]) / (self.f.mesh.size(u, q[u]) * self.f.mesh.size(v, q[v]))) as f32; } }
    }
    /// Work of the magnets on the currents, energy of the field that the currents make, and heat in the material.
    fn energy(&mut self) -> Energy { let stored = self.answer(&self.flow).iter().zip(&self.flow).map(|(a, f)| a * f / 2.0).sum(); Energy { given: self.given, stored, heat: self.heat, left: 0.0 } }
}
