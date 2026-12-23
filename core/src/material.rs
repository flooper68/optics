//! Optical constants. Convention exp(-iωt): absorption is a positive imaginary part.
use crate::math::*;
use serde::Deserialize;

#[derive(Deserialize, Clone, Debug)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum Material {
    /// Constant refractive index n + ik.
    Constant { n: f64, #[serde(default)] k: f64 },
    /// ε = ε∞ + Σ strength / (ω0² − ω² − iγω), all in eV.
    #[serde(rename_all = "camelCase")]
    Oscillator { epsilon_infinity: f64, terms: Vec<Term> },
    /// n² = 1 + c0 + Σ c_i λ² / (λ² − c_{i+1}²), λ in µm. Treated as transparent.
    Sellmeier { coefficients: Vec<f64> },
    /// Rows of (λ nm, n, k), linear between rows and never extrapolated.
    TabulatedNk { samples: Vec<(f64, f64, f64)> },
}
#[derive(Deserialize, Clone, Debug)]
pub struct Term { pub strength: f64, pub omega0: f64, pub gamma: f64 }

pub const EV_NM: f64 = 1239.841984;

impl Material {
    pub fn eps(&self, nm: f64) -> Result<c64, String> {
        let e = match self {
            Material::Constant { n, k } => { let v = c64::new(*n, *k); v * v }
            Material::Oscillator { epsilon_infinity, terms } => {
                let w = EV_NM / nm;
                terms.iter().fold(c(*epsilon_infinity), |s, t| s + c(t.strength) / c64::new(t.omega0 * t.omega0 - w * w, -t.gamma * w))
            }
            Material::Sellmeier { coefficients: a } => {
                let w2 = (nm / 1000.0).powi(2);
                let mut e = 1.0 + a.first().copied().unwrap_or(0.0);
                for p in a[1.min(a.len())..].chunks_exact(2) { e += p[0] * w2 / (w2 - p[1] * p[1]); }
                if e <= 0.0 { return Err("The Sellmeier formula is not valid at this wavelength.".into()); }
                c(e)
            }
            Material::TabulatedNk { samples: s } => {
                let (Some(a), Some(b)) = (s.first(), s.last()) else { return Err("The material table is empty.".into()) };
                if nm < a.0 || nm > b.0 { return Err(format!("{nm:.1} nm is outside the material table ({:.0}–{:.0} nm). Values are not extrapolated.", a.0, b.0)); }
                let hi = s.partition_point(|r| r.0 < nm).clamp(1, s.len().max(2) - 1);
                if s.len() == 1 { let v = c64::new(a.1, a.2); return Ok(v * v); }
                let (l, h) = (s[hi - 1], s[hi]); let t = (nm - l.0) / (h.0 - l.0);
                let v = c64::new(l.1 + t * (h.1 - l.1), l.2 + t * (h.2 - l.2)); v * v
            }
        };
        if !(e.re.is_finite() && e.im.is_finite()) || e.norm() < 1e-12 { return Err("The material has no usable permittivity at this wavelength.".into()); }
        if e.im < -1e-12 { return Err("Materials with gain (negative k) are not supported.".into()); }
        Ok(c64::new(e.re, e.im.max(0.0)))
    }
}
