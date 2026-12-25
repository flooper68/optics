//! Dense linear algebra helpers, quadrature and cylinder functions.
use faer::prelude::*;
pub use faer::{c64, Mat};
use std::f64::consts::PI;

pub type CMat = Mat<c64>;
pub const I: c64 = c64 { re: 0.0, im: 1.0 };
pub const ZERO: c64 = c64 { re: 0.0, im: 0.0 };
pub const ONE: c64 = c64 { re: 1.0, im: 0.0 };
pub fn c(re: f64) -> c64 { c64::new(re, 0.0) }
pub fn cis(t: f64) -> c64 { c64::new(t.cos(), t.sin()) }

/// Square root on the branch of a decaying or forward-travelling wave for exp(-iωt).
pub fn wave_sqrt(z: c64) -> c64 {
    let r = z.sqrt();
    if r.im < 0.0 && r.im.abs() > 1e-14 * r.norm() || (r.im.abs() <= 1e-14 * r.norm() && r.re < 0.0) { -r } else { r }
}

pub fn eye(n: usize) -> CMat { Mat::identity(n, n) }
pub fn diag(d: &[c64]) -> CMat { Mat::from_fn(d.len(), d.len(), |i, j| if i == j { d[i] } else { ZERO }) }
/// diag(d) · m
pub fn row_scale(d: &[c64], m: &CMat) -> CMat { Mat::from_fn(m.nrows(), m.ncols(), |i, j| d[i] * m[(i, j)]) }
/// m · diag(d)
pub fn col_scale(m: &CMat, d: &[c64]) -> CMat { Mat::from_fn(m.nrows(), m.ncols(), |i, j| m[(i, j)] * d[j]) }
pub fn scale(m: &CMat, s: c64) -> CMat { Mat::from_fn(m.nrows(), m.ncols(), |i, j| m[(i, j)] * s) }
pub fn inv(m: &CMat) -> CMat { m.partial_piv_lu().solve(eye(m.nrows())) }
/// Solve a x = b.
pub fn solve(a: &CMat, b: &CMat) -> CMat { a.partial_piv_lu().solve(b) }
/// Solve x a = b.
pub fn rsolve(a: &CMat, b: &CMat) -> CMat {
    a.transpose().to_owned().partial_piv_lu().solve(b.transpose()).transpose().to_owned()
}
pub fn col(v: &[c64]) -> CMat { Mat::from_fn(v.len(), 1, |i, _| v[i]) }
pub fn to_vec(m: &CMat) -> Vec<c64> { (0..m.nrows()).map(|i| m[(i, 0)]).collect() }
pub fn mul_vec(m: &CMat, v: &[c64]) -> Vec<c64> {
    let mut out = vec![ZERO; m.nrows()];
    for j in 0..m.ncols() { let x = v[j]; for i in 0..m.nrows() { out[i] += m[(i, j)] * x; } }
    out
}
pub fn all_finite(m: &CMat) -> bool { (0..m.ncols()).all(|j| (0..m.nrows()).all(|i| m[(i, j)].re.is_finite() && m[(i, j)].im.is_finite())) }

pub fn eig(m: &CMat) -> Result<(Vec<c64>, CMat), String> {
    let e = m.eigen().map_err(|e| format!("The eigenvalue solver did not converge ({e:?})."))?;
    let s = e.S();
    let vals = (0..m.nrows()).map(|i| s.column_vector()[i]).collect();
    Ok((vals, e.U().to_owned()))
}
/// Squared wave numbers without the imaginary parts that are only rounding of the eigenvalue solver.
/// Otherwise a wave that travels freely can get a negative imaginary part, and `wave_sqrt` turns it around.
pub fn settled(l: Vec<c64>) -> Vec<c64> {
    let small = 1e-13 * l.iter().map(|v| v.norm()).fold(1.0, f64::max);
    l.into_iter().map(|v| if v.im.abs() < small { c(v.re) } else { v }).collect()
}
/// Ascending eigenvalues of a Hermitian matrix.
pub fn eigvals_hermitian(m: &CMat) -> Result<Vec<f64>, String> {
    m.self_adjoint_eigenvalues(faer::Side::Lower).map_err(|e| format!("The eigenvalue solver did not converge ({e:?})."))
}

fn norm1(m: &CMat) -> f64 {
    (0..m.ncols()).map(|j| (0..m.nrows()).map(|i| m[(i, j)].norm()).sum::<f64>()).fold(0.0, f64::max)
}
/// Matrix exponential: [6/6] Padé approximant with scaling and squaring.
pub fn expm(a: &CMat) -> CMat {
    let n = a.nrows();
    let s = (norm1(a) / 0.5).log2().ceil().max(0.0) as i32;
    let a = scale(a, c(0.5f64.powi(s)));
    let (q, mut k) = (6usize, 1.0f64);
    let mut x = eye(n);
    let (mut num, mut den) = (eye(n), eye(n));
    for j in 1..=q {
        k *= (q - j + 1) as f64 / ((j * (2 * q - j + 1)) as f64);
        x = &a * &x;
        let t = scale(&x, c(k));
        num = &num + &t;
        den = if j % 2 == 0 { &den + &t } else { &den - &t };
    }
    let mut r = solve(&den, &num);
    for _ in 0..s { r = &r * &r; }
    r
}

/// Gauss–Legendre nodes and weights on [-1, 1].
pub fn gauss(n: usize) -> Vec<(f64, f64)> {
    (0..n).map(|i| {
        let mut x = (PI * (i as f64 + 0.75) / (n as f64 + 0.5)).cos();
        let mut d = 0.0;
        for _ in 0..100 {
            let (mut p0, mut p1) = (1.0, x);
            if n == 1 { p1 = x; }
            for k in 2..=n { let p = ((2 * k - 1) as f64 * x * p1 - (k - 1) as f64 * p0) / k as f64; p0 = p1; p1 = p; }
            d = n as f64 * (x * p1 - p0) / (x * x - 1.0);
            let dx = p1 / d; x -= dx;
            if dx.abs() < 1e-15 { break; }
        }
        (x, 2.0 / ((1.0 - x * x) * d * d))
    }).collect()
}

