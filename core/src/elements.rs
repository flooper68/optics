//! Finite differences and finite elements in frequency, for periodic patterns and single objects in three dimensions.
//!
//! Both use the grid of `tensor`: order 1 with averaged cells is the staggered finite-difference grid, order 2 and higher are finite elements.
//! The element grid follows round and sloped outlines through a change of coordinates, which turns into an anisotropic medium inside a known box.
use crate::{crossed::incident, math::*, outcome::*, scene::*, solid::*, tensor::*};
use std::f64::consts::PI;

/// Averaged permittivity of a cell as a symmetric tensor (xx, yy, zz, xy, xz, yz): the inverse rule across a boundary, the plain mean along it.
pub fn average(at: &dyn Fn(f64, f64, f64) -> c64, lo: [f64; 3], hi: [f64; 3]) -> [c64; 6] { average_as(at, lo, hi, &|g| g) }
/// `turn` carries the direction across the boundary into the coordinates in which the tensor is wanted.
fn average_as(at: &dyn Fn(f64, f64, f64) -> c64, lo: [f64; 3], hi: [f64; 3], turn: &dyn Fn([c64; 3]) -> [c64; 3]) -> [c64; 6] {
    let h = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]]; let p = |u: [f64; 3]| at(lo[0] + h[0] * u[0], lo[1] + h[1] * u[1], lo[2] + h[2] * u[2]); let e0 = p([0.5; 3]); let plain = |e: c64| [e, e, e, ZERO, ZERO, ZERO];
    if (0..8).all(|k| p(std::array::from_fn(|d| if k >> d & 1 > 0 { 0.99 } else { 0.01 })) == e0) { return plain(e0); }
    let m = 8; let (mut e, mut q, mut g) = (ZERO, ZERO, [ZERO; 3]); for r in 0..m * m * m { let u = [r % m, (r / m) % m, r / (m * m)].map(|v| (v as f64 + 0.5) / m as f64); let v = p(u); e += v; q += v.inv(); for d in 0..3 { g[d] += v * (u[d] - 0.5) / h[d]; } }
    let g = turn(g); let w = 1.0 / (m * m * m) as f64; let (e, q) = (e * w, q * w); let s: f64 = g.iter().map(|v| v.norm_sqr()).sum(); if s <= 0.0 { return plain(e); } let d = q.inv() - e; let n = |a: usize, b: usize| d * ((g[a] * g[b].conj()).re / s); [e + n(0, 0), e + n(1, 1), e + n(2, 2), n(0, 1), n(0, 2), n(1, 2)]
}

/// Change of coordinates that moves a square (or rectangle) of the grid onto the outline of one object.
#[derive(Clone)]
struct Warp { x: f64, y: f64, /** Half widths of the grid rectangle and of the box in which the map acts. */ s: [f64; 2], u: [f64; 2], z: [f64; 4], round: bool, shape: Shape, swap: bool, least: [f64; 2] }
impl Warp {
    fn new(o: &Object, gap: [f64; 2], rise: f64) -> Option<Warp> {
        let q = &o.shape; let swap = q.turn.0.abs() < 1e-9; if !swap && q.turn.1.abs() > 1e-9 { return None; } let round = q.plan == Plan::Ellipse; if !round && q.plan != Plan::Rectangle { return None; }
        let still = |a: f64, b: f64| (a - b).abs() < 1e-9 * a.max(b); if !round && q.skew.abs() < 1e-9 && q.profile == Profile::Trapezoid && still(q.wt, q.wb) && still(q.dt, q.db) { return None; }
        let (mut a, mut b) = (q.wt.max(q.wb) / 2.0, q.dt.max(q.db) / 2.0); if swap { std::mem::swap(&mut a, &mut b); } let f = if round { 0.5f64.sqrt() } else { 1.0 };
        Some(Warp { x: q.x + q.skew / 2.0, y: q.y, s: [a * f, b * f], u: [a + gap[0], b + gap[1]], z: [o.z0 - rise, o.z0, o.z0 + o.h, o.z0 + o.h + rise], round, shape: q.clone(), swap, least: [a * LEAST, b * LEAST] })
    }
    fn holds(&self, x: f64, y: f64, z: f64) -> bool { (x - self.x).abs() < self.u[0] && (y - self.y).abs() < self.u[1] && z > self.z[0] && z < self.z[3] }
    /// Half widths and centre at depth z; narrow tips keep a least width in the grid.
    fn widths(&self, z: f64) -> (f64, f64, f64) { let t = ((z - self.z[1]) / (self.z[2] - self.z[1])).clamp(0.0, 1.0); let (cx, mut w, mut d) = self.shape.plan_at(t); if self.swap { std::mem::swap(&mut w, &mut d); } (cx - self.x, (w / 2.0).max(self.least[0]), (d / 2.0).max(self.least[1])) }
    fn map(&self, x: f64, y: f64, z: f64) -> (f64, f64) {
        if !self.holds(x, y, z) { return (x, y); } let g = if z < self.z[1] { (z - self.z[0]) / (self.z[1] - self.z[0]) } else if z > self.z[2] { (self.z[3] - z) / (self.z[3] - self.z[2]) } else { 1.0 };
        let (cx, a, b) = self.widths(z); let (sx, sy) = (if x < self.x { -1.0 } else { 1.0 }, if y < self.y { -1.0 } else { 1.0 }); let (u, v) = ((x - self.x).abs(), (y - self.y).abs()); let [s0, s1] = self.s; let [u0, u1] = self.u;
        let (p, q) = ((u / s0).min(1.0), (v / s1).min(1.0)); let (t, r) = (((u - s0) / (u0 - s0)).max(0.0), ((v - s1) / (u1 - s1)).max(0.0)); let (fx, fy) = if self.round { (a * p * (1.0 - q * q / 2.0).sqrt(), b * q * (1.0 - p * p / 2.0).sqrt()) } else { (a * p, b * q) };
        // Outside the rectangle the map fades linearly to the identity at the edge of the box.
        let xo = (1.0 - t) * ((1.0 - r) * fx + r * s0 * p) + t * u0; let yo = (1.0 - r) * ((1.0 - t) * fy + t * s1 * q) + r * u1; let (nx, ny) = (self.x + sx * xo + cx * (1.0 - t) * (1.0 - r), self.y + sy * yo); (x + g * (nx - x), y + g * (ny - y))
    }
    /// Grid point that the map moves to (x, y).
    fn back(&self, x: f64, y: f64, z: f64) -> (f64, f64) { let (mut u, mut v) = (x, y); let e = 1e-5 * self.u[0].min(self.u[1]); for _ in 0..30 { let (a, b) = self.map(u, v, z); let (rx, ry) = (x - a, y - b); if rx.hypot(ry) < 1e-8 * self.u[0] { break; } let (p, q) = (self.map(u + e, v, z), self.map(u - e, v, z)); let (r, s) = (self.map(u, v + e, z), self.map(u, v - e, z)); let j = [(p.0 - q.0) / 2.0 / e, (r.0 - s.0) / 2.0 / e, (p.1 - q.1) / 2.0 / e, (r.1 - s.1) / 2.0 / e]; let d = j[0] * j[3] - j[1] * j[2]; let d = if d.abs() < 1e-3 { 1e-3 } else { d }; let l = 0.3 * self.u[0]; u += ((j[3] * rx - j[1] * ry) / d).clamp(-l, l); v += ((j[0] * ry - j[2] * rx) / d).clamp(-l, l); u = u.clamp(self.x - self.u[0], self.x + self.u[0]); v = v.clamp(self.y - self.u[1], self.y + self.u[1]); } (u, v) }
}
/// Narrow ends of an object keep this share of its width in the element grid; the rest of the outline is averaged inside the elements.
const LEAST: f64 = 0.4;
struct Maps(Vec<Warp>);
impl Maps {
    fn point(&self, x: f64, y: f64, z: f64) -> (f64, f64) { self.0.iter().find(|w| w.holds(x, y, z)).map_or((x, y), |w| w.map(x, y, z)) }
    /// Derivatives of (x, y) after the map with respect to the grid coordinates: rows x, y; columns u, v, z.
    fn slope(&self, x: f64, y: f64, z: f64) -> [[f64; 3]; 2] { let Some(w) = self.0.iter().find(|w| w.holds(x, y, z)) else { return [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]] }; let mut o = [[0.0; 3]; 2]; for d in 0..3 { let e = 1e-6 * if d < 2 { w.s[d] } else { w.z[2] - w.z[1] }; let at = |s: f64| { let mut p = [x, y, z]; p[d] += s * e; w.map(p[0], p[1], p[2]) }; let (a, b) = (at(1.0), at(-1.0)); o[0][d] = (a.0 - b.0) / 2.0 / e; o[1][d] = (a.1 - b.1) / 2.0 / e; } o }
}

