//! Method `spread`: how an equation with a slope evens out in time, such as heat. Each step solves linear equations, so it may be long.
use super::{clock::March, equation::*, fields::*, problem::*, record::Energy, slope::Slope, Stepper};

pub struct Spread { p: Problem, f: Fields, k: Slope, dt: f64, slack: f64, old: Vec<f64>, flow: Vec<f64>, start: f64, given: f64, left: f64 }
impl Spread {
    pub fn new(p: &Problem, eq: &Equation) -> Result<Spread, String> {
        if eq.operator != Operator::Slope { return Err("The method “spread” needs an equation with a slope.".into()); } if p.step <= 0.0 { return Err("The method “spread” needs the length of a step.".into()); }
        p.only(&["fill", "held", "supply", "start", "step", "duration", "energy"])?; let mut f = Fields::new(p, eq)?; let mut k = Slope::new(p, eq, &f); let slack = 1e-6 * (0..3).map(|a| f.mesh.smallest(a)).fold(f64::INFINITY, f64::min); let mut x = vec![p.start; k.holds.len()]; for (v, s) in x.iter_mut().zip(&k.fixed) { if *s { *v = 0.0; } } p.held(&f.mesh, &mut k.fixed, &mut x, slack, 0.0);
        let start = k.holds.iter().zip(&x).map(|(h, v)| h * v).sum(); let flow = k.apply(&x); f.set(x.clone()); Ok(Spread { p: p.clone(), f, dt: p.step, slack, old: x, flow, start, given: 0.0, left: 0.0, k })
    }
}
impl March for Spread {
    fn dt(&self) -> f64 { self.dt }
    /// The middle of the step decides (Crank–Nicolson), after four short steps with its end that calm a sudden start (Rannacher).
    fn step(&mut self, n: usize) -> Result<(), String> {
        let now = n as f64 * self.dt; let parts: &[(f64, f64)] = if n == 0 { &[(0.25, 1.0); 4] } else { &[(1.0, 0.5)] }; let mut at = now;
        for (share, end) in parts { let dt = self.dt * share; let mut x = self.old.clone(); let right = self.p.held(&self.f.mesh, &mut self.k.fixed, &mut x, self.slack, at + dt * end); if *end < 1.0 { self.p.held(&self.f.mesh, &mut self.k.fixed, &mut x, self.slack, at + dt); }
            let c = 1.0 / (dt * end); let b: Vec<f64> = (0..x.len()).map(|i| (right[i] - (1.0 - end) * self.flow[i]) / end + c * self.k.holds[i] * self.old[i]).collect(); self.k.solve(c, &b, &mut x, 1e-10)?; let flow = self.k.apply(&x);
            for i in 0..x.len() { if self.k.fixed[i] { self.left -= dt * (end * flow[i] + (1.0 - end) * self.flow[i]) + self.k.holds[i] * (x[i] - self.old[i]); } else { self.given += dt * right[i]; } } self.old = x; self.flow = flow; at += dt; }
        self.f.set(self.old.clone()); Ok(())
    }
}
impl Stepper for Spread {
    fn fields(&self) -> &Fields { &self.f }
    /// For heat: what the supplies gave, what is stored above the start, and what left through held parts.
    fn energy(&mut self) -> Energy { Energy { given: self.given, stored: self.k.holds.iter().zip(&self.old).map(|(h, v)| h * v).sum::<f64>() - self.start, heat: 0.0, left: self.left } }
}
