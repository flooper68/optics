//! The operator Dᵀ(pass · D) for a value on the nodes, and the solver of its linear equations. Every method for the slope uses it.
use super::{equation::Equation, fields::Fields, problem::*};

/// `along`: how much flows through each edge per unit of difference. `holds`: what each node holds per unit of its value.
pub struct Slope { pub n: [usize; 3], pub along: [Vec<f64>; 3], pub holds: Vec<f64>, pub diag: Vec<f64>, pub fixed: Vec<bool>, threads: usize }
impl Slope {
    /// Nodes on the sides of the box are fixed, except where nothing passes a side.
    pub fn new(p: &Problem, eq: &Equation, f: &Fields) -> Slope {
        let m = &f.mesh; let n = f.n; let total: usize = n.iter().product(); let slack = 1e-6 * (0..3).map(|a| m.smallest(a)).fold(f64::INFINITY, f64::min); let of = |i: usize| [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])];
        // Material of a cell: the last filling that holds its middle.
        let cells: Option<Vec<u16>> = (!p.fill.is_empty()).then(|| (0..total).map(|i| { let q = of(i); if (0..3).any(|a| q[a] + 1 == n[a]) { return 0; } let r = std::array::from_fn(|a| m.middle(a, q[a])); p.fill.iter().rposition(|s| s.shape.holds(r, slack)).map_or(0, |k| k as u16 + 1) }).collect());
        let value = |c: usize, pass: bool| match cells.as_ref().map_or(0, |v| v[c]) { 0 => if pass { eq.pass } else { eq.hold }, k => { let s = &p.fill[k as usize - 1]; if pass { s.pass.unwrap_or(eq.pass) } else { s.hold } } };
        // Sum over the cells around a node or an edge of value times the share of its cross-section or volume.
        let around = |i: usize, along: Option<usize>| -> f64 { let q = of(i); let mut sum = 0.0; for k in 0..8usize { let mut c = i; let mut w = 1.0; for b in 0..3 { let up = k >> b & 1 == 1; if along == Some(b) { if up { w = 0.0; } continue; } if up { if q[b] + 1 == n[b] { w = 0.0; } else { w *= m.size(b, q[b]) / 2.0; } } else if q[b] == 0 { w = 0.0; } else { w *= m.size(b, q[b] - 1) / 2.0; c -= [1, n[0], n[0] * n[1]][b]; } if w == 0.0 { break; } } if w > 0.0 { sum += w * value(c, along.is_some()); } } sum };
        let along: [Vec<f64>; 3] = std::array::from_fn(|a| (0..total).map(|i| { let q = of(i); if q[a] + 1 == n[a] { return 0.0; } let s = f.cuts.edges[a].get(&i).copied().unwrap_or(1.0); if s == 0.0 { 0.0 } else { around(i, Some(a)) / (m.size(a, q[a]) * s) } }).collect());
        let st = [1, n[0], n[0] * n[1]]; let diag = (0..total).map(|i| (0..3).map(|a| along[a][i] + if i >= st[a] { along[a][i - st[a]] } else { 0.0 }).sum()).collect(); let sides = p.space.sides.unwrap_or([Side::Metal; 6]);
        let fixed = (0..total).map(|i| { let q = of(i); (0..3).any(|a| (q[a] == 0 && sides[2 * a] != Side::Closed) || (q[a] + 1 == n[a] && sides[2 * a + 1] != Side::Closed)) }).collect();
        Slope { n, along, holds: (0..total).map(|i| around(i, None)).collect(), diag, fixed, threads: if total < 60_000 { 1 } else { std::thread::available_parallelism().map_or(1, |v| v.get()) } }
    }
    /// What flows out of a node.
    fn out(&self, x: &[f64], i: usize) -> f64 { let st = [1, self.n[0], self.n[0] * self.n[1]]; let mut s = 0.0; for a in 0..3 { let g = self.along[a][i]; if g > 0.0 { s += g * (x[i] - x[i + st[a]]); } if i >= st[a] { let g = self.along[a][i - st[a]]; if g > 0.0 { s += g * (x[i] - x[i - st[a]]); } } } s }
    /// Outflow of every node, fixed ones too.
    pub fn apply(&self, x: &[f64]) -> Vec<f64> { let mut y = vec![0.0; x.len()]; self.share(&mut y, &mut [], |s, y, _| { for (i, y) in y.iter_mut().enumerate() { *y = self.out(x, s + i); } 0.0 }); y }
    /// Splits two lists over the threads and adds up the results. The job gets the number of its first node. The second list may be empty.
    fn share(&self, a: &mut [f64], b: &mut [f64], job: impl Fn(usize, &mut [f64], &mut [f64]) -> f64 + Sync) -> f64 {
        if self.threads < 2 { return job(0, a, b); } let size = a.len().div_ceil(self.threads); let mut b = b.chunks_mut(size); let job = &job;
        std::thread::scope(|s| a.chunks_mut(size).enumerate().map(|(k, a)| { let b = b.next().unwrap_or_default(); s.spawn(move || job(k * size, a, b)) }).collect::<Vec<_>>().into_iter().map(|h| h.join().unwrap()).sum())
    }
    /// Solves (inertia · holds + Dᵀ pass D) x = right for the nodes that are not fixed, by conjugate gradients. `x` brings the fixed values and a first guess.
    pub fn solve(&self, inertia: f64, right: &[f64], x: &mut [f64], sharp: f64) -> Result<usize, String> {
        // One over the diagonal, 0 for nodes that stay as they are.
        let one: Vec<f64> = (0..x.len()).map(|i| { let d = inertia * self.holds[i] + self.diag[i]; if self.fixed[i] || d <= 0.0 { 0.0 } else { 1.0 / d } }).collect(); let one = &one; let holds = &self.holds; let mut r = vec![0.0; x.len()]; let y = &*x;
        let mut rz = self.share(&mut r, &mut [], |s, r, _| { let mut sum = 0.0; for (k, r) in r.iter_mut().enumerate() { let i = s + k; if one[i] > 0.0 { *r = right[i] - inertia * holds[i] * y[i] - self.out(y, i); sum += *r * *r * one[i]; } } sum });
        let scale: f64 = (0..x.len()).map(|i| if one[i] > 0.0 { right[i] * right[i] * one[i] } else { self.diag[i] * x[i] * x[i] }).sum(); if rz <= sharp * sharp * scale || rz == 0.0 { return Ok(0); }
        let mut d: Vec<f64> = r.iter().zip(one).map(|(r, o)| r * o).collect(); let mut ad = vec![0.0; x.len()];
        for k in 1..50_000 {
            let dd = &d; let dad = self.share(&mut ad, &mut [], |s, a, _| { let mut sum = 0.0; for (k, a) in a.iter_mut().enumerate() { let i = s + k; if one[i] > 0.0 { *a = inertia * holds[i] * dd[i] + self.out(dd, i); sum += *a * dd[i]; } } sum }); let t = rz / dad; let aa = &ad;
            let new = self.share(&mut *x, &mut r, |s, x, r| { let mut sum = 0.0; for (k, (x, r)) in x.iter_mut().zip(r).enumerate() { let i = s + k; if one[i] > 0.0 { *x += t * dd[i]; *r -= t * aa[i]; sum += *r * *r * one[i]; } } sum }); if new <= sharp * sharp * scale { return Ok(k); }
            let turn = new / rz; rz = new; let rr = &r; self.share(&mut d, &mut [], |s, d, _| { for (k, d) in d.iter_mut().enumerate() { let i = s + k; *d = rr[i] * one[i] + turn * *d; } 0.0 });
        } Err("The equations did not settle.".into())
    }
}
