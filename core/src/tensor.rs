//! Curl-conforming elements on a tensor-product grid, with a direct solver for the flat layers around the shapes.
//!
//! Along each axis there are two spaces: V holds values at Gauss–Lobatto nodes, W holds line integrals between them, and the derivative V → W is exact.
//! Order 1 is the staggered Yee grid; higher orders are spectral elements. In flat layers the 3D problem separates into 1D ones, so the
//! response of the layers to any current costs a few matrix products. The shapes enter as a correction, solved with GMRES for unknowns inside them only.
use crate::math::*;
use faer::{prelude::*, linalg::matmul::matmul, Accum, Par};
use std::f64::consts::PI;

/// Values and line-integral functions of order p on [−1, 1].
pub struct Element { pub p: usize, pub nodes: Vec<f64>, pub weights: Vec<f64>, bary: Vec<f64> }
impl Element {
    pub fn new(p: usize) -> Element {
        // Gauss–Lobatto nodes: ends and the zeros of P'_p.
        let leg = |x: f64| { let (mut a, mut b) = (1.0, x); if p == 0 { return (1.0, 0.0); } for k in 2..=p { let t = ((2 * k - 1) as f64 * x * b - (k - 1) as f64 * a) / k as f64; a = b; b = t; } (b, a) };
        let nodes: Vec<f64> = (0..=p).map(|i| { if i == 0 { return -1.0; } if i == p { return 1.0; } let mut x = -(PI * i as f64 / p as f64).cos(); for _ in 0..60 { let (l, m) = leg(x); let dx = (x * l - m) / ((p + 1) as f64 * l); x -= dx; if dx.abs() < 1e-15 { break; } } x }).collect();
        let weights = nodes.iter().map(|x| 2.0 / ((p * (p + 1)) as f64 * leg(*x).0.powi(2))).collect(); let bary = (0..=p).map(|i| (0..=p).filter(|j| *j != i).map(|j| 1.0 / (nodes[i] - nodes[j])).product()).collect(); Element { p, nodes, weights, bary }
    }
    /// Nodal functions at x.
    pub fn v(&self, x: f64) -> Vec<f64> { (0..=self.p).map(|i| self.bary[i] * (0..=self.p).filter(|j| *j != i).map(|j| x - self.nodes[j]).product::<f64>()).collect() }
    fn dv(&self, x: f64) -> Vec<f64> { (0..=self.p).map(|i| self.bary[i] * (0..=self.p).filter(|j| *j != i).map(|l| (0..=self.p).filter(|j| *j != i && *j != l).map(|j| x - self.nodes[j]).product::<f64>()).sum::<f64>()).collect() }
    /// Functions with unit integral over one node interval and none over the others, per unit of the reference coordinate.
    pub fn w(&self, x: f64) -> Vec<f64> { let d = self.dv(x); let mut s = 0.0; (0..self.p).map(|i| { s -= d[i]; s }).collect() }
}

