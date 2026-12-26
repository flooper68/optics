//! Electric and magnetic field on a staggered grid, and what probes read from them. Every electromagnetic method fills this.
use super::{equation::*, mesh::Mesh, metal::Cuts, problem::*, Quantity};

pub const EPS0: f64 = 8.8541878128e-12;
pub const MU0: f64 = 1.25663706212e-6;

/// E sits on edges (V/m along the free part), H on faces (A/m). Both are counted by the node at their lower corner.
pub struct Fields { pub mesh: Mesh, pub n: [usize; 3], pub e: [Vec<f32>; 3], pub h: [Vec<f32>; 3], pub cuts: Cuts, /** Current through each source. */ pub currents: Vec<f64>, /** Value on the nodes, for equations with a slope. */ pub value: Vec<f64>, /** Charge per area that belongs to a field on the edges, and what turns the flow through the faces into tesla. */ charge: f64, tesla: f64 }
impl Fields {
    pub fn new(p: &Problem, eq: &Equation) -> Result<Fields, String> { let curl = eq.operator == Operator::Curl; let mesh = Mesh::new(&p.space, if curl { Side::Open } else { Side::Metal })?; let n = mesh.nodes(); let z = || std::array::from_fn(|_| vec![0f32; n[0] * n[1] * n[2]]); let cuts = Cuts::new(&mesh, &p.metal); Ok(Fields { mesh, n, e: z(), h: z(), cuts, currents: vec![0.0; p.sources.len()], value: vec![], charge: if curl { eq.hold } else { eq.pass }, tesla: 1.0 / eq.pass }) }
    pub fn id(&self, q: [usize; 3]) -> usize { (q[2] * self.n[1] + q[1]) * self.n[0] + q[0] }
    pub fn step(&self, a: usize) -> usize { [1, self.n[0], self.n[0] * self.n[1]][a] }
    /// Takes a value on the nodes, and its falling slope as the electric field (or, for heat, the direction in which it flows).
    pub fn set(&mut self, v: Vec<f64>) { let n = self.n; for a in 0..3 { let s = self.step(a); for i in 0..v.len() { let k = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])][a]; if k + 1 == n[a] { continue; } let f = self.cuts.edges[a].get(&i).copied().unwrap_or(1.0); self.e[a][i] = if f == 0.0 { 0.0 } else { ((v[i] - v[i + s]) / (self.mesh.size(a, k) * f)) as f32 }; } } self.value = v; }
    /// Voltage along one edge.
    pub fn drop(&self, a: usize, q: [usize; 3]) -> f64 { let i = self.id(q); self.e[a][i] as f64 * self.mesh.size(a, q[a]) * self.cuts.edges[a].get(&i).copied().unwrap_or(1.0) }
    pub fn sample(&self, q: Quantity, c: [usize; 3]) -> [f64; 3] {
        let i = self.id(c); if q == Quantity::Value { let (x, y, z) = (1, self.n[0], self.n[0] * self.n[1]); let v = |k: usize| self.value.get(k).copied().unwrap_or(f64::NAN); return [[0, x, y, z, x + y, x + z, y + z, x + y + z].iter().map(|s| v(i + s)).sum::<f64>() / 8.0, 0.0, 0.0]; } std::array::from_fn(|a| { let (u, v) = (self.step((a + 1) % 3), self.step((a + 2) % 3)); match q {
            Quantity::Electric => { let e = &self.e[a]; (e[i] as f64 + e[i + u] as f64 + e[i + v] as f64 + e[i + u + v] as f64) / 4.0 }
            Quantity::Magnetic => { let h = &self.h[a]; (h[i] as f64 + h[i + self.step(a)] as f64) / 2.0 * self.tesla } Quantity::Value => 0.0 } })
    }
    /// The field at a point, evenly mixed from the middles of the eight cells around it.
    pub fn at(&self, q: Quantity, at: [f64; 3]) -> [f64; 3] {
        let m = &self.mesh; let near: [[(usize, f64); 2]; 3] = std::array::from_fn(|a| { let k = m.cell(a, at[a]); let last = self.n[a] - 2; let lo = if at[a] < m.middle(a, k) { k.saturating_sub(1) } else { k.min(last.saturating_sub(1)) }; let hi = (lo + 1).min(last); if hi == lo { return [(lo, 1.0), (lo, 0.0)]; } let u = ((at[a] - m.middle(a, lo)) / (m.middle(a, hi) - m.middle(a, lo))).clamp(0.0, 1.0); [(lo, 1.0 - u), (hi, u)] });
        let mut out = [0.0; 3]; for (i, wi) in near[0] { for (j, wj) in near[1] { for (k, wk) in near[2] { let w = wi * wj * wk; if w > 0.0 { let v = self.sample(q, [i, j, k]); for a in 0..3 { out[a] += w * v[a]; } } } } } out
    }
    pub fn probe(&self, p: &Probe) -> f64 {
        let m = &self.mesh; match p {
            Probe::Value { at } => self.value.get(self.id(std::array::from_fn(|a| m.plane(a, at[a])))).copied().unwrap_or(f64::NAN),
            Probe::Voltage { axis, from, to } => { let a = *axis; let mut q: [usize; 3] = std::array::from_fn(|b| m.plane(b, from[b])); let (s, e) = (q[a], m.plane(a, *to)); let sum: f64 = (s.min(e)..s.max(e)).map(|k| { q[a] = k; self.drop(a, q) }).sum(); if e < s { -sum } else { sum } }
            Probe::Field { quantity, axis, at } => self.at(*quantity, *at)[*axis],
            Probe::Current { axis, at, half } => { let a = *axis; let (u, v) = ((a + 1) % 3, (a + 2) % 3); let w = |b: usize| half[if b < a { b } else { b - 1 }]; let r = |b: usize| (m.plane(b, at[b] - w(b)).max(1), m.plane(b, at[b] + w(b)).min(self.n[b] - 2)); let ((u0, u1), (v0, v1)) = (r(u), r(v)); let k = m.cell(a, at[a]);
                let get = |c: usize, iu: usize, iv: usize| { let mut q = [0; 3]; q[a] = k; q[u] = iu; q[v] = iv; self.h[c][self.id(q)] as f64 };
                (v0..=v1).map(|j| (get(v, u1, j) - get(v, u0 - 1, j)) * m.dual(v, j)).sum::<f64>() - (u0..=u1).map(|i| (get(u, i, v1) - get(u, i, v0 - 1)) * m.dual(u, i)).sum::<f64>() }
            Probe::Source { number } => self.currents.get(*number).copied().unwrap_or(f64::NAN),
            Probe::Charge { from, to } => { let r: [(usize, usize); 3] = std::array::from_fn(|b| (m.plane(b, from[b]).max(1), m.plane(b, to[b]).min(self.n[b] - 2))); (0..3).map(|a| { let (u, v) = ((a + 1) % 3, (a + 2) % 3); let mut s = 0.0; for i in r[u].0..=r[u].1 { for j in r[v].0..=r[v].1 { let mut q = [0; 3]; q[u] = i; q[v] = j; q[a] = r[a].1; let hi = self.e[a][self.id(q)] as f64; q[a] = r[a].0 - 1; s += (hi - self.e[a][self.id(q)] as f64) * m.dual(u, i) * m.dual(v, j); } } s }).sum::<f64>() * self.charge }
        }
    }
}
