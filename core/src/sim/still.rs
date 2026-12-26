//! Method `still`: where an equation with a slope comes to rest.
//! Metal that touches forms pieces. The first source sets the difference between two pieces, and together they carry no charge.
use super::{equation::*, fields::*, problem::*, record::*, slope::Slope, Report};
use std::collections::HashMap;

/// Pieces of metal that touch each other, as a number per node (0: free).
fn pieces(f: &Fields) -> (Vec<u16>, usize) {
    let mut link: HashMap<usize, Vec<usize>> = HashMap::new(); for a in 0..3 { for (i, s) in &f.cuts.edges[a] { if *s == 0.0 { let j = i + f.step(a); link.entry(*i).or_default().push(j); link.entry(j).or_default().push(*i); } } }
    let mut who = vec![0u16; f.n.iter().product()]; let mut count = 0; let mut nodes: Vec<usize> = link.keys().copied().collect(); nodes.sort_unstable();
    for s in nodes { if who[s] > 0 { continue; } count += 1; who[s] = count; let mut todo = vec![s]; while let Some(i) = todo.pop() { for j in &link[&i] { if who[*j] == 0 { who[*j] = count; todo.push(*j); } } } } (who, count as usize)
}

pub fn solve(p: &Problem, eq: &Equation) -> Result<Report, String> {
    let begun = std::time::Instant::now(); if eq.operator != Operator::Slope { return Err("The method “still” needs an equation with a slope.".into()); } if p.sources.is_empty() { p.only(&["fill", "held", "supply"])?; } else { p.only(&["fill", "metal", "sources"])?; if p.sources.len() > 1 { return Err("The method “still” takes one source.".into()); } } let mut f = Fields::new(p, eq)?; let m = f.mesh.clone(); let mut k = Slope::new(p, eq, &f);
    let total = k.holds.len(); let slack = 1e-6 * (0..3).map(|a| m.smallest(a)).fold(f64::INFINITY, f64::min); let mut phi = vec![0.0; total]; let mut steps = 0;
    if let Some(Source::Circuit { axis, from, to, volt, .. }) = p.sources.first() {
        let (who, count) = pieces(&f); let end = |x: f64| { let mut q: [usize; 3] = std::array::from_fn(|a| m.plane(a, from[a])); q[*axis] = m.plane(*axis, x); who[f.id(q)] as usize }; let (a, b) = (end(from[*axis]), end(*to)); if a == 0 || b == 0 || a == b || count > 2 { return Err(format!("The source must join two separate pieces of metal, and there must be no third one (found {a} and {b} of {count}).")); }
        for (s, w) in k.fixed.iter_mut().zip(&who) { *s |= *w > 0; } let zero = vec![0.0; total]; let mut alone = |piece: usize| -> Result<Vec<f64>, String> { let mut x: Vec<f64> = who.iter().map(|w| (*w as usize == piece) as u8 as f64).collect(); steps += k.solve(0.0, &zero, &mut x, 1e-9)?; Ok(x) };
        let (x, y) = (alone(a)?, alone(b)?); let sum = |x: &[f64]| k.apply(x).iter().zip(&who).filter(|(_, w)| **w as usize == a || **w as usize == b).map(|(v, _)| v).sum::<f64>(); let (sa, sb) = (sum(&x), sum(&y)); let volt = volt.value(1e3) * if *to > from[*axis] { 1.0 } else { -1.0 }; let va = -sb * volt / (sa + sb); for i in 0..total { phi[i] = va * x[i] + (va + volt) * y[i]; }
    } else { let right = p.held(&m, &mut k.fixed, &mut phi, slack, 1e3); steps = k.solve(0.0, &right, &mut phi, 1e-9)?; }
    f.set(phi); let mut out = Report::new(p, &m, 0.0); out.times.push(0.0); for (k, q) in p.probes.iter().enumerate() { out.probes[k].values.push(f.probe(q)); } if let Some(fr) = &p.frames { out.take(fr, 0.0, &Rest(f)); } out.steps = steps; out.seconds = begun.elapsed().as_secs_f64(); Ok(out)
}
/// A field that does not change, for the recording.
struct Rest(Fields);
impl super::Stepper for Rest { fn fields(&self) -> &Fields { &self.0 } fn dt(&self) -> f64 { 0.0 } fn step(&mut self, _: usize) -> Result<(), String> { Ok(()) } fn energy(&mut self) -> Energy { Energy::default() } }