/// One axis of the grid.
pub struct Line { pub el: Element, pub cuts: Vec<f64>, /** Coordinate stretch in absorbing elements: strength at the outer end, and direction. */ pml: Vec<(f64, f64, f64)>, pub phase: Option<f64>, /** Modes at nodes and on edges, and the transforms from currents to modes. */ pub tv: CMat, pub tw: CMat, sv: CMat, sw: CMat, pub k: Vec<c64> }
impl Line {
    pub fn count(&self) -> usize { self.cuts.len() - 1 }
    /// Number of nodes, both ends included, and of edges.
    pub fn sizes(&self) -> (usize, usize) { let n = self.count() * self.el.p; (n + 1, n) }
    fn size(&self, e: usize) -> f64 { self.cuts[e + 1] - self.cuts[e] }
    pub fn node(&self, i: usize) -> f64 { let e = (i / self.el.p).min(self.count() - 1); self.cuts[e] + self.size(e) * (self.el.nodes[i - e * self.el.p] + 1.0) / 2.0 }
    pub fn stretch(&self, e: usize, t: f64) -> c64 { let (s, a, b) = self.pml[e]; if s == 0.0 { return ONE; } let d = a + (b - a) * (t + 1.0) / 2.0; c64::new(1.0 + 2.0 * d.powi(3), s * d * d) }
    pub fn absorbing(&self, e: usize) -> bool { self.pml[e].0 != 0.0 }
    /// Mass of the nodes (diagonal) and of the edges of one element (block), each weighted by `f`.
    fn node_mass(&self, f: &dyn Fn(usize) -> c64) -> Vec<c64> { let p = self.el.p; let mut m = vec![ZERO; self.sizes().0]; for e in 0..self.count() { for i in 0..=p { m[e * p + i] += f(e) * self.stretch(e, self.el.nodes[i]) * (self.el.weights[i] * self.size(e) / 2.0); } } m }
    fn edge_mass(&self, e: usize) -> Vec<Vec<c64>> { let p = self.el.p; let j = self.size(e) / 2.0; if p == 1 { return vec![vec![(self.stretch(e, 0.0) * 2.0 * j).inv()]]; }
        let mut m = vec![vec![ZERO; p]; p]; for (x, w) in gauss(p + 3) { let f = self.el.w(x); let s = self.stretch(e, x).inv() * (w / j); for a in 0..p { for b in 0..p { m[a][b] += s * (f[a] * f[b]); } } } m }
    /// Absorbing ends (phase none) with `np` elements on each side, or a periodic cell with a Bloch phase over its length.
    pub fn new(p: usize, inner: Vec<f64>, np: usize, thick: f64, phase: Option<f64>, solve_modes: bool) -> Result<Line, String> {
        let mut cuts = vec![]; let mut pml = vec![]; let (a, b) = (inner[0], *inner.last().unwrap()); let sigma = 14.0 / thick.max(1e-9); let np = if phase.is_some() { 0 } else { np };
        for i in (1..=np).rev() { cuts.push(a - thick * i as f64 / np as f64); pml.push((sigma, i as f64 / np as f64, (i - 1) as f64 / np as f64)); } cuts.extend(&inner); pml.extend(vec![(0.0, 0.0, 0.0); inner.len() - 1]);
        for i in 1..=np { cuts.push(b + thick * i as f64 / np as f64); pml.push((sigma, (i - 1) as f64 / np as f64, i as f64 / np as f64)); }
        let z: CMat = Mat::zeros(0, 0); let mut l = Line { el: Element::new(p), cuts, pml, phase, tv: z.clone(), tw: z.clone(), sv: z.clone(), sw: z, k: vec![] }; if solve_modes { l.modes()?; } Ok(l)
    }
    fn modes(&mut self) -> Result<(), String> {
        let p = self.el.p; let (nv, nw) = self.sizes(); let mass = self.node_mass(&|_| ONE); let blocks: Vec<_> = (0..self.count()).map(|e| self.edge_mass(e)).collect(); let ph = self.phase.map(cis);
        // Independent nodes: all but the last in a periodic cell, the inner ones otherwise.
        let (first, n) = if ph.is_some() { (0, nw) } else { (1, nw - 1) }; let own = |i: usize| -> Option<(usize, c64)> { match ph { Some(f) => Some(if i == nw { (0, f) } else { (i, ONE) }), None => (i > 0 && i < nw).then(|| (i - 1, ONE)) } };
        let mut m = vec![ZERO; n]; for i in 0..nv { if let Some((a, _)) = own(i) { m[a] += mass[i]; } } let root: Vec<c64> = m.iter().map(|v| v.sqrt().inv()).collect(); let mut s: CMat = Mat::zeros(n, n);
        for (e, b) in blocks.iter().enumerate() { for i in 0..p { for j in 0..p { for (a, sa) in [(0, -1.0), (1, 1.0)] { for (d, sd) in [(0, -1.0), (1, 1.0)] { if let (Some((r, fr)), Some((q, fq))) = (own(e * p + i + a), own(e * p + j + d)) { s[(r, q)] += b[i][j] * fr.conj() * fq * root[r] * root[q] * (sa * sd); } } } } } }
        let (lam, mut u) = if ph.is_some() { eig_hermitian(&s)? } else { eig(&s)? }; if ph.is_none() { for j in 0..n { let q: c64 = (0..n).map(|i| u[(i, j)] * u[(i, j)]).sum(); let q = q.sqrt().inv(); for i in 0..n { u[(i, j)] *= q; } } }
        let extra = nw - n; let mut tv: CMat = Mat::zeros(nv, nw); let mut tw: CMat = Mat::zeros(nw, nw); let mut k = vec![ZERO; nw];
        for j in 0..n { for i in 0..nv { if let Some((a, f)) = own(i) { tv[(i, j + extra)] = u[(a, j)] * root[a] * f; } } // Rounding hides the slowest wave of a periodic cell behind the fastest one, so its wave number comes from its own slope.
            let slow = j == 0 && ph.is_some(); let q = if slow { let d: Vec<c64> = (0..nw).map(|i| tv[(i + 1, j + extra)] - tv[(i, j + extra)]).collect(); let mut s = 0.0; for (e, b) in blocks.iter().enumerate() { for r in 0..p { for t in 0..p { s += (d[e * p + r].conj() * b[r][t] * d[e * p + t]).re; } } } c(s.max(0.0).sqrt()) } else { wave_sqrt(lam[j]) };
            let flat = if slow { self.phase.is_some_and(|f| f.abs() < 1e-9) } else { ph.is_none() && q.norm() < 1e-6 }; k[j + extra] = if flat { ZERO } else { q }; for i in 0..nw { tw[(i, j + extra)] = if flat { ONE } else { (tv[(i + 1, j + extra)] - tv[(i, j + extra)]) / q }; } }
        if extra == 1 { for i in 0..nw { tw[(i, 0)] = ONE; } } let _ = first;
        // The mode without a node partner is the one whose flux is the same everywhere.
        for j in 0..nw { if k[j] == ZERO { for (e, b) in blocks.iter().enumerate() { let v = inv(&Mat::from_fn(p, p, |r, s| b[r][s])); for r in 0..p { tw[(e * p + r, j)] = (0..p).map(|s| v[(r, s)]).sum(); } }
            let mut q = ZERO; for (e, b) in blocks.iter().enumerate() { for r in 0..p { for s in 0..p { let (x, y) = (tw[(e * p + r, j)], tw[(e * p + s, j)]); q += b[r][s] * if ph.is_some() { x.conj() } else { x } * y; } } } let q = q.sqrt().inv(); for i in 0..nw { tw[(i, j)] *= q; } } }
        let star = |m: &CMat| -> CMat { if ph.is_some() { m.adjoint().to_owned() } else { m.transpose().to_owned() } }; self.sv = star(&tv); self.sw = star(&tw); self.tv = tv; self.tw = tw; self.k = k; Ok(())
    }
}
pub fn eig_hermitian(m: &CMat) -> Result<(Vec<c64>, CMat), String> { let e = m.self_adjoint_eigen(faer::Side::Lower).map_err(|e| format!("The eigenvalue solver did not converge ({e:?})."))?; Ok(((0..m.nrows()).map(|i| c(e.S().column_vector()[i].re)).collect(), e.U().to_owned())) }

