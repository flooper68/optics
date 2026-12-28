//! What a calculation gives back, the same for every method.
use super::{fields::Fields, mesh::Mesh, problem::*};
use serde::Serialize;

/// Joules. `given` came from the sources, `heat` was lost in their resistors, `left` crossed the edge of the box.
#[derive(Clone, Copy, Debug, Default, Serialize)]
pub struct Energy { pub given: f64, pub stored: f64, pub heat: f64, pub left: f64 }
impl Energy { /** What is missing or too much, as a share of what was given. */ pub fn error(&self) -> f64 { (self.given - self.stored - self.heat - self.left) / self.given } }
#[derive(Clone, Debug, Serialize)]
pub struct Series { pub probe: Probe, pub values: Vec<f64> }
#[derive(Clone, Debug, Default, Serialize)]
pub struct Report {
    pub method: String, pub cells: usize, pub nodes: [usize; 3], /** Grid planes of the three axes. */ pub planes: [Vec<f64>; 3], pub dt: f64, pub steps: usize, pub seconds: f64,
    /// Places of the coil in a scan. Then `times` only counts them.
    #[serde(skip_serializing_if = "Vec::is_empty")] pub places: Vec<[f64; 3]>,
    pub times: Vec<f64>, pub probes: Vec<Series>, pub energy: Vec<(f64, Energy)>,
    /// Coordinates of the stored cells and the moments that were stored.
    pub raster: [Vec<f64>; 3], pub moments: Vec<f64>,
    /// Stored vectors: moment, quantity, z, y, x, component.
    #[serde(skip)] pub fields: Vec<f32>,
}
impl Report {
    pub fn new(p: &Problem, m: &Mesh, dt: f64) -> Report {
        let raster = p.frames.as_ref().map(|f| { let f = [&f.x, &f.y, &f.z]; std::array::from_fn(|a| if p.magnets.is_empty() { f[a].iter().map(|v| m.middle(a, m.cell(a, *v))).collect() } else { f[a].clone() }) }).unwrap_or_default();
        Report { method: p.method.clone(), cells: m.cells(), nodes: m.nodes(), planes: m.at.clone(), dt, probes: p.probes.iter().map(|q| Series { probe: q.clone(), values: vec![] }).collect(), raster, places: p.scan.clone(), ..Default::default() }
    }
    pub fn take(&mut self, f: &Frames, now: f64, s: &Fields) {
        self.moments.push(now);
        // The field of a magnet is known everywhere, also where the cells are large. So it is read at the wanted places themselves.
        if !s.magnets.is_empty() { for q in &f.quantities { for z in &f.z { for y in &f.y { for x in &f.x { self.fields.extend(s.at(*q, [*x, *y, *z]).map(|v| v as f32)); } } } } return; }
        let m = &s.mesh; let r = [&f.x, &f.y, &f.z]; let c: [Vec<usize>; 3] = std::array::from_fn(|a| r[a].iter().map(|v| m.cell(a, *v)).collect());
        for q in &f.quantities { for l in &c[2] { for j in &c[1] { for i in &c[0] { self.fields.extend(s.sample(*q, [*i, *j, *l]).map(|v| v as f32)); } } } }
    }
}
