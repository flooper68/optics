//! Exact field of the uniform layers without shapes.
use crate::{math::*, scene::Scene};

struct Slab { z0: f64, h: f64, kappa: c64, p: c64, a: c64, b: c64 }
pub struct Planar { kx: f64, flip: bool, height: f64, slabs: Vec<Slab>, beta: c64, beta_out: c64, /** Flux factors outside: 1 for TE, 1/ε for TM. */ outer: (c64, c64), pub r: c64, pub t: c64 }

impl Planar {
    /// Unit wave exp(i kx x) arriving from the superstrate (`top`) or from the substrate.
    pub fn new(sc: &Scene, kx: f64, top: bool) -> Planar {
        let ls: Vec<(f64, f64, c64)> = if top { sc.layers.iter().map(|l| (l.z0, l.h, l.eps)).collect() }
            else { sc.layers.iter().rev().map(|l| (sc.height - l.z0 - l.h, l.h, l.eps)).collect() };
        let (e0, e1) = if top { (sc.sup, sc.sub) } else { (sc.sub, sc.sup) };
        let k = |e: c64| wave_sqrt(e - kx * kx);
        let mut slabs: Vec<Slab> = ls.iter().map(|&(z0, h, e)| { let kp = k(e); Slab { z0, h, kappa: if kp.norm() < 1e-9 { c(1e-9) } else { kp }, p: sc.p(e), a: ZERO, b: ZERO } }).collect();
        let (b0, b1) = (k(e0), k(e1));
        // Works with reflections, never with the field at a boundary: that is zero at the nodes of a mirror.
        let v: Vec<c64> = [b0 * sc.p(e0)].into_iter().chain(slabs.iter().map(|s| s.kappa * s.p)).chain([b1 * sc.p(e1)]).collect();
        let fresnel = |i: usize| (v[i] - v[i + 1]) / (v[i] + v[i + 1]); let n = slabs.len(); let mut below = vec![ZERO; n + 1]; // Reflection just above boundary i.
        let mut inner = ZERO; for i in (0..=n).rev() { let f = fresnel(i); below[i] = (f + inner) / (ONE + f * inner); if i > 0 { let x = (I * slabs[i - 1].kappa * slabs[i - 1].h).exp(); inner = x * below[i] * x; } }
        let r = below[0]; let mut down = ONE;
        for i in 0..=n { let f = fresnel(i); let x = if i < n { (I * slabs[i].kappa * slabs[i].h).exp() } else { ZERO }; let back = if i < n { x * below[i + 1] * x } else { ZERO }; let a = down * (ONE + f) / (ONE + f * back); if i < n { slabs[i].a = a; slabs[i].b = below[i + 1] * x * a; down = a * x; } else { down = a; } }
        let u = down;
        Planar { kx, flip: !top, height: sc.height, slabs, beta: b0, beta_out: b1, outer: (sc.p(e0), sc.p(e1)), r, t: u }
    }
    /// (u, ∂x u, ∂z u) at x, z.
    pub fn sample(&self, x: f64, z: f64) -> (c64, c64, c64) {
        let (u, d) = self.depth(z); let e = cis(self.kx * x);
        (u * e, I * self.kx * u * e, d * e)
    }
    /// u and p ∂z u. Both are continuous, so the value on a boundary does not depend on the side.
    pub fn flux(&self, z: f64) -> (c64, c64) {
        let (u, d) = self.depth(z); let z = if self.flip { self.height - z } else { z };
        (u, d * if z < 0.0 { self.outer.0 } else { self.slabs.iter().find(|s| z < s.z0 + s.h).map_or(self.outer.1, |s| s.p) })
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