/// Range of elements along each axis.
pub type Range3 = [(usize, usize); 3];
/// One component per vector: Ex on edges in x and nodes in y and z, and so on. The first index runs fastest.
pub type Vec3 = [Vec<c64>; 3];
/// Position and number of unknowns of component d along axis a for a range of elements.
fn extent(r: &Range3, p: usize, d: usize, a: usize) -> (usize, usize) { let (s, e) = (r[a].0 * p, r[a].1 * p); (s, if a == d { e - s } else { e - s + 1 }) }
pub fn shape(r: &Range3, p: usize, d: usize) -> [usize; 3] { std::array::from_fn(|a| extent(r, p, d, a).1) }
pub fn zeros(r: &Range3, p: usize) -> Vec3 { std::array::from_fn(|d| vec![ZERO; shape(r, p, d).iter().product()]) }

pub struct Space { pub p: usize, pub ax: [Line; 3], pub eps: Vec<c64>, /** Unknown nodes along z, and the first of them. */ nz: usize, off: usize, /** Banded factors of the vertical problems: transverse and longitudinal, by pair of modes. */ ft: Vec<c64>, fl: Vec<c64>, unedge: Vec<CMat> }
fn band(a: &mut [c64], n: usize, p: usize) { // Symmetric LDLᵀ in place; a[i·(p+1)+j] is the entry (i, i−j), the pivot is stored inverted.
    let w = p + 1; for i in 0..n { for j in (0..=p.min(i)).rev() { let k = i - j; let mut s = a[i * w + j]; for l in i.saturating_sub(p)..k { if k - l <= p { s -= a[i * w + i - l] * a[k * w + k - l] * a[l * w]; } } a[i * w + j] = if j == 0 { s.inv() } else { s }; } }
    for i in 0..n { for j in 1..=p.min(i) { let d = a[(i - j) * w]; a[i * w + j] *= d; } }
}
fn band_solve(a: &[c64], n: usize, p: usize, x: &mut [c64]) { let w = p + 1; for i in 0..n { let mut s = x[i]; for j in 1..=p.min(i) { s -= a[i * w + j] * x[i - j]; } x[i] = s; } for i in 0..n { x[i] *= a[i * w]; } for i in (0..n).rev() { let s = x[i]; for j in 1..=p.min(i) { x[i - j] -= a[i * w + j] * s; } } }
fn product(a: MatRef<c64>, b: MatRef<c64>) -> CMat { let mut o: CMat = Mat::zeros(a.nrows(), b.ncols()); matmul(o.as_mut(), Accum::Replace, a, b, ONE, Par::Seq); o }
fn view(v: &[c64], r: usize, k: usize) -> MatRef<'_, c64> { MatRef::from_column_major_slice(v, r, k) }

