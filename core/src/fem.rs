//! Finite elements: quadratic Lagrange functions on a triangle mesh that follows the material outlines.
//! Gratings use exact radiation conditions built from the diffraction orders; finite structures use
//! absorbing layers and solve for the scattered field.
use crate::{math::*, outcome::*, planar::Planar, scatter::outline, scene::*};
use faer::{prelude::*, sparse::{SparseColMat, Triplet}};
use spade::{ConstrainedDelaunayTriangulation, Point2, Triangulation};
use std::{collections::HashMap, f64::consts::PI};

pub struct Mesh { pub nodes: Vec<(f64, f64)>, pub tris: Vec<[usize; 6]>, pub eps: Vec<c64> }

/// Fields decay inside these media within a fraction of the wavelength.
fn absorbing(e: c64) -> bool { let n = e.sqrt(); n.im > 0.5 * n.re }
struct Window { x0: f64, x1: f64, z0: f64, z1: f64 }
fn build(sc: &Scene, w: &Window, res: f64, periodic: bool, extra: &[f64]) -> Result<Mesh, String> {
    let size = |e: c64| 2.0 * PI / (e.norm().sqrt().max(1.0) * res); let hmin = size(c(sc.max_index().powi(2)));
    let mut cdt: ConstrainedDelaunayTriangulation<Point2<f64>> = ConstrainedDelaunayTriangulation::new();
    let mut seeds: Vec<(f64, f64, f64)> = vec![];
    let split_z = |z: f64| -> f64 { (z * 1e9).round() / 1e9 };
    // Horizontal lines and outer sides, then the outlines of the shapes.
    let mut zs = vec![w.z0, w.z1, 0.0, sc.height]; zs.extend(sc.layers.iter().map(|l| l.z0)); if !periodic { zs.extend([-extra[1], sc.height + extra[1]]); }
    zs = zs.into_iter().map(split_z).filter(|z| *z >= w.z0 - 1e-9 && *z <= w.z1 + 1e-9).collect(); zs.sort_by(f64::total_cmp); zs.dedup_by(|a, b| (*a - *b).abs() < 1e-7);
    let local = |z: f64| { let mut e = sc.eps_background(z).norm(); if let Some(l) = sc.layer_at(z) { for s in &l.shapes { e = e.max(s.eps.norm()); } } size(c(e)) };
    let mut segs: Vec<((f64, f64), (f64, f64), f64)> = vec![];
    for z in &zs { let h = if *z >= w.z1 - 1e-7 && absorbing(sc.sub) { size(ONE).min((w.z1 - sc.height) * 0.7) } else { local(z - 1e-6).min(local(z + 1e-6)) }; let mut xs = vec![w.x0, w.x1]; if !periodic { xs.extend([-extra[0], extra[0]]); } xs.sort_by(f64::total_cmp); for p in xs.windows(2) { segs.push(((p[0], *z), (p[1], *z), h)); } }
    for p in zs.windows(2) { let h = local((p[0] + p[1]) / 2.0); let mut xs = vec![w.x0, w.x1]; if !periodic { xs.extend([-extra[0], extra[0]]); } for x in xs { segs.push(((x, p[0]), (x, p[1]), h)); } }
    let mut bend: HashMap<(i64, i64), (f64, f64)> = HashMap::new(); let quant = |p: (f64, f64)| ((p.0 * 1e6).round() as i64, (p.1 * 1e6).round() as i64);
    let far = if periodic { sc.layers.iter().flat_map(|l| l.shapes.iter().flat_map(|q| [0.0, 1.0].map(|t| q.span(t, l.h).map_or(0.0, |v| v.l.abs().max(v.r.abs()))))).fold(0.0, f64::max) / sc.px + 0.5 } else { 0.0 };
    let shifts: Vec<f64> = if periodic { let n = far.ceil().max(1.0) as i32; (-n..=n).map(|k| k as f64).collect() } else { vec![0.0] };
    for l in &sc.layers { for s in &l.shapes { let h = size(c(s.eps.norm().max(l.eps.norm()))); let o = outline(s, l, h); let curved = s.profile != Profile::Trapezoid; for k in &shifts { for i in 0..o.len() { let (a, b) = (o[i], o[(i + 1) % o.len()]);
        let f = |p: (f64, f64)| (p.0 + k * sc.px, split_z(p.1)); segs.push((f(a), f(b), h));
        // The true curve between two outline points passes through this point (mid-angle on the wall).
        if curved && (a.1 - b.1).abs() > 1e-9 { let t = l.middle(((a.1 - l.z0) / l.h).clamp(0.0, 1.0), ((b.1 - l.z0) / l.h).clamp(0.0, 1.0)); if let Some(v) = s.span(t, l.h) { let m = ((a.0 + b.0) / 2.0, (a.1 + b.1) / 2.0); let x = if (v.l - m.0).abs() < (v.r - m.0).abs() { v.l } else { v.r }; bend.insert(quant(f(m)), f((x, l.z0 + t * l.h))); } } } } } }
    let mut ids: HashMap<(i64, i64), spade::handles::FixedVertexHandle> = HashMap::new();
    for (a, b, h) in segs {
        // Clip to the window in x.
        let (mut a, mut b) = (a, b); if a.0.max(b.0) < w.x0 - 1e-9 || a.0.min(b.0) > w.x1 + 1e-9 { continue; }
        let clip = |p: (f64, f64), q: (f64, f64)| if p.0 < w.x0 { let t = (w.x0 - p.0) / (q.0 - p.0); (w.x0, p.1 + t * (q.1 - p.1)) } else if p.0 > w.x1 { let t = (w.x1 - p.0) / (q.0 - p.0); (w.x1, p.1 + t * (q.1 - p.1)) } else { p };
        (a, b) = (clip(a, b), clip(b, a)); let len = (a.0 - b.0).hypot(a.1 - b.1); if len < 1e-7 { continue; }
        let n = (len / h).ceil() as usize; let mut last = None;
        for i in 0..=n { let t = i as f64 / n as f64; let snap = |v: f64, l: f64| if (v - l).abs() < 1e-7 { l } else { v };
            let p = (snap(snap(a.0 + (b.0 - a.0) * t, w.x0), w.x1), a.1 + (b.1 - a.1) * t); let key = ((p.0 * 1e6).round() as i64, (p.1 * 1e6).round() as i64);
            let v = match ids.get(&key) { Some(v) => *v, None => { let v = cdt.insert(Point2::new(p.0, p.1)).map_err(|e| format!("Mesh: {e:?}"))?; ids.insert(key, v); seeds.push((p.0, p.1, h)); v } };
            if let Some(u) = last { if u != v && !cdt.exists_constraint(u, v) { cdt.add_constraint_and_split(u, v, |p| p); } } last = Some(v); }
    }
    // Interior points on a staggered lattice, graded by material and kept away from the outlines.
    let cell = hmin.max(1e-3); let key = |x: f64, z: f64| ((x / cell).floor() as i64, (z / cell).floor() as i64);
    let mut bins: HashMap<(i64, i64), Vec<(f64, f64)>> = HashMap::new(); for s in &seeds { bins.entry(key(s.0, s.1)).or_default().push((s.0, s.1)); }
    let cap = |e: c64| if absorbing(e) { size(ONE) } else { size(e) };
    // Element size grows away from the outlines, up to the limit set by the local wavelength.
    let target = |x: f64, z: f64| seeds.iter().map(|s| s.2 + 0.3 * (s.0 - x).hypot(s.1 - z)).fold(cap(sc.eps_at(x, z)), f64::min);
    let (mut h, mut first, mut tried) = (size(ONE), true, 0usize);
    while h > hmin * 0.7 { let dz = h * 0.866; let (nz, nx) = (((w.z1 - w.z0) / dz) as usize, ((w.x1 - w.x0) / h) as usize + 1); tried += nx * nz; if tried > 1_500_000 { return Err("The mesh would be too large. Lower the resolution.".into()); }
        for j in 0..=nz { for i in 0..=nx { let (x, z) = (w.x0 + (i as f64 + if j % 2 == 0 { 0.25 } else { 0.75 }) * h, w.z0 + (j as f64 + 0.5) * dz);
            if x >= w.x1 - 0.3 * h || x <= w.x0 + 0.3 * h || z >= w.z1 - 0.3 * h { continue; }
            let r = 0.7 * h; let m = (r / cell).ceil() as i64; let k = key(x, z);
            let clash = (-m..=m).any(|a| (-m..=m).any(|b| bins.get(&(k.0 + a, k.1 + b)).is_some_and(|v| v.iter().any(|p| (p.0 - x).hypot(p.1 - z) < r))));
            if clash { continue; } let t = target(x, z); if t < h * 0.9 || (t > h * 1.3 && !first) { continue; }
            cdt.insert(Point2::new(x, z)).map_err(|e| format!("Mesh: {e:?}"))?; bins.entry(k).or_default().push((x, z)); } }
        h /= 1.25; first = false; }
    let mut nodes: Vec<(f64, f64)> = cdt.vertices().map(|v| (v.position().x, v.position().y)).collect(); let mut mid: HashMap<(usize, usize), usize> = HashMap::new();
    let (mut tris, mut eps) = (vec![], vec![]);
    for f in cdt.inner_faces() { let v = f.vertices().map(|v| v.index()); let p = v.map(|i| nodes[i]);
        let det = (p[1].0 - p[0].0) * (p[2].1 - p[0].1) - (p[2].0 - p[0].0) * (p[1].1 - p[0].1); if det.abs() < 1e-13 { continue; }
        let mut m = |a: usize, b: usize| *mid.entry((a.min(b), a.max(b))).or_insert_with(|| { let q = ((nodes[a].0 + nodes[b].0) / 2.0, (nodes[a].1 + nodes[b].1) / 2.0); let k = quant(q); let q = (-1..=1).flat_map(|i| (-1..=1).map(move |j| (k.0 + i, k.1 + j))).find_map(|k| bend.get(&k).copied()).filter(|p| p.0 >= w.x0 && p.0 <= w.x1).unwrap_or(q); nodes.push(q); nodes.len() - 1 });
        let e = [m(v[0], v[1]), m(v[1], v[2]), m(v[2], v[0])]; tris.push([v[0], v[1], v[2], e[0], e[1], e[2]]);
        eps.push(sc.eps_at((p[0].0 + p[1].0 + p[2].0) / 3.0, (p[0].1 + p[1].1 + p[2].1) / 3.0)); }
    Ok(Mesh { nodes, tris, eps })
}
/// Shape functions and gradients at barycentric (l1, l2, l3).
fn shape(l: [f64; 3], g: &[(f64, f64); 3]) -> ([f64; 6], [(f64, f64); 6]) {
    let mut n = [0.0; 6]; let mut d = [(0.0, 0.0); 6];
    for i in 0..3 { let j = (i + 1) % 3; n[i] = l[i] * (2.0 * l[i] - 1.0); let k = 4.0 * l[i] - 1.0; d[i] = (k * g[i].0, k * g[i].1); n[3 + i] = 4.0 * l[i] * l[j]; d[3 + i] = (4.0 * (l[i] * g[j].0 + l[j] * g[i].0), 4.0 * (l[i] * g[j].1 + l[j] * g[i].1)); }
    (n, d)
}
fn grads(p: [(f64, f64); 3]) -> (f64, [(f64, f64); 3]) {
    let det = (p[1].0 - p[0].0) * (p[2].1 - p[0].1) - (p[2].0 - p[0].0) * (p[1].1 - p[0].1);
    (det.abs() / 2.0, std::array::from_fn(|i| { let (a, b) = (p[(i + 1) % 3], p[(i + 2) % 3]); ((a.1 - b.1) / det, (b.0 - a.0) / det) }))
}
// Six-point rule, exact for polynomials of degree four.
const TRI: [([f64; 3], f64); 6] = { const A: f64 = 0.445948490915965; const B: f64 = 0.091576213509771; const WA: f64 = 0.223381589678011; const WB: f64 = 0.109951743655322;
    [([A, A, 1.0 - 2.0 * A], WA), ([A, 1.0 - 2.0 * A, A], WA), ([1.0 - 2.0 * A, A, A], WA), ([B, B, 1.0 - 2.0 * B], WB), ([B, 1.0 - 2.0 * B, B], WB), ([1.0 - 2.0 * B, B, B], WB)] };

