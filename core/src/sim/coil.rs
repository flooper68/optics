//! A round coil with many turns, spread evenly over a rectangular cross-section, and what it does above a flat plate without a flaw.
//!
//! The plate is wide and flat, so its answer is an integral over ring-shaped waves `a` (Dodd and Deeds, ORNL-TM-1987, 1967). [`Coil::plate`] is their equation 115 and [`Coil::inside`] their equation 102, both with air below the plate.
//! Currents turn with exp(+iωt), and everything is for one ampere.
use super::{fields::MU0, problem::Signal}; use crate::math::gauss;
use num_complex::Complex64 as C; use serde::Deserialize;
use std::f64::consts::PI;

/// The axis of the coil stands along z. `center` is the middle of the winding.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Coil { pub center: [f64; 3], pub inner: f64, pub outer: f64, pub length: f64, /** How many times the wire goes around. */ pub turns: f64, /** In the wire, in ampere. */ pub current: Signal }

/// Bessel function J₁ for x ≥ 0, to about 1e-12.
pub fn j1(x: f64) -> f64 {
    if x > 25.0 { // Hankel's series for large arguments.
        let (mut p, mut q, mut t) = (1.0, 0.0, 1.0); for k in 1..20 { let next = t * (4.0 - ((2 * k - 1) as f64).powi(2)) / (k as f64 * 8.0 * x); if next.abs() > f64::abs(t) { break; } t = next; match k % 4 { 1 => q += t, 2 => p -= t, 3 => q -= t, _ => p += t } if t.abs() < 1e-16 { break; } }
        let (s, c) = (x - 0.75 * PI).sin_cos(); return (2.0 / (PI * x)).sqrt() * (p * c - q * s);
    }
    if x < 1e-8 { return x / 2.0; } let top = (x as usize / 2 + 16) * 2; let (mut above, mut here, mut sum, mut out) = (0.0, 1e-200, 0.0, 0.0);
    for k in (1..=top).rev() { let below = 2.0 * k as f64 / x * here - above; above = here; here = below; if k == 2 { out = here; } if k > 1 && k % 2 == 1 { sum += 2.0 * here; } if here.abs() > 1e100 { above *= 1e-200; here *= 1e-200; sum *= 1e-200; out *= 1e-200; } } out / (sum + here)
}
/// Complete elliptic integrals K and E of the parameter m.
fn elliptic(m: f64) -> (f64, f64) { let (mut a, mut g, mut c, mut s, mut p) = (1.0, (1.0 - m).sqrt(), m.sqrt(), 0.0, 0.5); for _ in 0..30 { s += p * c * c; if c.abs() < 1e-16 { break; } let t = (a + g) / 2.0; c = (a - g) / 2.0; g = (a * g).sqrt(); a = t; p *= 2.0; } let k = PI / 2.0 / a; (k, k * (1.0 - s)) }
/// One turn with one ampere: potential around the axis, and the field away from it and along it.
fn ring(r: f64, a: f64, z: f64) -> [f64; 3] {
    let (far, near) = ((a + r).powi(2) + z * z, ((a - r).powi(2) + z * z).max(1e-18 * a * a)); if r < 1e-7 * a { let b = MU0 * a * a / 2.0 / far.powf(1.5); return [b * r / 2.0, 1.5 * b * r * z / far, b]; }
    let m = 4.0 * a * r / far; let (k, e) = elliptic(m.min(1.0 - 1e-15)); let u = MU0 / (2.0 * PI) / far.sqrt(); [MU0 / PI * (a / r / m).sqrt() * ((1.0 - m / 2.0) * k - e), u * z / r * ((a * a + r * r + z * z) / near * e - k), u * ((a * a - r * r - z * z) / near * e + k)]
}
impl Coil {
    pub fn check(&self) -> Result<(), String> { if self.inner >= 0.0 && self.outer > self.inner && self.length > 0.0 && self.turns > 0.0 { Ok(()) } else { Err("A coil is empty.".into()) } }
    /// Turns per area of the cross-section.
    fn dense(&self) -> f64 { self.turns / ((self.outer - self.inner) * self.length) }
    /// Potential (V·s/m) and field (tesla) at a point, for one ampere in the wire. The winding is summed over Gauss points, and there are more of them close to it.
    pub fn shape(&self, p: [f64; 3]) -> ([f64; 3], [f64; 3]) {
        let d: [f64; 3] = std::array::from_fn(|i| p[i] - self.center[i]); let r = d[0].hypot(d[1]); let (wide, half) = ((self.outer - self.inner) / 2.0, self.length / 2.0); let middle = (self.inner + self.outer) / 2.0;
        let gap = ((r - middle).abs() - wide).max(0.0).hypot((d[2].abs() - half).max(0.0)); let points = |half: f64| { let s = gap / half; ((6.0 / (1.0 + s + (s * (2.0 + s)).sqrt()).ln()).ceil() as usize).clamp(2, 24) };
        let rule = rules(); let (a, b) = (&rule[points(wide)], &rule[points(half)]); let mut s = [0.0; 3]; for (u, w) in a { for (v, y) in b { let f = ring(r, middle + u * wide, d[2] - v * half); for i in 0..3 { s[i] += w * y / 4.0 * self.turns * f[i]; } } }
        if r < 1e-12 { return ([0.0; 3], [0.0, 0.0, s[2]]); } let (x, y) = (d[0] / r, d[1] / r); ([-y * s[0], x * s[0], 0.0], [x * s[1], y * s[1], s[2]])
    }
    /// The waves that reach down to `low` below the winding: number, step, and how strongly the winding makes each one, ∫ r J₁(ar) dr.
    fn waves(&self, low: f64, far: f64) -> Vec<(f64, f64, f64)> {
        let top = (32.0 / low).min(400.0 / (self.outer - self.inner)); let step = (0.35 / (far + self.outer)).min(top / 200.0); let many = (top / step).ceil() as usize; let g = gauss(24 + (top * (self.outer - self.inner) / 2.0) as usize); let (m, w) = ((self.inner + self.outer) / 2.0, (self.outer - self.inner) / 2.0);
        (0..many).map(|i| { let a = (i as f64 + 0.5) * step; (a, step, g.iter().map(|(u, v)| { let r = m + u * w; v * w * r * j1(a * r) }).sum()) }).collect()
    }
    /// Distance between the winding and a surface below it.
    fn lift(&self, top: f64) -> Result<f64, String> { let l = self.center[2] - self.length / 2.0 - top; if l > 0.0 { Ok(l) } else { Err("The coil must be above the plate.".into()) } }
    /// Inductance of the coil alone, in henry.
    pub fn alone(&self) -> f64 { let b = self.length; PI * MU0 * self.dense().powi(2) * self.waves(self.inner.max(self.outer / 20.0) / 200.0, 0.0).iter().map(|(a, step, i)| step * i * i * 2.0 / (a * a) * (a * b + (-a * b).exp() - 1.0)).sum::<f64>() }
    /// What a plate without a flaw adds to the impedance, in ohm. Its surface lies at `top`.
    pub fn plate(&self, omega: f64, sigma: f64, top: f64, thick: f64) -> Result<C, String> {
        // Steps small enough for long waves too, which matter most in a poor conductor.
        let l = self.lift(top)?; let sum: C = self.waves(l, 7.0 * self.outer).iter().map(|(a, step, i)| { let g = C::new(a * a, omega * MU0 * sigma).sqrt(); let e = (-2.0 * g * thick).exp(); let back = (a * a - g * g) * (1.0 - e) / ((a + g) * (a + g) - (a - g) * (a - g) * e); let h = ((-a * l).exp() - (-a * (l + self.length)).exp()) / a; back * i * i * h * h * step }).sum(); Ok(C::new(0.0, omega) * PI * MU0 * self.dense().powi(2) * sum)
    }
    /// Potential around the axis in a plate without a flaw, at these depths. One row for each distance from the axis.
    pub fn inside(&self, omega: f64, sigma: f64, top: f64, thick: f64, depths: &[f64], from_axis: &[f64]) -> Result<Vec<Vec<C>>, String> {
        let l = self.lift(top)?; let far = from_axis.iter().fold(0.0f64, |m, v| m.max(*v));
        let waves: Vec<(f64, Vec<C>)> = self.waves(l, far).iter().map(|(a, step, i)| { let g = C::new(a * a, omega * MU0 * sigma).sqrt(); let e = (-2.0 * g * thick).exp(); let c = MU0 * self.dense() * i * step * ((-a * l).exp() - (-a * (l + self.length)).exp()) / ((a + g) * (a + g) - (a - g) * (a - g) * e); (*a, depths.iter().map(|d| c * ((a + g) * (-g * d).exp() + (g - a) * (-g * (2.0 * thick - d)).exp())).collect()) }).collect();
        Ok(from_axis.iter().map(|r| { let mut s = vec![C::default(); depths.len()]; for (a, v) in &waves { let j = j1(a * r); for (s, v) in s.iter_mut().zip(v) { *s += v * j; } } s }).collect())
    }
}
/// Gauss points, by their number.
fn rules() -> &'static Vec<Vec<(f64, f64)>> { static RULES: std::sync::OnceLock<Vec<Vec<(f64, f64)>>> = std::sync::OnceLock::new(); RULES.get_or_init(|| (0..25).map(gauss).collect()) }