/// What the shapes add to the equations of the flat layers.
enum Contrast { Cells(Vec3, /** Coupling of field components at the nodes of the box, per node: xy, xz, yz. */ Vec<(u32, [c64; 3])>), Elements { q: usize, v: Vec<Vec<f64>>, w: Vec<Vec<f64>>, list: Vec<Block> } }
/// One element: its position inside the box, and at every quadrature point the extra permittivity and inverse permeability (xx, yy, zz, xy, xz, yz).
struct Block { at: [usize; 3], h: [f64; 3], eps: Vec<[c64; 6]>, nu: Option<Vec<[f64; 6]>> }

pub struct Grid { pub space: Space, pub range: Range3, maps: Maps, contrast: Contrast }
fn rule(p: usize) -> usize { if p == 1 { 1 } else { 3 } }
/// Sample points and weights of the line integral over edge i.
fn line(l: &Line, i: usize, n: usize) -> Vec<(f64, f64)> { let (a, b) = (l.node(i), l.node(i + 1)); gauss(n).into_iter().map(|(x, w)| ((a + b) / 2.0 + x * (b - a) / 2.0, w * (b - a) / 2.0)).collect() }

impl Grid {
    /// `reach` is the depth range that a picture needs beyond the structure, above and below.
    pub fn new(sc: &Scene, order: usize, cells: f64, set: &Settings, reach: (f64, f64)) -> Result<(Grid, Vec<String>), String> {
        let body = sc.kind == Kind::Body; if !body && (sc.lattice - PI / 2.0).abs() > 1e-9 { return Err("The 3D grid is rectangular, so the lattice angle must be 90°.".into()); } let hull = sc.hull().ok_or("Add at least one shape.")?; let mut notes = vec![];
        let (hx, hy) = (sc.px / 2.0, sc.py / 2.0); let slack = 1e-9 * sc.px; let cross = hull[0].0 < -hx - slack || hull[0].1 > hx + slack || hull[1].0 < -hy - slack || hull[1].1 > hy + slack; if body && cross { return Err("The shapes reach out of the window. Widen the window.".into()); }
        // What leaves the cell on one side comes back on the other. Lines at -p/2 and p/2 are there already.
        let wrap = |d: usize, v: f64| -> f64 { if !cross { return v; } let p = 2.0 * [hx, hy][d]; let w = v - (v / p + 0.5).floor() * p; if (w.abs() - p / 2.0).abs() < 1e-6 * p { -p / 2.0 } else { w } };
        if body && (hull[0].0 < -hx * 0.97 || hull[0].1 > hx * 0.97 || hull[1].0 < -hy * 0.97 || hull[1].1 > hy * 0.97) { return Err("The shapes reach the edge of the window. Widen the window.".into()); }
        let pad = set.padding.max(0.15) * 2.0 * PI; let thick = set.pml.clamp(0.4, 1.0) * 2.0 * PI; let np = if order == 1 { 9 } else { (8 / order).max(2) + 1 };
        // Grid lines that every outline needs, and the maps for outlines that do not follow the grid.
        let mut fixed: [Vec<f64>; 3] = [vec![-hx, hx], vec![-hy, hy], vec![-pad.max(reach.0), 0.0, sc.height, sc.height + pad.max(reach.1)]]; for l in &sc.layers { fixed[2].push(l.z0); } let mut warps: Vec<Warp> = vec![];
        for (i, o) in sc.objects.iter().enumerate() { if o.shape.wt.max(o.shape.wb) <= 0.0 { continue; } fixed[2].extend([o.z0, o.z0 + o.h]);
            let own = |o: &Object| { let mut b = [[f64::MAX, f64::MIN]; 2]; for i in 0..=40 { let (x, w, d) = o.shape.plan_at(i as f64 / 40.0); let (rx, ry) = o.shape.reach(w, d); b[0] = [b[0][0].min(x - rx), b[0][1].max(x + rx)]; b[1] = [b[1][0].min(o.shape.y - ry), b[1][1].max(o.shape.y + ry)]; } b }; let b = own(o); let mut gap = [(hx + b[0][0]).min(hx - b[0][1]), (hy + b[1][0]).min(hy - b[1][1])].map(|g| g.max(0.0) * if body { 0.8 } else { 0.98 });
            let size = (b[0][1] - b[0][0]).min(b[1][1] - b[1][0]); let mut clash = false; for (j, e) in sc.objects.iter().enumerate() { if i == j { continue; } let c = own(e); let far = [(b[0][0] - c[0][1]).max(c[0][0] - b[0][1]), (b[1][0] - c[1][1]).max(c[1][0] - b[1][1])]; if far[0] > far[1] { gap[0] = gap[0].min(far[0] * 0.49); } else if far[1] > 0.0 { gap[1] = gap[1].min(far[1] * 0.49); } else if j < i || o.z0 >= e.z0 + e.h || e.z0 >= o.z0 + o.h { clash |= warps.iter().any(|w| (w.x - e.shape.x - e.shape.skew / 2.0).abs() < 1e-9 && (w.y - e.shape.y).abs() < 1e-9 && w.z[1] == e.z0); } }
            let gap = gap.map(|g| g.min(0.7 * size)); let rise = (0.5 * size).min(pad * 0.7); let w = if order > 1 && !cross && !clash && gap[0].min(gap[1]) > 0.03 * size { Warp::new(o, gap, rise) } else { None };
            match w { Some(w) => { for d in 0..2 { let m = [w.x, w.y][d]; fixed[d].extend([m - w.u[d], m - w.s[d], m + w.s[d], m + w.u[d]]); } fixed[2].extend(w.z); if w.shape.profile == Profile::Ellipse { let t = (1.0 - LEAST * LEAST).sqrt(); let (m, r) = ((w.z[1] + w.z[2]) / 2.0, (w.z[2] - w.z[1]) / 2.0); fixed[2].extend([m - r * t, m + r * t]); } warps.push(w); }
                None => { let flat = o.shape.plan == Plan::Rectangle && (o.shape.turn.0.abs() < 1e-9 || o.shape.turn.1.abs() < 1e-9); fixed[0].extend(b[0].map(|v| wrap(0, v))); fixed[1].extend(b[1].map(|v| wrap(1, v))); if order > 1 && !(flat && o.shape.skew.abs() < 1e-9 && o.shape.profile == Profile::Trapezoid && (o.shape.wt - o.shape.wb).abs() < 1e-9 && (o.shape.dt - o.shape.db).abs() < 1e-9) { notes.push("Outlines that do not follow the element grid are averaged inside the elements, which converges more slowly.".to_string()); } } } }
        // Light reaches only a skin depth into a metal film, so the walls of its holes get an element of that length on both sides.
        if order > 1 { for o in &sc.objects { let host = sc.eps_background(o.z0 + o.h / 2.0); let depth = if host.re < 0.0 { 1.0 / wave_sqrt(host).im } else { continue }; if depth > 1.0 { continue; }
            let mut b = [[f64::MAX, f64::MIN]; 2]; for t in [0.0, 1.0] { let (x, w, d) = o.shape.plan_at(t); let r = o.shape.reach(w, d); b[0] = [b[0][0].min(x - r.0), b[0][1].max(x + r.0)]; b[1] = [b[1][0].min(o.shape.y - r.1), b[1][1].max(o.shape.y + r.1)]; }
            if warps.iter().any(|w| (w.x - o.shape.x - o.shape.skew / 2.0).abs() < 1e-9 && (w.y - o.shape.y).abs() < 1e-9) { continue; }
            for d in 0..2 { let (m, r) = ((b[d][0] + b[d][1]) / 2.0, (b[d][1] - b[d][0]) / 2.0); for q in [r - depth, r + depth] { if q > 0.3 * r && m + q < [hx, hy][d] - 0.5 * depth && m - q > 0.5 * depth - [hx, hy][d] { fixed[d].extend([m - q, m + q]); } } } } }
        notes.dedup(); let lines = fixed.clone(); let index = |e: c64| e.norm().sqrt().clamp(1.0, 5.0); let step = |n: f64| 2.0 * PI / (n * cells) * order as f64;
        // Local refinement: the highest index met by a shape or layer at this coordinate.
        let local = |d: usize, v: f64| -> f64 { let mut n = if d == 2 { index(sc.eps_background(v)) } else { sc.layers.iter().map(|l| if l.eps.im > 1.0 || l.eps.re < 0.0 { 1.0 } else { index(l.eps) }).fold(index(sc.sup).max(if sc.sub.re < 0.0 { 1.0 } else { index(sc.sub) }), f64::max) };
            for o in &sc.objects { let q = &o.shape; let (mut lo, mut hi) = (f64::MAX, f64::MIN); if d == 2 { (lo, hi) = (o.z0, o.z0 + o.h); } else { for i in 0..=10 { let (x, w, dd) = q.plan_at(i as f64 / 10.0); let r = q.reach(w, dd); let (m, r) = if d == 0 { (x, r.0) } else { (q.y, r.1) }; lo = lo.min(m - r); hi = hi.max(m + r); } } let e = step(index(q.eps)); let turns: &[f64] = if cross && d < 2 { &[-1.0, 0.0, 1.0] } else { &[0.0] }; if turns.iter().any(|t| { let v = v + t * [sc.px, sc.py, 0.0][d]; v > lo - e * 0.5 && v < hi + e * 0.5 }) { n = n.max(index(q.eps)); } } step(n) };
        let mut scale = 1.0; let (ax, eps) = loop {
            let mut it = lines.iter().enumerate().map(|(d, f)| ruler(f.clone(), &|v| scale * local(d, v))); let (gx, gy, gz) = (it.next().unwrap(), it.next().unwrap(), it.next().unwrap()); let cost = (gx.len() * order + if body { 2 * np * order } else { 0 }) as f64 * (gy.len() * order + if body { 2 * np * order } else { 0 }) as f64 * (gz.len() * order) as f64;
            if cost > 420_000.0 { scale *= 1.05; if scale > 8.0 { return Err("The structure is too large for this method at any useful resolution.".into()); } continue; }
            let (_, kx, ky) = incident(sc); let ph = |k: f64, p: f64| (!body).then_some(k * p); break ((gx, ph(kx, sc.px)), (gy, ph(ky, sc.py)), gz) }.into_grid(order, np, thick, sc)?;
        if scale > 1.0 { notes.push(format!("The grid was coarsened {:.1} times to limit memory and time.", scale)); }
        let [x, y, z] = ax; let maps = Maps(warps); let mut lo = [f64::MAX; 3]; let mut hi = [f64::MIN; 3]; for d in 0..3 { lo[d] = hull[d].0; hi[d] = hull[d].1; } if cross { (lo[0], hi[0], lo[1], hi[1]) = (-hx, hx, -hy, hy); } for w in &maps.0 { for d in 0..2 { let m = [w.x, w.y][d]; lo[d] = lo[d].min(m - w.u[d]); hi[d] = hi[d].max(m + w.u[d]); } lo[2] = lo[2].min(w.z[0]); hi[2] = hi[2].max(w.z[3]); }
        let q = [&x, &y, &z]; let range: Range3 = std::array::from_fn(|d| { let c = &q[d].cuts; let e = 1e-6 * (c[c.len() - 1] - c[0]); (c.partition_point(|v| *v <= lo[d] + e).max(1) - 1, c.partition_point(|v| *v < hi[d] - e).min(c.len() - 1)) });
        let contrast = if order == 1 { cells_of(sc, &q, &range, &eps) } else { elements_of(sc, &q, &range, &eps, &maps) }; Ok((Grid { space: Space::new(order, x, y, z, eps, true), range, maps, contrast }, notes))
    }
    fn size(&self, d: usize) -> [usize; 3] { shape(&self.range, self.space.p, d) }
    /// Turns the line integral over edge i of the box into a field.
    fn weight(&self, a: usize, i: usize) -> f64 { let c = &self.space.ax[a].cuts; let i = self.range[a].0 + i; 1.0 / (c[i + 1] - c[i]) }
    fn start(&self, a: usize) -> usize { self.range[a].0 * self.space.p }
    /// Unknowns of a wave in the flat layers.
    fn sample(&self, sc: &Scene, w: &Wave) -> Vec3 {
        let p = self.space.p; let n = rule(p); std::array::from_fn(|d| { let s = self.size(d); let pts: Vec<Vec<Vec<(f64, f64)>>> = (0..3).map(|a| (0..s[a]).map(|i| if a == d { line(&self.space.ax[a], self.start(a) + i, n) } else { vec![(self.space.ax[a].node(self.start(a) + i), 1.0)] }).collect()).collect();
            let ph = |a: usize, k: f64| -> Vec<c64> { pts[a].iter().map(|q| q.iter().map(|(x, w)| cis(k * x) * *w).sum()).collect() }; let (px, py) = (ph(0, w.kx), ph(1, w.ky)); let pz: Vec<c64> = pts[2].iter().map(|q| q.iter().map(|(z, wt)| w.level(*z, sc.eps_background(*z))[d] * *wt).sum()).collect();
            let mut o = Vec::with_capacity(s[0] * s[1] * s[2]); for z in &pz { for y in &py { let f = z * y; for x in &px { o.push(f * x); } } } o })
    }
    /// Extra currents of the shapes for a field inside the box.
    fn currents(&self, e: &Vec3) -> Vec3 {
        match &self.contrast {
            Contrast::Cells(m, cross) => {
                let mut o: Vec3 = std::array::from_fn(|d| m[d].iter().zip(&e[d]).map(|(m, e)| m * e).collect()); let s: [[usize; 3]; 3] = std::array::from_fn(|d| self.size(d)); let n = [s[1][0], s[0][1], s[0][2]];
                for (i, k) in cross { let i = *i as usize; let id = [i % n[0], (i / n[0]) % n[1], i / (n[0] * n[1])]; let at: [Option<(usize, usize)>; 3] = std::array::from_fn(|d| (id[d] > 0 && id[d] + 1 < n[d]).then(|| { let b = (id[2] * s[d][1] + id[1]) * s[d][0] + id[0]; let step = [1, s[d][0], s[d][0] * s[d][1]][d]; (b - step, b) }));
                    let v: [c64; 3] = std::array::from_fn(|d| at[d].map_or(ZERO, |(a, b)| (self.weight(d, id[d] - 1) * e[d][a] + self.weight(d, id[d]) * e[d][b]) * 0.5)); let f = [k[0] * v[1] + k[1] * v[2], k[0] * v[0] + k[2] * v[2], k[1] * v[0] + k[2] * v[1]];
                    for d in 0..3 { if let Some((a, b)) = at[d] { o[d][a] += f[d] * self.weight(d, id[d] - 1) * 0.5; o[d][b] += f[d] * self.weight(d, id[d]) * 0.5; } } }
                o }
            Contrast::Elements { q, v, w, list } => {
                let p = self.space.p; let q = *q; let s: [[usize; 3]; 3] = std::array::from_fn(|d| self.size(d)); let mut o = zeros(&self.range, p); let at = |d: usize, i: [usize; 3]| (i[2] * s[d][1] + i[1]) * s[d][0] + i[0]; let nq = q * q * q; let mut buf = vec![]; let mut tmp = vec![];
                for b in list {
                    let dims = |d: usize, curl: bool| -> [usize; 3] { std::array::from_fn(|a| if (a == d) != curl { p } else { p + 1 }) }; let mut loc: [Vec<c64>; 3] = Default::default();
                    for d in 0..3 { let n = dims(d, false); for k in 0..n[2] { for j in 0..n[1] { let r = at(d, [b.at[0] * p, b.at[1] * p + j, b.at[2] * p + k]); loc[d].extend(&e[d][r..r + n[0]]); } } }
                    let tables = |d: usize, curl: bool| -> [(&Vec<Vec<f64>>, f64); 3] { std::array::from_fn(|a| if (a == d) != curl { (w, 2.0 / b.h[a]) } else { (v, 1.0) }) };
                    let mut run = |src: &[Vec<c64>; 3], curl: bool, mul: &dyn Fn(usize, [c64; 3]) -> [c64; 3]| -> [Vec<c64>; 3] {
                        let mut f: [Vec<c64>; 3] = Default::default(); for d in 0..3 { let t = tables(d, curl); let n = dims(d, curl); expand(&src[d], n, q, &t, false, &mut buf, &mut tmp); f[d] = buf.clone(); }
                        for i in 0..nq { let r = mul(i, [f[0][i], f[1][i], f[2][i]]); for d in 0..3 { f[d][i] = r[d]; } } for d in 0..3 { let t = tables(d, curl); expand(&f[d], dims(d, curl), q, &t, true, &mut buf, &mut tmp); f[d] = buf.clone(); } f };
                    let sym = |m: &[c64; 6], f: [c64; 3]| [m[0] * f[0] + m[3] * f[1] + m[4] * f[2], m[3] * f[0] + m[1] * f[1] + m[5] * f[2], m[4] * f[0] + m[5] * f[1] + m[2] * f[2]];
                    let mut r = run(&loc, false, &|i, f| sym(&b.eps[i], f));
                    if let Some(nu) = &b.nu {
                        let curl_of = |g: &mut dyn FnMut(usize, usize, usize, usize, f64)| for d in 0..3 { let (a, c1) = ((d + 1) % 3, (d + 2) % 3); let n = dims(d, true); let id = |n: [usize; 3], i: [usize; 3]| (i[2] * n[1] + i[1]) * n[0] + i[0]; let (na, nc) = (dims(a, false), dims(c1, false)); for k in 0..n[2] { for j in 0..n[1] { for i in 0..n[0] { let x = [i, j, k]; let h = id(n, x); let mut ua = x; ua[a] += 1; let mut uc = x; uc[c1] += 1; g(d, h, c1, id(nc, ua), 1.0); g(d, h, c1, id(nc, x), -1.0); g(d, h, a, id(na, uc), -1.0); g(d, h, a, id(na, x), 1.0); } } } };
                        let mut cu: [Vec<c64>; 3] = std::array::from_fn(|d| vec![ZERO; dims(d, true).iter().product()]); curl_of(&mut |d, h, e, i, s| cu[d][h] += loc[e][i] * s); let g = run(&cu, true, &|i, f| sym(&nu[i].map(c), f)); curl_of(&mut |d, h, e, i, s| r[e][i] -= g[d][h] * s);
                    }
                    for d in 0..3 { let n = dims(d, false); let mut c0 = 0; for k in 0..n[2] { for j in 0..n[1] { let t = at(d, [b.at[0] * p, b.at[1] * p + j, b.at[2] * p + k]); for i in 0..n[0] { o[d][t + i] += r[d][c0]; c0 += 1; } } } }
                } o }
        }
    }
    /// Heat inside the shapes, and the work that the incident light does there, from the field itself. Currents of the grid also hold the stretched surroundings, which count only when those absorb.
    fn work(&self, e: &Vec3, inc: &Wave) -> Option<(f64, f64)> {
        let Contrast::Elements { q, v, w, list } = &self.contrast else { return None }; let (p, q) = (self.space.p, *q); let g = gauss(q); let s: [[usize; 3]; 3] = std::array::from_fn(|d| self.size(d)); let (mut buf, mut tmp) = (vec![], vec![]); let (mut heat, mut done) = (0.0, 0.0);
        for b in list {
            let mut f: [Vec<c64>; 3] = Default::default(); for d in 0..3 { let n: [usize; 3] = std::array::from_fn(|a| if a == d { p } else { p + 1 }); let mut loc = vec![]; for k in 0..n[2] { for j in 0..n[1] { let r = ((b.at[2] * p + k) * s[d][1] + b.at[1] * p + j) * s[d][0] + b.at[0] * p; loc.extend(&e[d][r..r + n[0]]); } }
                let t: [(&Vec<Vec<f64>>, f64); 3] = std::array::from_fn(|a| if a == d { (w, 2.0 / b.h[a]) } else { (v, 1.0) }); expand(&loc, n, q, &t, false, &mut buf, &mut tmp); f[d] = buf.clone(); }
            let lo: [f64; 3] = std::array::from_fn(|a| self.space.ax[a].cuts[self.range[a].0 + b.at[a]]); let host = self.space.eps[self.range[2].0 + b.at[2]];
            for i in 0..q * q * q { let id = [i % q, (i / q) % q, i / (q * q)]; let u: [f64; 3] = std::array::from_fn(|a| lo[a] + b.h[a] * (g[id[a]].0 + 1.0) / 2.0); let wt = (0..3).map(|a| g[id[a]].1 * b.h[a] / 2.0).product::<f64>(); let mut m = b.eps[i];
                let j = if let Some(nu) = &b.nu { let n = nu[i].map(|x| x / wt); let n = [n[0] + 1.0, n[1] + 1.0, n[2] + 1.0, n[3], n[4], n[5]]; let t = [n[1] * n[2] - n[5] * n[5], n[0] * n[2] - n[4] * n[4], n[0] * n[1] - n[3] * n[3], n[4] * n[5] - n[3] * n[2], n[3] * n[5] - n[4] * n[1], n[3] * n[4] - n[0] * n[5]]; let det = n[0] * t[0] + n[3] * t[3] + n[4] * t[4]; for d in 0..6 { m[d] -= host * (wt * (t[d] / det - if d < 3 { 1.0 } else { 0.0 })); } self.maps.slope(u[0], u[1], u[2]) } else { [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]] };
                let f = [f[0][i], f[1][i], f[2][i]]; let c0 = [m[0] * f[0] + m[3] * f[1] + m[4] * f[2], m[3] * f[0] + m[1] * f[1] + m[5] * f[2], m[4] * f[0] + m[5] * f[1] + m[2] * f[2]]; let (x, y) = if b.nu.is_some() { self.maps.point(u[0], u[1], u[2]) } else { (u[0], u[1]) }; let l = inc.level(u[2], host); let ph = inc.phase(x, y);
                let e0: [c64; 3] = std::array::from_fn(|d| (l[0] * j[0][d] + l[1] * j[1][d] + if d == 2 { l[2] } else { ZERO }) * ph); for d in 0..3 { heat += (f[d].conj() * c0[d]).im; done += (e0[d].conj() * c0[d]).im; } }
        } Some((heat, done))
    }
    /// Currents as moments at points, with the background index there.
    fn moments(&self, sc: &Scene, y: &Vec3) -> Currents {
        let mut o = Currents::default(); let n = rule(self.space.p); for d in 0..3 { let s = self.size(d); let mut i0 = 0; for k in 0..s[2] { for j in 0..s[1] { for i in 0..s[0] { let v = y[d][i0]; i0 += 1; if v == ZERO { continue; } let id = [i, j, k]; let mut r: [f64; 3] = std::array::from_fn(|a| if a == d { 0.0 } else { self.space.ax[a].node(self.start(a) + id[a]) }); for (x, w) in line(&self.space.ax[d], self.start(d) + id[d], n) { r[d] = x; let mut p = [ZERO; 3]; p[d] = v * w; o.add(r, sc.eps_background(r[2]), p); } } } } } o
    }
    /// Scattered field of the currents y at sample points: all six components, NaN outside the grid.
    fn tap(&self, sc: &Scene, y: &Vec3, inc: &Wave, t: &mut Tap) {
        let s = &self.space; let p = s.p; let all: Range3 = std::array::from_fn(|a| (0, s.ax[a].count())); let e = s.respond(y, &self.range, &all); let n: [[usize; 3]; 3] = std::array::from_fn(|d| shape(&all, p, d)); let at = |d: usize, i: [usize; 3]| (i[2] * n[d][1] + i[1]) * n[d][0] + i[0];
        let find = |a: usize, v: f64| -> Option<(usize, f64)> { let l = &s.ax[a]; let i = l.cuts.partition_point(|c| *c <= v); if i == 0 || i > l.count() { if (v - l.cuts[l.count()]).abs() < 1e-9 { return Some((l.count() - 1, 1.0)); } return None; } let i = i - 1; if l.absorbing(i) { return None; } Some((i, 2.0 * (v - l.cuts[i]) / (l.cuts[i + 1] - l.cuts[i]) - 1.0)) };
        // Values and weights along one axis; on the lowest order edges are joined linearly to avoid steps in the picture.
        let basis = |a: usize, el: usize, x: f64, edge: bool| -> Vec<(usize, f64)> { let l = &s.ax[a]; let h = l.cuts[el + 1] - l.cuts[el]; if !edge { return l.el.v(x).into_iter().enumerate().map(|(i, v)| (el * p + i, v)).collect(); } if p > 1 { return l.el.w(x).into_iter().enumerate().map(|(i, v)| (el * p + i, v * 2.0 / h)).collect(); }
            let other = if x < 0.0 { el.checked_sub(1) } else { (el + 1 < l.count()).then_some(el + 1) }; match other { Some(q) if a != 2 || (s.eps[q] - s.eps[el]).norm() < 1e-12 => { let g = l.cuts[q + 1] - l.cuts[q]; let f = x.abs() * h / (h + g); vec![(el, (1.0 - f) / h), (q, f / g)] } _ => vec![(el, 1.0 / h)] } };
        for z in &t.z { let lz = inc.level(*z, sc.eps_background(*z)); for y in &t.y { for x in &t.x {
            let wrap = |v: f64, p: f64| if sc.kind == Kind::Body { (v, 0.0) } else { let k = (v / p + 0.5).floor(); (v - k * p, k * p) }; let ((x0, dx), (y0, dy)) = (wrap(*x, sc.px), wrap(*y, sc.py)); let w = self.maps.0.iter().find(|w| w.holds(x0, y0, *z)); let (u, v) = w.map_or((x0, y0), |w| w.back(x0, y0, *z));
            let (Some(a), Some(b), Some(d)) = (find(0, u), find(1, v), find(2, *z)) else { t.out.push([c(f64::NAN); 6]); continue }; let f = [a, b, d]; let nodes: [Vec<(usize, f64)>; 3] = std::array::from_fn(|a| basis(a, f[a].0, f[a].1, false)); let edges: [Vec<(usize, f64)>; 3] = std::array::from_fn(|a| basis(a, f[a].0, f[a].1, true));
            let sum = |l: [&Vec<(usize, f64)>; 3], g: &dyn Fn([usize; 3]) -> c64| -> c64 { let mut s = ZERO; for (k, wz) in l[2] { for (j, wy) in l[1] { for (i, wx) in l[0] { s += g([*i, *j, *k]) * (wx * wy * wz); } } } s };
            let mut o = [ZERO; 6]; for d in 0..3 { o[d] = sum(std::array::from_fn(|a| if a == d { &edges[a] } else { &nodes[a] }), &|i| e[d][at(d, i)]); let (a, b) = ((d + 1) % 3, (d + 2) % 3); o[3 + d] = -I * sum(std::array::from_fn(|q| if q == d { &nodes[q] } else { &edges[q] }), &|i| { let (mut ua, mut ub) = (i, i); ua[a] += 1; ub[b] += 1; e[b][at(b, ua)] - e[b][at(b, i)] - e[a][at(a, ub)] + e[a][at(a, i)] }); }
            // The wave of the flat layers belongs to grid coordinates too, so it is added before the map is undone.
            let ph = inc.phase(u, v); for q in 0..6 { o[q] += lz[q] * ph; } if w.is_some() { let j = self.maps.slope(u, v, *z); let det = j[0][0] * j[1][1] - j[0][1] * j[1][0]; let det = if det.abs() < 1e-6 { 1e-6 } else { det }; let (ex, ey) = ((o[0] * j[1][1] - o[1] * j[1][0]) / det, (o[1] * j[0][0] - o[0] * j[0][1]) / det); o[2] = o[2] - ex * j[0][2] - ey * j[1][2]; o[0] = ex; o[1] = ey; let h = [o[3], o[4], o[5]]; o[3] = (h[0] * j[0][0] + h[1] * j[0][1] + h[2] * j[0][2]) / det; o[4] = (h[0] * j[1][0] + h[1] * j[1][1] + h[2] * j[1][2]) / det; o[5] = h[2] / det; }
            let back = cis(inc.kx * dx + inc.ky * dy); t.out.push(o.map(|v| v * back)); } } }
    }
}
/// Interpolates coefficients to quadrature points (or, when `back`, sums weighted values into coefficients), one axis at a time.
fn expand(src: &[c64], n: [usize; 3], q: usize, t: &[(&Vec<Vec<f64>>, f64); 3], back: bool, out: &mut Vec<c64>, tmp: &mut Vec<c64>) {
    let mut dims = if back { [q; 3] } else { n }; out.clear(); out.extend_from_slice(src);
    for a in 0..3 { let to = if back { n[a] } else { q }; let from = dims[a]; let lo: usize = dims[..a].iter().product(); let hi: usize = dims[a + 1..].iter().product(); tmp.clear(); tmp.resize(lo * to * hi, ZERO); let (tab, f) = (t[a].0, t[a].1);
        for h in 0..hi { for i in 0..to { for j in 0..from { let w = f * if back { tab[j][i] } else { tab[i][j] }; let (x, y) = (&out[(h * from + j) * lo..(h * from + j + 1) * lo], &mut tmp[(h * to + i) * lo..(h * to + i + 1) * lo]); for (y, x) in y.iter_mut().zip(x) { *y += x * w; } } } } dims[a] = to; std::mem::swap(out, tmp); }
}
trait IntoGrid { fn into_grid(self, p: usize, np: usize, thick: f64, sc: &Scene) -> Result<([Line; 3], Vec<c64>), String>; }
impl IntoGrid for ((Vec<f64>, Option<f64>), (Vec<f64>, Option<f64>), Vec<f64>) {
    fn into_grid(self, p: usize, np: usize, thick: f64, sc: &Scene) -> Result<([Line; 3], Vec<c64>), String> {
        let z = Line::new(p, self.2, 0, thick, None, false)?; let eps = (0..z.count()).map(|e| sc.eps_background((z.cuts[e] + z.cuts[e + 1]) / 2.0)).collect(); Ok(([Line::new(p, self.0 .0, np, thick, self.0 .1, true)?, Line::new(p, self.1 .0, np, thick, self.1 .1, true)?, z], eps))
    }
}
fn cells_of(sc: &Scene, q: &[&Line; 3], r: &Range3, eps: &[c64]) -> Contrast {
    let at = |x: f64, y: f64, z: f64| sc.eps_in(x, y, z); let ends = |a: usize, i: usize, edge: bool| -> (f64, f64) { let c = &q[a].cuts; if edge { return (c[i], c[i + 1]); } (if i == 0 { c[0] } else { (c[i - 1] + c[i]) / 2.0 }, if i + 1 == c.len() { c[i] } else { (c[i] + c[i + 1]) / 2.0 }) };
    let m = std::array::from_fn(|d| { let s = shape(r, 1, d); let mut o = Vec::with_capacity(s[0] * s[1] * s[2]); for k in 0..s[2] { for j in 0..s[1] { for i in 0..s[0] { let id = [r[0].0 + i, r[1].0 + j, r[2].0 + k]; let b: [(f64, f64); 3] = std::array::from_fn(|a| ends(a, id[a], a == d));
        let (lo, hi) = (b.map(|b| b.0), b.map(|b| b.1)); let v = average(&at, lo, hi)[d]; let z = id[2]; let base = if d == 2 { eps[z] } else { let c = &q[2].cuts; let (h0, h1) = (c[z] - c[z - 1], c[z + 1] - c[z]); (eps[z - 1] * h0 + eps[z] * h1) / (h0 + h1) }; let mut m = ONE; for a in 0..3 { let h = b[a].1 - b[a].0; m *= if a == d { 1.0 / h } else { h }; } let v = (v - base) * m; o.push(if (v / m).norm() < 1e-10 { ZERO } else { v }); } } } o });
    let n = [r[0].1 - r[0].0 + 1, r[1].1 - r[1].0 + 1, r[2].1 - r[2].0 + 1]; let mut cross = vec![]; for k in 0..n[2] { for j in 0..n[1] { for i in 0..n[0] { let id = [r[0].0 + i, r[1].0 + j, r[2].0 + k]; let b: [(f64, f64); 3] = std::array::from_fn(|a| ends(a, id[a], false)); let v = average(&at, b.map(|b| b.0), b.map(|b| b.1)); let f: f64 = b.iter().map(|b| b.1 - b.0).product(); if v[3].norm() + v[4].norm() + v[5].norm() > 1e-10 { cross.push((((k * n[1] + j) * n[0] + i) as u32, [v[3] * f, v[4] * f, v[5] * f])); } } } }
    Contrast::Cells(m, cross)
}
fn elements_of(sc: &Scene, q: &[&Line; 3], r: &Range3, eps: &[c64], maps: &Maps) -> Contrast {
    let p = q[0].el.p; let rough = sc.objects.iter().any(|o| o.shape.plan != Plan::Rectangle || o.shape.turn.1 != 0.0 || o.shape.profile != Profile::Trapezoid); let n = p + if rough { 3 } else { 2 }; let g = gauss(n); let (v, w): (Vec<_>, Vec<_>) = g.iter().map(|(x, _)| (q[0].el.v(*x), q[0].el.w(*x))).unzip(); let mut list = vec![];
    for k in r[2].0..r[2].1 { for j in r[1].0..r[1].1 { for i in r[0].0..r[0].1 { let id = [i, j, k]; let lo: [f64; 3] = std::array::from_fn(|a| q[a].cuts[id[a]]); let h: [f64; 3] = std::array::from_fn(|a| q[a].cuts[id[a] + 1] - lo[a]); let mid: [f64; 3] = std::array::from_fn(|a| lo[a] + h[a] / 2.0); let warped = maps.0.iter().any(|w| w.holds(mid[0], mid[1], mid[2]));
        let b = eps[k]; let at = |x: f64, y: f64, z: f64| { let (px, py) = if warped { maps.point(x, y, z) } else { (x, y) }; sc.eps_in(px, py, z) };
        // An outline that passes through the element is averaged over the spacing of its nodes.
        let m0 = at(mid[0], mid[1], mid[2]); let cut = (0..125).any(|i| { let f = [i % 5, (i / 5) % 5, i / 25].map(|v| 0.002 + 0.249 * v as f64); at(lo[0] + h[0] * f[0], lo[1] + h[1] * f[1], lo[2] + h[2] * f[2]) != m0 });
        let (mut e, mut nu, mut any) = (vec![], vec![], warped); for (z, wz) in &g { for (y, wy) in &g { for (x, wx) in &g { let u = [lo[0] + h[0] * (x + 1.0) / 2.0, lo[1] + h[1] * (y + 1.0) / 2.0, lo[2] + h[2] * (z + 1.0) / 2.0]; let wt = wx * wy * wz * h[0] * h[1] * h[2] / 8.0;
            let s = if warped { maps.slope(u[0], u[1], u[2]) } else { [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]] }; let (a, b1, a3, d, f, d3) = (s[0][0], s[0][1], s[0][2], s[1][0], s[1][1], s[1][2]); let det = (a * f - b1 * d).max(1e-7);
            // Inverse of the slope matrix [[a, b, a3], [d, f, d3], [0, 0, 1]].
            let iv = [[f / det, -b1 / det, (b1 * d3 - f * a3) / det], [-d / det, a / det, (d * a3 - a * d3) / det], [0.0, 0.0, 1.0]];
            let m: [c64; 6] = if cut { let r = 0.5 / p as f64; let near = |s: f64| -> [f64; 3] { std::array::from_fn(|a| (u[a] + s * r * h[a]).clamp(lo[a], lo[a] + h[a])) }; average_as(&at, near(-1.0), near(1.0), &|g| std::array::from_fn(|c0| (0..3).map(|r| g[r] * iv[r][c0]).sum())) } else { [m0, m0, m0, ZERO, ZERO, ZERO] };
            let t = |p: usize, q: usize| -> c64 { let (x, y) = (iv[p], iv[q]); (m[0] * (x[0] * y[0]) + m[1] * (x[1] * y[1]) + m[2] * (x[2] * y[2]) + m[3] * (x[0] * y[1] + x[1] * y[0]) + m[4] * (x[0] * y[2] + x[2] * y[0]) + m[5] * (x[1] * y[2] + x[2] * y[1])) * det };
            let v = [(t(0, 0) - b) * wt, (t(1, 1) - b) * wt, (t(2, 2) - b) * wt, t(0, 1) * wt, t(0, 2) * wt, t(1, 2) * wt]; any |= v.iter().any(|v| *v != ZERO); e.push(v);
            if warped { nu.push([((a * a + d * d) / det - 1.0) * wt, ((b1 * b1 + f * f) / det - 1.0) * wt, ((a3 * a3 + d3 * d3 + 1.0) / det - 1.0) * wt, (a * b1 + d * f) / det * wt, (a * a3 + d * d3) / det * wt, (b1 * a3 + f * d3) / det * wt]); } } } }
        if any { list.push(Block { at: [i - r[0].0, j - r[1].0, k - r[2].0], h, eps: e, nu: warped.then_some(nu) }); } } } }
    Contrast::Elements { q: n, v, w, list }
}