/// Shape functions with gradients in x and z, position and area weight on a possibly curved element.
fn curved(p: &[(f64, f64); 6], l: [f64; 3]) -> ([f64; 6], [(f64, f64); 6], (f64, f64), f64) {
    let (n, d) = shape(l, &[(-1.0, -1.0), (1.0, 0.0), (0.0, 1.0)]);
    let mut j = [0.0; 4]; let mut x = (0.0, 0.0);
    for i in 0..6 { x.0 += n[i] * p[i].0; x.1 += n[i] * p[i].1; j[0] += d[i].0 * p[i].0; j[1] += d[i].0 * p[i].1; j[2] += d[i].1 * p[i].0; j[3] += d[i].1 * p[i].1; }
    let det = j[0] * j[3] - j[1] * j[2];
    (n, d.map(|g| ((j[3] * g.0 - j[1] * g.1) / det, (j[0] * g.1 - j[2] * g.0) / det)), x, det.abs() / 2.0)
}

struct Locator { bins: HashMap<(i64, i64), Vec<u32>>, h: f64 }
impl Locator {
    fn new(m: &Mesh, h: f64) -> Self { let mut bins: HashMap<(i64, i64), Vec<u32>> = HashMap::new();
        for (t, q) in m.tris.iter().enumerate() { let p = [m.nodes[q[0]], m.nodes[q[1]], m.nodes[q[2]]]; let f = |v: f64| (v / h).floor() as i64; let r = |g: fn(&(f64, f64)) -> f64| (f(p.iter().map(g).fold(f64::MAX, f64::min) - 1e-9), f(p.iter().map(g).fold(f64::MIN, f64::max) + 1e-9)); let (a, b) = (r(|p| p.0), r(|p| p.1));
            for i in a.0..=a.1 { for j in b.0..=b.1 { bins.entry((i, j)).or_default().push(t as u32); } } } Locator { bins, h } }
    fn eval(&self, m: &Mesh, u: &[c64], x: f64, z: f64) -> Option<(c64, c64, c64)> {
        let mut best: Option<(f64, usize, [f64; 3], [(f64, f64); 3])> = None;
        for t in self.bins.get(&((x / self.h).floor() as i64, (z / self.h).floor() as i64))? { let q = &m.tris[*t as usize]; let p = [m.nodes[q[0]], m.nodes[q[1]], m.nodes[q[2]]]; let g = grads(p).1; let l: [f64; 3] = std::array::from_fn(|i| 1.0 + g[i].0 * (x - p[i].0) + g[i].1 * (z - p[i].1)); let low = l.iter().copied().fold(f64::MAX, f64::min);
            if best.as_ref().is_none_or(|b| low > b.0) { best = Some((low, *t as usize, l, g)); } }
        let (low, t, l, g) = best?; if low < -1e-3 { return None; } let (n, d) = shape(l, &g); let q = &m.tris[t];
        Some((0..6).fold((ZERO, ZERO, ZERO), |s, i| (s.0 + u[q[i]] * n[i], s.1 + u[q[i]] * d[i].0, s.2 + u[q[i]] * d[i].1)))
    }
}