impl Space {
    /// `eps` gives the permittivity of the flat layers in each element of the vertical axis. With `open` ends every lateral mode leaves the grid exactly, at any angle.
    pub fn new(p: usize, x: Line, y: Line, z: Line, eps: Vec<c64>, open: bool) -> Space {
        let off = if open { 0 } else { 1 }; let n = z.sizes().0 - 2 * off; let ends = [(0, eps[0]), (n - 1, eps[eps.len() - 1])]; let w = p + 1; let (mx, my) = (x.k.len(), y.k.len()); let edge: Vec<_> = (0..z.count()).map(|e| z.edge_mass(e)).collect(); let unedge = edge.iter().map(|b| inv(&Mat::from_fn(p, p, |i, j| b[i][j]))).collect(); let mass = z.node_mass(&|_| ONE); let me = z.node_mass(&|e| eps[e]);
        let (mut ft, mut fl) = (vec![ZERO; mx * my * n * w], vec![ZERO; mx * my * n * w]);
        for j in 0..my { for i in 0..mx { let kt = x.k[i] * x.k[i] + y.k[j] * y.k[j]; let at = (j * mx + i) * n * w; let (t, l) = (&mut ft[at..at + n * w], &mut fl[at..at + n * w]);
            for (e, b) in edge.iter().enumerate() { let g = eps[e] / shy(eps[e] - kt); for a in 0..p { for d in 0..p { for (u, su) in [(0, -1.0), (1, 1.0)] { for (v, sv) in [(0, -1.0), (1, 1.0)] { let (r, q) = (e * p + a + u, e * p + d + v); if r < off || q < off || r >= n + off || q >= n + off || q > r { continue; } let s = b[a][d] * (su * sv); t[(r - off) * w + r - q] += s; l[(r - off) * w + r - q] += s * g; } } } } }
            for r in 0..n { t[r * w] += kt * mass[r + off] - me[r + off]; l[r * w] -= me[r + off]; } if open { for (r, e) in ends { let g = wave_sqrt(shy(e - kt)); t[r * w] -= I * g; l[r * w] -= I * e / g; } } band(t, n, p); band(l, n, p); } }
        Space { p, ax: [x, y, z], eps, nz: n, off, ft, fl, unedge }
    }
    /// Field of the flat layers with the current f in the range `from`, evaluated in the range `to`.
    pub fn respond(&self, f: &Vec3, from: &Range3, to: &Range3) -> Vec3 {
        let p = self.p; let [x, y, z] = &self.ax; let (mx, my) = (x.k.len(), y.k.len()); let off = self.off; let nz = [self.nz + 2 * off, self.nz + 2 * off, self.nz + 2 * off - 1];
        // To modes in x and y. Each component becomes (mode x, mode y) by depth.
        let modal: Vec<Vec<c64>> = (0..3).map(|d| { let [nx, ny, nl] = shape(from, p, d); let (ox, oy, oz) = (extent(from, p, d, 0).0, extent(from, p, d, 1).0, extent(from, p, d, 2).0); let (sx, sy) = (if d == 0 { &x.sw } else { &x.sv }, if d == 1 { &y.sw } else { &y.sv });
            let a = product(sx.as_ref().subcols(ox, nx), view(&f[d], nx, ny * nl)); let s = sy.as_ref().subcols(oy, ny); let mut o = vec![ZERO; mx * my * nz[d]]; for l in 0..nl { let b = product(a.as_ref().subcols(l * ny, ny), s.transpose()); let at = (oz + l) * mx * my; for j in 0..my { for i in 0..mx { o[at + j * mx + i] = b[(i, j)]; } } } o }).collect();
        let mut out: Vec<Vec<c64>> = nz.iter().map(|n| vec![ZERO; mx * my * n]).collect(); let n = self.nz; let w = p + 1; let mm = mx * my; let (mut t, mut l, mut ez, mut g) = (vec![ZERO; n], vec![ZERO; n], vec![ZERO; nz[2]], vec![ZERO; p]);
        for j in 0..my { for i in 0..mx { let m = j * mx + i; let (kx, ky) = (x.k[i], y.k[j]); let k2 = kx * kx + ky * ky; let kt = k2.sqrt(); let (co, si) = if kt.norm() < 1e-9 { (ONE, ZERO) } else { (kx / kt, ky / kt) };
            for r in 0..n { let (a, b) = (modal[0][(r + off) * mm + m], modal[1][(r + off) * mm + m]); l[r] = co * a + si * b; t[r] = co * b - si * a; }
            for e in 0..z.count() { let q = shy(k2 - self.eps[e]).inv(); for a in 0..p { let v = q * modal[2][(e * p + a) * mm + m]; ez[e * p + a] = v; let v = kt * v; if e * p + a >= off { l[e * p + a - off] -= v; } if e * p + a + 1 - off < n { l[e * p + a + 1 - off] += v; } } }
            let at = m * n * w; band_solve(&self.ft[at..at + n * w], n, p, &mut t); band_solve(&self.fl[at..at + n * w], n, p, &mut l);
            for r in 0..n { out[0][(r + off) * mm + m] = co * l[r] - si * t[r]; out[1][(r + off) * mm + m] = si * l[r] + co * t[r]; }
            for e in 0..z.count() { let q = kt / shy(k2 - self.eps[e]); for a in 0..p { g[a] = (0..p).map(|b| self.unedge[e][(a, b)] * ez[e * p + b]).sum(); } for a in 0..p { let r = e * p + a; let (lo, hi) = (if r >= off { l[r - off] } else { ZERO }, if r + 1 - off < n { l[r + 1 - off] } else { ZERO }); out[2][r * mm + m] = g[a] + q * (hi - lo); } } } }
        std::array::from_fn(|d| { let [nx, ny, nl] = shape(to, p, d); let (ox, oy, oz) = (extent(to, p, d, 0).0, extent(to, p, d, 1).0, extent(to, p, d, 2).0); let (tx, ty) = (if d == 0 { &x.tw } else { &x.tv }, if d == 1 { &y.tw } else { &y.tv }); let ty = ty.as_ref().subrows(oy, ny); let mut b = vec![ZERO; mx * ny * nl];
            for l in 0..nl { let s = product(view(&out[d][(oz + l) * mm..(oz + l + 1) * mm], mx, my), ty.transpose()); for j in 0..ny { for i in 0..mx { b[(l * ny + j) * mx + i] = s[(i, j)]; } } }
            let o = product(tx.as_ref().subrows(ox, nx), view(&b, mx, ny * nl)); let mut v = Vec::with_capacity(nx * ny * nl); for j in 0..ny * nl { for i in 0..nx { v.push(o[(i, j)]); } } v })
    }
    /// The residual of the equations of the flat layers, for tests.
    #[cfg(test)]
    fn apply(&self, e: &Vec3, all: &Range3) -> Vec3 {
        let p = self.p; let q = &self.ax; let mut o = zeros(all, p); let s: [[usize; 3]; 3] = std::array::from_fn(|d| shape(all, p, d)); let at = |d: usize, i: [usize; 3]| (i[2] * s[d][1] + i[1]) * s[d][0] + i[0];
        let mass: Vec<Vec<c64>> = q.iter().map(|l| l.node_mass(&|_| ONE)).collect(); let me = q[2].node_mass(&|e| self.eps[e]); let edge: Vec<Vec<_>> = q.iter().map(|l| (0..l.count()).map(|e| l.edge_mass(e)).collect()).collect();
        for d in 0..3 { let (a, b) = ((d + 1) % 3, (d + 2) % 3); // Curl component d lives on edges along a and b.
            let mut n = [0; 3]; n[d] = s[a][d]; n[a] = s[a][a]; n[b] = s[b][b]; for i2 in 0..n[2] { for i1 in 0..n[1] { for i0 in 0..n[0] { let i = [i0, i1, i2]; let up = |i: [usize; 3], x: usize| { let mut j = i; j[x] += 1; j };
                let curl = |i: [usize; 3]| e[b][at(b, up(i, a))] - e[b][at(b, i)] - e[a][at(a, up(i, b))] + e[a][at(a, i)]; let (ea, eb) = (i[a] / p, i[b] / p); let mut h = ZERO; for u in 0..p { for v in 0..p { let mut j = i; j[a] = ea * p + u; j[b] = eb * p + v; h += edge[a][ea][i[a] % p][u] * edge[b][eb][i[b] % p][v] * curl(j); } } h *= mass[d][i[d]];
                o[b][at(b, up(i, a))] += h; o[b][at(b, i)] -= h; o[a][at(a, up(i, b))] -= h; o[a][at(a, i)] += h; } } } }
        for d in 0..3 { let (a, b) = ((d + 1) % 3, (d + 2) % 3); for i2 in 0..s[d][2] { for i1 in 0..s[d][1] { for i0 in 0..s[d][0] { let i = [i0, i1, i2]; let ed = i[d] / p; let mut v = ZERO; for u in 0..p { let mut j = i; j[d] = ed * p + u; v += edge[d][ed][i[d] % p][u] * e[d][at(d, j)]; } let mut f = ONE; for x in [a, b] { f *= if x == 2 { me[i[2]] } else { mass[x][i[x]] }; } if d == 2 { f *= self.eps[i[2] / p]; } o[d][at(d, i)] -= v * f; } } } } o
    }
}
fn shy(v: c64) -> c64 { if v.norm() < 1e-9 { c64::new(0.0, 1e-9) } else { v } }