/// Shared by both methods: solve for the currents of the shapes, then find all powers from them.
pub fn solve(sc: &Scene, order: usize, cells: f64, set: &Settings, rq: Option<&FieldRequest>, tap: Option<&mut Tap>) -> Result<Outcome, String> {
    let reach = tap.as_ref().map_or((0.0, 0.0), |t| t.z.iter().fold((0.0, 0.0), |a: (f64, f64), z| (a.0.max(-z), a.1.max(z - sc.height)))); let reach = rq.map_or(reach, |r| (reach.0.max(r.above * sc.k0), reach.1.max(r.below * sc.k0))); let (g, notes) = Grid::new(sc, order, cells, set, reach)?; let inc = Wave::incident(sc, &flat(sc)); let e0 = g.sample(sc, &inc); let b = join(&g.currents(&e0)); let n = b.len();
    let (y, steps, left) = gmres(&b, 1e-5, 500, 24_000_000, |v| { let e = g.space.respond(&split(v, &e0), &g.range, &g.range); let mut o = join(&g.currents(&e)); for v in &mut o { *v = -*v; } o });
    if !left.is_finite() { return Err("The iterative solver failed.".into()); } let y = split(&y, &e0); let mut e = g.space.respond(&y, &g.range, &g.range); for d in 0..3 { for (e, b) in e[d].iter_mut().zip(&e0[d]) { *e += b; } }
    let mut cur = g.moments(sc, &y); let own = |a: &Vec3| -> f64 { a.iter().flatten().zip(y.iter().flatten()).map(|(a, y)| (a.conj() * y).im).sum() }; cur.absorption = own(&e); cur.extinction = own(&e0); if !g.maps.0.is_empty() && g.space.eps.iter().any(|e| e.im > 1e-9) { if let Some((heat, done)) = g.work(&e, &inc) { cur.absorption = heat; if sc.kind == Kind::Body { cur.extinction = done; } } }
    let mut o = finish(sc, &cur, n); o.notes.extend(notes); o.notes.push(format!("{steps} solver steps.")); if order == 1 && sc.curved_metal() { o.notes.push("Curved metal surfaces converge slowly on this grid. Finite elements follow them better.".into()); } if left > 1.1e-5 { o.notes.push(format!("The solver stopped with a remaining error of {:.1e}.", left)); }
    if let Some(rq) = rq { o.field = Some(picture(sc, rq, sc.px, sc.py, |t| g.tap(sc, &y, &inc, t))); } if let Some(t) = tap { g.tap(sc, &y, &inc, t); } Ok(o)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn one(profile: &str, res: f64) -> (f64, f64) {
        let j = format!(r#"{{"kind":"body","wavelength":600,"period":900,"periodY":900,"superstrate":"a","substrate":"a","materials":{{"a":{{"kind":"constant","n":1}},"g":{{"kind":"constant","n":2}}}},"layers":[{{"thickness":200,"material":"a","shapes":[{{"material":"g","profile":"{profile}","plan":"ellipse","width":200,"topWidth":200,"depth":200,"topDepth":200}}]}}]}}"#); let sc = serde_json::from_str::<SceneInput>(&j).unwrap().resolve().unwrap();
        let (g, _) = Grid::new(&sc, 3, res, &Settings::default(), (0.0, 0.0)).unwrap(); let Contrast::Elements { q, list, .. } = &g.contrast else { panic!() }; let r = gauss(*q); let mut v = 0.0;
        for b in list { for (i, _) in b.eps.iter().enumerate() { let id = [i % q, (i / q) % q, i / (q * q)]; let u: [f64; 3] = std::array::from_fn(|a| { let c = &g.space.ax[a].cuts; let e = g.range[a].0 + b.at[a]; c[e] + (c[e + 1] - c[e]) * (r[id[a]].0 + 1.0) / 2.0 }); let w = r[id[0]].1 * r[id[1]].1 * r[id[2]].1 * b.h.iter().product::<f64>() / 8.0; let (x, y) = g.maps.point(u[0], u[1], u[2]); let s = g.maps.slope(u[0], u[1], u[2]); if (sc.eps_in(x, y, u[2]) - 4.0).norm() < 1e-9 { v += w * (s[0][0] * s[1][1] - s[0][1] * s[1][0]); } } }
        (v / sc.k0.powi(3), if profile == "ellipse" { PI / 6.0 * 8e6 } else { PI / 4.0 * 8e6 })
    }
    #[test]
    fn the_grid_keeps_the_volume() { for (p, tol) in [("trapezoid", 1e-6), ("ellipse", 2e-3)] { for res in [8.0, 16.0] { let (v, e) = one(p, res); println!("{p} {res}: {:.6}", v / e); assert!((v / e - 1.0).abs() < tol, "{p} at {res}: {:.5}", v / e); } } }
}
