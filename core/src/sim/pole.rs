//! A material with one resonance, for solvers in time. It has the wanted permittivity at the frequency 1.
use crate::math::{c64, ONE};

/// Permittivity at high frequency, conductivity, square of the plasma frequency, damping.
pub type Pole = [f64; 4];
pub fn pole(e: c64) -> Pole {
    if e.re >= 1.0 { return [e.re, e.im, 0.0, 0.0]; }
    let x = e - ONE; if x.re > -1e-3 { return [1.0, e.im, 0.0, 0.0]; } let n = x.norm_sqr(); let wp = n / -x.re; [1.0, 0.0, wp, wp * x.im / n]
}
/// What one step does: field kept, share of the curl that enters, current kept, share of the field that drives the current.
pub fn factors(m: Pole, dt: f64) -> [f64; 4] { let d = m[0] / dt + m[1] / 2.0; let q = 1.0 + m[3] * dt / 2.0; [(m[0] / dt - m[1] / 2.0) / d, 1.0 / d, (1.0 - m[3] * dt / 2.0) / q, m[2] * dt / q] }
/// Goes one step further with the curl of the other field. `current` belongs to materials with a resonance.
#[inline(always)]
pub fn advance(field: &mut c64, current: Option<&mut c64>, m: &[f64; 4], curl: c64) { let mut r = curl; if let Some(q) = current { *q = *q * m[2] + *field * m[3]; r -= *q; } *field = *field * m[0] + r * m[1]; }
