//! Exact field of the uniform layers without shapes (transfer through admittances).
use crate::{math::*, scene::Scene};

struct Slab { z0: f64, h: f64, kappa: c64, p: c64, a: c64, b: c64 }
pub struct Planar { kx: f64, flip: bool, height: f64, slabs: Vec<Slab>, beta: c64, beta_out: c64, pub r: c64, pub t: c64 }

impl Planar {
    /// Unit wave exp(i kx x) arriving from the superstrate (`top`) or from the substrate.
    pub fn new(sc: &Scene, kx: f64, top: bool) -> Planar {
        let ls: Vec<(f64, f64, c64)> = if top { sc.layers.iter().map(|l| (l.z0, l.h, l.eps)).collect() }
            else { sc.layers.iter().rev().map(|l| (sc.height - l.z0 - l.h, l.h, l.eps)).collect() };
        let (e0, e1) = if top { (sc.sup, sc.sub) } else { (sc.sub, sc.sup) };
        let k = |e: c64| wave_sqrt(e - kx * kx);
        let mut slabs: Vec<Slab> = ls.iter().map(|&(z0, h, e)| { let kp = k(e); Slab { z0, h, kappa: if kp.norm() < 1e-9 { c(1e-9) } else { kp }, p: sc.p(e), a: ZERO, b: ZERO } }).collect();
        let (b0, b1) = (k(e0), k(e1));
        let mut y = I * b1 * sc.p(e1); let mut refl = vec![ZERO; slabs.len()];
        for (i, s) in slabs.iter().enumerate().rev() {
            let v = I * s.kappa * s.p; let x = (I * s.kappa * s.h).exp();
            refl[i] = (v - y) / (v + y); let q = x * refl[i] * x;
            y = v * (ONE - q) / (ONE + q);
        }
        let y0 = I * b0 * sc.p(e0); let mut u = y0 * 2.0 / (y0 + y); let r = u - ONE;
        for (i, s) in slabs.iter_mut().enumerate() {
            let x = (I * s.kappa * s.h).exp();
            s.a = u / (ONE + x * refl[i] * x); s.b = refl[i] * x * s.a; u = x * s.a + s.b;
        }
        Planar { kx, flip: !top, height: sc.height, slabs, beta: b0, beta_out: b1, r, t: u }
    }
    /// (u, ∂x u, ∂z u) at x, z.
    pub fn sample(&self, x: f64, z: f64) -> (c64, c64, c64) {
        let (u, d) = self.depth(z); let e = cis(self.kx * x);
        (u * e, I * self.kx * u * e, d * e)
    }
    pub fn depth(&self, z: f64) -> (c64, c64) {
        let z = if self.flip { self.height - z } else { z };
        let (u, d) = if z < 0.0 { let (i, r) = ((I * self.beta * z).exp(), self.r * (-I * self.beta * z).exp()); (i + r, I * self.beta * (i - r)) }
        else if let Some(s) = self.slabs.iter().find(|s| z < s.z0 + s.h) {
            let (i, r) = (s.a * (I * s.kappa * (z - s.z0)).exp(), s.b * (I * s.kappa * (s.z0 + s.h - z)).exp()); (i + r, I * s.kappa * (i - r))
        } else { let v = self.t * (I * self.beta_out * (z - self.height)).exp(); (v, I * self.beta_out * v) };
        (u, if self.flip { -d } else { d })
    }
    /// Down- and up-going amplitudes of layer i referenced to its top and bottom, with the longitudinal wavenumber.
    pub fn layer(&self, i: usize) -> (c64, c64, c64) { let s = &self.slabs[i]; (s.a, s.b, s.kappa) }
}
