//! A box divided by planes, with small cells where they are asked for.
use super::problem::*;

#[derive(Clone, Debug)]
pub struct Mesh { /** Grid planes of the three axes. */ pub at: [Vec<f64>; 3], pub open: [bool; 6], pub layer: usize }
impl Mesh {
    /// `usual`: what the sides do when the problem does not say.
    pub fn new(s: &Space, usual: Side) -> Result<Mesh, String> {
        let mut at: [Vec<f64>; 3] = Default::default(); let sides = s.sides.unwrap_or([usual; 6]); let open = sides.map(|v| v == Side::Open);
        for a in 0..3 {
            let (lo, hi) = (s.from[a], s.to[a]); if hi <= lo || s.cell <= 0.0 { return Err("The box or its cells are empty.".into()); }
            let fine: Vec<(f64, f64, f64)> = s.fine.iter().filter(|f| f.0 == a).map(|f| (f.1.min(f.2), f.1.max(f.2), f.3)).collect();
            if fine.iter().any(|f| f.0 < lo - 1e-12 || f.1 > hi + 1e-12 || f.2 <= 0.0) { return Err("A fine range leaves the box.".into()); }
            let size = |x: f64| fine.iter().map(|f| f.2 + (s.growth - 1.0) * (f.0 - x).max(x - f.1).max(0.0)).fold(s.cell, f64::min);
            let mut fixed: Vec<f64> = [lo, hi].into_iter().chain(fine.iter().flat_map(|f| [f.0, f.1])).collect(); fixed.sort_by(f64::total_cmp); fixed.dedup_by(|p, q| (*p - *q).abs() < 1e-9 * (hi - lo));
            let mut line = vec![fixed[0]];
            for w in fixed.windows(2) { // Equal steps of the integral of 1/size.
                let m = 4000; let d = (w[1] - w[0]) / m as f64; let mut sum = vec![0.0]; for i in 0..m { sum.push(sum[i] + d / size(w[0] + (i as f64 + 0.5) * d)); }
                let n = (sum[m] - 1e-6).ceil().max(1.0) as usize; let mut k = 0;
                for j in 1..n { let want = sum[m] * j as f64 / n as f64; while sum[k + 1] < want { k += 1; } line.push(w[0] + d * (k as f64 + (want - sum[k]) / (sum[k + 1] - sum[k]))); } line.push(w[1]);
            }
            let mut before = vec![]; let mut after = vec![]; let (first, last) = (line[1] - line[0], line[line.len() - 1] - line[line.len() - 2]);
            if open[2 * a] { for k in (1..=s.layer).rev() { before.push(lo - first * k as f64); } } if open[2 * a + 1] { for k in 1..=s.layer { after.push(hi + last * k as f64); } }
            at[a] = before.into_iter().chain(line).chain(after).collect();
        }
        Ok(Mesh { at, open, layer: s.layer })
    }
    pub fn nodes(&self) -> [usize; 3] { std::array::from_fn(|a| self.at[a].len()) }
    pub fn cells(&self) -> usize { self.nodes().iter().map(|n| n - 1).product() }
    pub fn size(&self, a: usize, i: usize) -> f64 { self.at[a][i + 1] - self.at[a][i] }
    pub fn middle(&self, a: usize, i: usize) -> f64 { (self.at[a][i + 1] + self.at[a][i]) / 2.0 }
    /// Distance between the middles of the two cells at a plane; half a cell at the ends.
    pub fn dual(&self, a: usize, i: usize) -> f64 { let n = self.at[a].len(); (self.at[a][(i + 1).min(n - 1)] - self.at[a][i.max(1) - 1]) / 2.0 }
    pub fn smallest(&self, a: usize) -> f64 { self.at[a].windows(2).map(|w| w[1] - w[0]).fold(f64::INFINITY, f64::min) }
    /// Number of the plane closest to a coordinate.
    pub fn plane(&self, a: usize, x: f64) -> usize { let v = &self.at[a]; let i = v.partition_point(|p| *p < x).clamp(1, v.len() - 1); if x - v[i - 1] < v[i] - x { i - 1 } else { i } }
    /// Number of the cell that holds a coordinate.
    pub fn cell(&self, a: usize, x: f64) -> usize { self.at[a].partition_point(|p| *p <= x).clamp(1, self.at[a].len() - 1) - 1 }
    /// First and last plane inside the layers that swallow waves.
    pub fn inner(&self, a: usize) -> (usize, usize) { (if self.open[2 * a] { self.layer } else { 0 }, self.at[a].len() - 1 - if self.open[2 * a + 1] { self.layer } else { 0 }) }
}