pub fn solve(sc: &Scene, set: &Settings, rq: Option<&FieldRequest>) -> Result<Outcome, String> {
    let periodic = match sc.kind { Kind::Grating => true, Kind::Finite => false, Kind::Crossed | Kind::Body => return Err("This solver covers x–z cross-sections only.".into()) };
    // Two elements of quadratic order span about four grid cells of the resolution setting.
    let res = (set.resolution / 2.0).max(3.0); let pad = set.padding.max(0.1) * 2.0 * PI; let a0 = sc.alpha(); let te = sc.pol == Pol::TE;
    let mut local = sc.clone();
    let (w, half, ext) = if periodic {
        // Put the cell boundary where the fewest outlines cross it.
        let cost = |s: f64| sc.layers.iter().flat_map(|l| l.shapes.iter().map(move |q| (l, q))).map(|(l, q)| { let mut prev = [0i32; 2]; let mut n = 0; for i in 0..=60 { if let Some(v) = q.span(i as f64 / 60.0, l.h) { for (k, x) in [v.l, v.r].into_iter().enumerate() { let t = ((x - s) / sc.px + 0.5 + 1e-7).floor() as i32 + 1000; if prev[k] != 0 && prev[k] != t { n += 1; } if ((x - s) / sc.px + 0.5).rem_euclid(1.0).min(1.0 - ((x - s) / sc.px + 0.5).rem_euclid(1.0)) < 1e-3 && i > 0 && i < 60 { n += 1; } prev[k] = t; } } } n }).sum::<i32>();
        let s = (0..41).map(|i| sc.px * ((i + 1) / 2) as f64 / 41.0 * if i % 2 == 0 { 1.0 } else { -1.0 }).min_by_key(|s| cost(*s)).unwrap();
        if cost(s) > 0 && sc.layers.iter().any(|l| !l.vertical()) { let _ = s; }
        for l in &mut local.layers { for q in &mut l.shapes { q.x -= s; } }
        (Window { x0: -sc.px / 2.0, x1: sc.px / 2.0, z0: -pad, z1: sc.height + if absorbing(sc.sub) { (8.0 / sc.sub.sqrt().im).min(pad) } else { pad } }, s, [0.0; 2])
    } else {
        let b = sc.bounds().ok_or("Add at least one shape: a uniform stack does not scatter.")?; if b.0 <= -sc.px / 2.0 + 0.1 || b.1 >= sc.px / 2.0 - 0.1 { return Err("The shapes reach the edge of the window. Widen the window.".into()); }
        let d = set.pml * 2.0 * PI; (Window { x0: -sc.px / 2.0 - d, x1: sc.px / 2.0 + d, z0: -pad - d, z1: sc.height + pad + d }, 0.0, [sc.px / 2.0, pad])
    };
    let sc0 = sc; let sc = &local; let mesh = build(sc, &w, res, periodic, &ext)?;
    // Degrees of freedom: right-hand nodes repeat the left-hand ones with the Bloch phase.
    let ph = cis(a0 * sc.px); let nn = mesh.nodes.len(); let mut dof = vec![usize::MAX; nn]; let mut fac = vec![ONE; nn];
    if periodic { let mut left: HashMap<i64, usize> = HashMap::new(); let k = |z: f64| (z * 1e5).round() as i64; for (i, p) in mesh.nodes.iter().enumerate() { if (p.0 - w.x0).abs() < 1e-7 { left.insert(k(p.1), i); } }
        let mut un = 0; let mut count = 0; for i in 0..nn { let p = mesh.nodes[i]; if (p.0 - w.x1).abs() < 1e-7 { count += 1; match (-1..=1).find_map(|d| left.get(&(k(p.1) + d))) { Some(l) => { dof[i] = *l; fac[i] = ph; } None => un += 1 } } }
        if un > 0 || count != left.len() { return Err("The mesh cannot be matched across the period because an outline crosses the cell boundary at a slant. Shift the shapes sideways.".into()); } }
    let mut nd = 0; for i in 0..nn { if dof[i] == usize::MAX { dof[i] = nd; nd += 1; } else { dof[i] |= 1 << 30; } } for i in 0..nn { if dof[i] >> 30 == 1 { dof[i] = dof[dof[i] & ((1 << 30) - 1)]; } }
    if nd > 60_000 { return Err(format!("The mesh has {nd} unknowns (limit 60000). Lower the resolution.")); }
    let bg = Planar::new(sc, a0, true); let mut tr: Vec<Triplet<usize, usize, c64>> = Vec::with_capacity(mesh.tris.len() * 36); let mut b = vec![ZERO; nd];
    let d = set.pml * 2.0 * PI; let s0 = c64::new(2.0, 4.0) * (14.0 / (4.0 * d)).max(0.3); let stretch = |t: f64| if t > 0.0 { ONE + s0 * (t / d).powi(2) } else { ONE };
    for (q, e) in mesh.tris.iter().zip(&mesh.eps) {
        let p = q.map(|i| mesh.nodes[i]); let (pe, qe) = (sc.p(*e), sc.q(*e)); let mut k = [[ZERO; 6]; 6];
        let cz = (p[0].1 + p[1].1 + p[2].1) / 3.0; let eb = sc.eps_background(cz); let src = !periodic && (e - eb).norm() > 1e-12;
        for (l, wt) in &TRI { let (n, dn, (x, z), area) = curved(&p, *l); let wa = wt * area;
            let (sx, sz) = if periodic { (ONE, ONE) } else { (stretch(x.abs() - ext[0]), stretch((-ext[1] - z).max(z - sc.height - ext[1]))) }; let (px, pz, qq) = (pe * sz / sx * wa, pe * sx / sz * wa, qe * sx * sz * wa);
            for i in 0..6 { for j in 0..6 { k[i][j] += px * (dn[i].0 * dn[j].0) + pz * (dn[i].1 * dn[j].1) - qq * (n[i] * n[j]); } }
            if src { let (u, ux, uz) = bg.sample(x, z); let (dp, dq) = (pe - sc.p(eb), qe - sc.q(eb)); for i in 0..6 { b[dof[q[i]]] -= (dp * (ux * dn[i].0 + uz * dn[i].1) - dq * u * n[i]) * wa; } } }
        for i in 0..6 { for j in 0..6 { tr.push(Triplet::new(dof[q[i]], dof[q[j]], fac[q[i]].conj() * k[i][j] * fac[q[j]])); } }
    }
    let g = 2.0 * PI / sc.px; let mut proj: Vec<Vec<(usize, Vec<c64>)>> = vec![vec![], vec![]]; let mut mo = 0i32;
    if periodic {
        // Edge integrals of the shape functions against each order.
        for (s, (z, e)) in [(w.z0, sc.sup), (w.z1, sc.sub)].into_iter().enumerate() {
            let mut xs: Vec<usize> = (0..nn).filter(|i| (mesh.nodes[*i].1 - z).abs() < 1e-7).collect(); xs.sort_by(|a, b| mesh.nodes[*a].0.total_cmp(&mesh.nodes[*b].0)); if xs.len() % 2 == 0 { return Err("The boundary mesh is inconsistent.".into()); }
            let need = ((e.norm().sqrt() + a0.abs() + 5.0 / pad) / g).ceil() as i32 + 1; mo = mo.max(need.min((xs.len() as i32 / 2 - 1) / 2).max(1)); let m = mo; let mut l: HashMap<usize, Vec<c64>> = HashMap::new(); let gl = gauss(6);
            for t in xs.windows(3).step_by(2) { let (a, c0) = (mesh.nodes[t[0]].0, mesh.nodes[t[2]].0); for (s, wt) in &gl { let x = (a + c0) / 2.0 + (c0 - a) / 2.0 * s; let n = [s * (s - 1.0) / 2.0, 1.0 - s * s, s * (s + 1.0) / 2.0];
                for (i, nd) in t.iter().enumerate() { let v = l.entry(dof[*nd]).or_insert_with(|| vec![ZERO; (2 * m + 1) as usize]); for o in -m..=m { v[(o + m) as usize] += fac[*nd] * n[i] * cis(-(a0 + g * o as f64) * x) * (wt * (c0 - a) / 2.0 / sc.px); } } } }
            let l: Vec<(usize, Vec<c64>)> = l.into_iter().collect(); let p = sc.p(e);
            for (i, u) in &l { for (j, v) in &l { let mut s = ZERO; for o in -m..=m { let k = (o + m) as usize; s += I * wave_sqrt(e - (a0 + g * o as f64).powi(2)) * u[k].conj() * v[k]; } tr.push(Triplet::new(*i, *j, -s * p * sc.px)); } }
            if s == 0 { let b0 = wave_sqrt(e - a0 * a0); for (i, u) in &l { b[*i] -= I * b0 * 2.0 * p * sc.px * u[m as usize].conj() * (I * b0 * z).exp(); } }
            proj[s] = l.into_iter().map(|(i, v)| (i, v)).collect();
        }
    }
    let a = SparseColMat::<usize, c64>::try_new_from_triplets(nd, nd, &tr).map_err(|e| format!("{e:?}"))?; let lu = a.sp_lu().map_err(|e| format!("The finite element system could not be factorized ({e:?})."))?;
    let x = to_vec(&lu.solve(&col(&b))); let mut u: Vec<c64> = (0..nn).map(|i| x[dof[i]] * fac[i]).collect();
    if u.iter().any(|v| !v.re.is_finite()) { return Err("The finite element system is singular.".into()); }
    let loc = Locator::new(&mesh, 2.0 * PI / (res * 1.5));
    let mut o = if periodic {
        let pick = |s: usize| -> Vec<c64> { let m = proj[s][0].1.len(); (0..m).map(|k| proj[s].iter().map(|(i, v)| v[k] * x[*i]).sum()).collect() }; let (mut r, t) = (pick(0), pick(1)); let m0 = (r.len() / 2) as i32; let b0 = wave_sqrt(sc.sup - a0 * a0); r[m0 as usize] -= (I * b0 * w.z0).exp();
        // Reflected waves are taken back from the edge of the mesh to the surface. Those that die out carry no power and stay as they are.
        for (i, v) in r.iter_mut().enumerate() { let b = wave_sqrt(sc.sup - (a0 + g * (i as i32 - m0) as f64).powi(2)); if b.im == 0.0 { *v *= (I * b * w.z0).exp(); } }
        let k = m0.max((t.len() / 2) as i32); let grow = |v: Vec<c64>| { let m = (v.len() / 2) as i32; (-k..=k).map(|i| if i.abs() <= m { v[(i + m) as usize] } else { ZERO }).collect::<Vec<_>>() };
        let below = grating_orders(sc, &grow(r.clone()), &grow(t.clone()), -k).transmitted.unwrap();
        // Refer transmitted amplitudes back to the bottom interface.
        // Under an absorbing substrate the light may have died out at the end of the mesh, so the field is read at the interface itself.
        let mt = (t.len() / 2) as i32; let t: Vec<c64> = if sc.sub.im > 1e-9 {
            let gl = gauss(8); let parts = (sc.px * res / 2.0).ceil().max(4.0 * (mt + 1) as f64) as usize; let h = sc.px / parts as f64; let mut t = vec![ZERO; t.len()];
            for i in 0..parts { for (s, wt) in &gl { let x = w.x0 + h * (i as f64 + 0.5 + s / 2.0); let v = loc.eval(&mesh, &u, x, sc.height + 1e-6).map_or(ZERO, |v| v.0) * (wt / 2.0 / parts as f64); for (k, t) in t.iter_mut().enumerate() { *t += v * cis(-(a0 + g * (k as i32 - mt) as f64) * x); } } } t
        } else { t.iter().enumerate().map(|(i, v)| v * (-I * wave_sqrt(sc.sub - (a0 + g * (i as i32 - mt) as f64).powi(2)) * (w.z1 - sc.height)).exp()).collect() };
        let mut o = grating_orders(sc, &grow(r), &grow(t), -k); let lost = o.transmitted.unwrap() - below; let (mut ab, mut under) = (0.0, 0.0); for (q, e) in mesh.tris.iter().zip(&mesh.eps) { if e.im <= 0.0 { continue; } let p = q.map(|i| mesh.nodes[i]); let low = (p[0].1 + p[1].1 + p[2].1) / 3.0 > sc.height; for (l, wt) in &TRI { let (n, d, _, area) = curved(&p, *l); let f = (0..6).fold((ZERO, ZERO, ZERO), |s, i| (s.0 + u[q[i]] * n[i], s.1 + u[q[i]] * d[i].0, s.2 + u[q[i]] * d[i].1)); let v = wt * area * e.im * if te { f.0.norm_sqr() } else { (f.1.norm_sqr() + f.2.norm_sqr()) / e.norm_sqr() }; ab += v; if low { under += v; } } }
        // Absorption between the bottom interface and the mesh boundary is already counted as transmission.
        let unit = sc.px * (sc.p(sc.sup) * b0).re; o.absorbed = Some(ab / unit - lost);
        // Fields that vary quickly along an absorbing substrate carry power into it as well, more than the listed orders hold.
        if sc.sub.im > 1e-9 { o.enter(below + under / unit); o.absorbed = Some((ab - under) / unit); } o
    } else {
        let b = sc.bounds().unwrap(); let clear = (b.0 + ext[0]).min(ext[0] - b.1).min(ext[1]); let scattering = if sc.sub.im > 1e-9 || sc.layers.iter().any(|l| l.eps.im > 1e-9) || clear < 0.7 * 2.0 * PI / res {
            // Light that passes an absorbing ground gets weaker on its way, so the result depends on where it is read. All methods read it on the same line.
            // A ring much narrower than one element is not sampled well enough: below 0.7 of an element the line was the better choice for glass, silver and absorbing wires.
            scattering(sc, &bg, (clear * 0.5).min(1.0), &|x, z| loc.eval(&mesh, &u, x, z).unwrap_or((ZERO, ZERO, ZERO)))?
        } else {
            // The slope of the field is rough inside each element. So the energy flow is not read along one line but averaged over the ring between the objects and the absorbing layer, with a smooth weight c(x)·c(z) that falls from 1 to 0.
            let wide = [b.0 + ext[0], ext[0] - b.1, ext[1], ext[1]].map(|v| v.min(2.0 * PI));
            let fall = |t: f64, w: f64| if t <= 0.0 { (1.0, 0.0) } else if t >= w { (0.0, 0.0) } else { let v = t / w; (1.0 - v * v * v * (10.0 - 15.0 * v + 6.0 * v * v), -30.0 * v * v * (1.0 - v) * (1.0 - v) / w) };
            let weight = |x: f64, z: f64| { let side = |lo: f64, hi: f64, a: f64, b: f64, v: f64| if v < lo { let (c, d) = fall(lo - v, a); (c, -d) } else { fall(v - hi, b) }; let ((cx, dx), (cz, dz)) = (side(b.0, b.1, wide[0], wide[1], x), side(b.2, b.3, wide[2], wide[3], z)); (-dx * cz, -cx * dz) };
            let mut ring = vec![]; for q in &mesh.tris { let p = q.map(|i| mesh.nodes[i]); for (l, wt) in &TRI { let (n, d, (x, z), area) = curved(&p, *l); let (nx, nz) = weight(x, z); if nx != 0.0 || nz != 0.0 { ring.push(((x, z, wt * area, nx, nz), (0..6).fold((ZERO, ZERO, ZERO), |s, i| (s.0 + u[q[i]] * n[i], s.1 + u[q[i]] * d[i].0, s.2 + u[q[i]] * d[i].1)))); } } }
            gather(sc, &bg, ring.into_iter())?
        };
        Outcome { scattering: Some(scattering), ..Default::default() }
    };
    o.unknowns = nd; o.notes.push(format!("{} quadratic triangles.", mesh.tris.len()));
    if let Some(rq) = rq {
        if !periodic { for (v, p) in u.iter_mut().zip(&mesh.nodes) { *v += bg.sample(p.0, p.1).0; } }
        o.field = Some(field_map(sc0, rq, sc.px, |z, xs, buf| for (b, x0) in buf.iter_mut().zip(xs) { let x = x0 - half; let k = if periodic { (x / sc.px + 0.5).floor() } else { 0.0 }; *b = loc.eval(&mesh, &u, x - k * sc.px, z).map_or(c(f64::NAN), |v| v.0 * cis(a0 * (k * sc.px + half))); }));
    }
    Ok(o)
}