/// Solves x + A x = b with GMRES. Returns the solution, the number of steps and the relative residual.
pub fn gmres(b: &[c64], tol: f64, max: usize, room: usize, mut a: impl FnMut(&[c64]) -> Vec<c64>) -> (Vec<c64>, usize, f64) {
    let n = b.len(); let norm = |v: &[c64]| v.iter().map(|x| x.norm_sqr()).sum::<f64>().sqrt(); let nb = norm(b); let mut x = vec![ZERO; n]; if nb == 0.0 { return (x, 0, 0.0); } let cycle = (room / n.max(1)).clamp(12, 400); let mut done = 0; let mut r = b.to_vec();
    loop {
        let beta = norm(&r); if beta / nb < tol || done >= max { return (x, done, beta / nb); }
        let mut q: Vec<Vec<c64>> = vec![r.iter().map(|v| v / beta).collect()]; let mut h: Vec<Vec<c64>> = vec![]; let mut rot: Vec<(c64, c64)> = vec![]; let mut g = vec![c(beta)];
        while h.len() < cycle && done < max {
            let last = q.last().unwrap(); let mut w = a(last); for (w, v) in w.iter_mut().zip(last) { *w += v; } done += 1; let mut col = vec![ZERO; q.len()];
            for _ in 0..2 { for (s, v) in col.iter_mut().zip(&q) { let d: c64 = v.iter().zip(&w).map(|(v, w)| v.conj() * w).sum(); *s += d; for (w, v) in w.iter_mut().zip(v) { *w -= d * v; } } }
            let nw = norm(&w); for (i, (cs, sn)) in rot.iter().enumerate() { let (a, b) = (col[i], col[i + 1]); col[i] = cs.conj() * a + sn.conj() * b; col[i + 1] = cs * b - sn * a; }
            let k = h.len(); let d = (col[k].norm_sqr() + nw * nw).sqrt(); let (cs, sn) = (col[k] / d, c(nw / d)); col[k] = c(d); rot.push((cs, sn)); let gk = g[k]; g[k] = cs.conj() * gk; g.push(-sn * gk); h.push(col); if g[k + 1].norm() / nb < tol * 0.7 || nw < 1e-300 { break; } q.push(w.iter().map(|v| v / nw).collect());
        }
        let k = h.len(); let mut y = vec![ZERO; k]; for i in (0..k).rev() { let mut s = g[i]; for j in i + 1..k { s -= h[j][i] * y[j]; } y[i] = s / h[i][i]; } for (y, v) in y.iter().zip(&q) { for (x, v) in x.iter_mut().zip(v) { *x += y * v; } }
        let ax = a(&x); r = (0..n).map(|i| b[i] - x[i] - ax[i]).collect();
    }
}
pub fn join(v: &Vec3) -> Vec<c64> { v.iter().flatten().copied().collect() }
pub fn split(v: &[c64], like: &Vec3) -> Vec3 { let (a, b) = (like[0].len(), like[1].len()); [v[..a].to_vec(), v[a..a + b].to_vec(), v[a + b..].to_vec()] }