const EULER: f64 = 0.577_215_664_901_532_9;
/// J_0..J_nmax for complex argument by downward recurrence.
pub fn bessel_j(nmax: usize, z: c64) -> Vec<c64> {
    if z.norm() < 1e-300 { let mut v = vec![ZERO; nmax + 1]; v[0] = ONE; return v; }
    let m = (nmax.max(z.norm().ceil() as usize) + 24 + (z.norm().sqrt() * 4.0) as usize) / 2 * 2;
    let mut j = vec![ZERO; m + 2];
    j[m] = c(1e-280);
    for k in (1..=m).rev() {
        j[k - 1] = z.inv() * (2.0 * k as f64) * j[k] - j[k + 1];
        // The largest part, not the length: the square of a length overflows here.
        if j[k - 1].re.abs().max(j[k - 1].im.abs()) > 1e100 { for v in j[k - 1..].iter_mut() { *v *= 1e-250; } }
    }
    // exp(∓iz) = J0 + 2 Σ (∓i)^k J_k; the sign with the larger magnitude avoids cancellation.
    let s = if z.im >= 0.0 { -I } else { I };
    let big = j.iter().map(|v| v.norm()).fold(0.0, f64::max);
    for v in j.iter_mut() { *v /= big; }
    let mut sum = j[0]; let mut p = ONE;
    for v in j.iter().take(m + 1).skip(1) { p *= s; sum += p * v * 2.0; }
    let f = (s * z).exp() / sum;
    j.truncate(nmax + 1);
    j.iter().map(|v| v * f).collect()
}
/// Hankel functions H^(1)_0..H^(1)_nmax.
pub fn hankel(nmax: usize, z: c64) -> Vec<c64> {
    let n = nmax.max(1);
    let (h0, h1) = if z.norm() > 14.0 {
        let asym = |nu: f64| {
            let mu = 4.0 * nu * nu; let (mut t, mut s) = (ONE, ONE); let mut last = 1.0;
            for k in 1..40 {
                t = t * I * ((mu - ((2 * k - 1) as f64).powi(2)) / (k as f64 * 8.0)) / z;
                if t.norm() > last { break; }
                last = t.norm(); s += t;
                if last < 1e-17 { break; }
            }
            (c(2.0 / PI) / z).sqrt() * (I * (z - nu * PI / 2.0 - PI / 4.0)).exp() * s
        };
        (asym(0.0), asym(1.0))
    } else {
        let m = 2 * ((z.norm() as usize + 30) / 2);
        let j = bessel_j(m, z);
        let mut s = ZERO;
        for k in 1..=m / 2 { let sg = if k % 2 == 0 { 1.0 } else { -1.0 }; s += j[2 * k] * (sg / k as f64); }
        let y0 = ((z * 0.5).ln() + EULER) * j[0] * (2.0 / PI) - s * (4.0 / PI);
        // Neumann's series for Y₁. The shorter way through J₁Y₀ − J₀Y₁ fails where J₀ is zero.
        let mut s = ZERO; for k in 1..(m / 2) { let sg = if k % 2 == 0 { 1.0 } else { -1.0 }; s += j[2 * k + 1] * (sg * (2 * k + 1) as f64 / (k * (k + 1)) as f64); }
        let y1 = ((z * 0.5).ln() + EULER - 1.0) * j[1] * (2.0 / PI) - j[0] * (2.0 / PI) / z - s * (2.0 / PI);
        (j[0] + I * y0, j[1] + I * y1)
    };
    let mut h = vec![h0, h1];
    for k in 1..n { let v = z.inv() * (2.0 * k as f64) * h[k] - h[k - 1]; h.push(v); }
    h.truncate(nmax + 1);
    h
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cylinder_functions_match_tables() {
        // Abramowitz & Stegun, tables 9.1 and 9.2.
        let j = bessel_j(2, c(1.0));
        assert!((j[0].re - 0.7651976865579666).abs() < 1e-14 && (j[2].re - 0.1149034849319005).abs() < 1e-14);
        let h = hankel(1, c(5.0));
        assert!((h[0].im + 0.3085176252490338).abs() < 1e-13 && (h[1].im - 0.1478631433912268).abs() < 1e-13);
        let z = 2.404825557695773; let at = |d: f64| hankel(1, c(z + d))[1].im; assert!((at(0.0) - (at(1e-3) + at(-1e-3)) / 2.0).abs() < 1e-6);
        // The series and the asymptotic expansion agree where they meet.
        let (a, b) = (hankel(1, c64::new(13.9999999, 2.0)), hankel(1, c64::new(14.0000001, 2.0)));
        assert!((a[0] - b[0]).norm() / a[0].norm() < 1e-6 && (a[1] - b[1]).norm() / a[1].norm() < 1e-6);
    }
    #[test]
    fn exponential_and_quadrature() {
        let r = expm(&Mat::from_fn(2, 2, |i, j| if i == j { ZERO } else { c(if i == 0 { 9.0 } else { -9.0 }) }));
        assert!((r[(0, 0)].re - 9f64.cos()).abs() < 1e-11 && (r[(0, 1)].re - 9f64.sin()).abs() < 1e-11);
        let s: f64 = gauss(7).iter().map(|(x, w)| w * x.powi(12)).sum();
        assert!((s - 2.0 / 13.0).abs() < 1e-14);
    }
}