/// Lines of a grid: passes through every fixed value, with cells no larger than `size` at their middle and growing gradually.
pub fn ruler(mut fixed: Vec<f64>, size: &dyn Fn(f64) -> f64) -> Vec<f64> {
    fixed.sort_by(f64::total_cmp); let total = fixed[fixed.len() - 1] - fixed[0]; fixed.dedup_by(|a, b| (*a - *b).abs() < 1e-7 * total.max(1e-9)); let mut o = vec![fixed[0]];
    for w in fixed.windows(2) { let m = 64; let mut acc = vec![0.0]; for i in 0..m { let x = w[0] + (w[1] - w[0]) * (i as f64 + 0.5) / m as f64; acc.push(acc[i] + (w[1] - w[0]) / m as f64 / size(x)); } let n = (acc[m] - 1e-6).ceil().max(1.0) as usize; for k in 1..n { let t = acc[m] * k as f64 / n as f64; let i = acc.partition_point(|v| *v < t).max(1); o.push(w[0] + (w[1] - w[0]) * ((i - 1) as f64 + (t - acc[i - 1]) / (acc[i] - acc[i - 1])) / m as f64); } o.push(w[1]); } o
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn layers_are_inverted_exactly() {
        for p in [1usize, 2, 3] { for periodic in [false, true] {
            let grid = |n: usize| (0..=n).map(|i| i as f64 * 0.9 + 0.1 * (i as f64).sin()).collect::<Vec<_>>(); let ph = |v| periodic.then_some(v);
            let (x, y, z) = (Line::new(p, grid(4), 2, 1.5, ph(0.4), true).unwrap(), Line::new(p, grid(3), 2, 1.5, ph(0.0), true).unwrap(), Line::new(p, grid(4), 2, 1.5, None, false).unwrap()); let ez: Vec<c64> = (0..z.count()).map(|e| if e < 4 { ONE } else { c64::new(3.0, 0.5) }).collect();
            let all = [(0, x.count()), (0, y.count()), (0, z.count())]; let s = Space::new(p, x, y, z, ez, false); let mut f = zeros(&all, p); for d in 0..3 { let q = shape(&all, p, d); let i = (q[2] / 2 * q[1] + q[1] / 2) * q[0] + q[0] / 2; f[d][i] = c64::new(1.0 + d as f64, 0.5); }
            let e = s.respond(&f, &all, &all); let mut r = s.apply(&e, &all); let mut worst = 0.0f64;
            for d in 0..3 { let q = shape(&all, p, d); for k in 0..q[2] { for j in 0..q[1] { for i in 0..q[0] { let at = |i: usize, j: usize| (k * q[1] + j) * q[0] + i; let ends = [(0, i, 4 * p + if periodic { 0 } else { 4 * p }), (1, j, 3 * p + if periodic { 0 } else { 4 * p }), (2, k, 8 * p)]; 
                if ends.iter().any(|(a, i, n)| *a != d && (*i == 0 || i == n) && (*a == 2 || !periodic)) { continue; } 
                // The last node of a periodic axis repeats the first one: its share of the residual belongs there.
                if periodic && ((d != 0 && i == 4 * p) || (d != 1 && j == 3 * p)) { continue; } let mut v = r[d][at(i, j)]; let (px, py) = (d != 0 && i == 0, d != 1 && j == 0); if periodic { let fx = cis(-0.4); if px { v += r[d][at(4 * p, j)] * fx; } if py { v += r[d][at(i, 3 * p)]; } if px && py { v += r[d][at(4 * p, 3 * p)] * fx; } }
                worst = worst.max((v - f[d][at(i, j)]).norm()); } } } }
            r.iter_mut().for_each(|v| v.clear()); assert!(worst < 1e-8, "order {p}, periodic {periodic}: {worst:e}");
        } }
    }
}
