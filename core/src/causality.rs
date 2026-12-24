//! Kramers–Kronig check: the real part of ε calculated from the absorption in a window of photon energies.
use crate::material::{Material, EV_NM};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

/// `tails` adds the absorption outside the window from the model, times this factor; only oscillator models know it.
#[derive(Deserialize)] pub struct Request { pub material: Material, pub from: f64, pub to: f64, pub intervals: usize, #[serde(default)] pub tails: Option<f64> }
#[derive(Serialize)]
pub struct Reply { pub energy: Vec<f64>, pub real: Vec<f64>, pub loss: Vec<f64>, pub rebuilt: Vec<f64>, /** Largest error in the middle of the window, and its energy. */ pub worst: (f64, f64), /** Largest change when the intervals are doubled. */ pub change: f64, pub background: f64 }

fn simpson(f: &[f64], h: f64) -> f64 { let n = f.len() - 1; h / 3.0 * (f[0] + f[n] + (1..n).map(|i| if i % 2 == 1 { 4.0 } else { 2.0 } * f[i]).sum::<f64>()) }

pub fn check(q: &Request) -> Result<Reply, String> {
    let (a, b) = (q.from, q.to); if !(a >= 0.0 && b > a) { return Err("The window must start at 0 eV or above and end higher.".into()); } if !(32..=16384).contains(&q.intervals) { return Err("Use between 32 and 16384 intervals.".into()); }
    let eps = |v: f64| q.material.eps(EV_NM / v.max(1e-9)); let weight = |v: f64| eps(v).map(|e| v.max(1e-9) * e.im); let background = if let Material::Oscillator { epsilon_infinity, .. } = &q.material { *epsilon_infinity } else { 1.0 };
    let energy: Vec<f64> = (0..=100).map(|i| a + (b - a) * (0.05 + 0.9 * i as f64 / 100.0)).collect(); let real = energy.iter().map(|w| eps(*w).map(|e| e.re)).collect::<Result<Vec<_>, _>>()?; let loss = energy.iter().map(|w| eps(*w).map(|e| e.im)).collect::<Result<Vec<_>, _>>()?;
    let sampled = |a: f64, b: f64, n: usize| (0..=n).map(|i| weight(a + (b - a) * i as f64 / n as f64)).collect::<Result<Vec<f64>, _>>();
    let tails = match (q.tails, &q.material) { (None, _) => None, (Some(k), Material::Oscillator { .. }) => { let top = 100f64.max(3.0 * b); // A narrow line outside the window needs its own fine steps, so each tail is divided around every line.
            let Material::Oscillator { terms, .. } = &q.material else { unreachable!() }; let mut parts: Vec<(f64, f64, Vec<f64>)> = vec![];
            for (lo, hi) in [(0.0, a), (b, top)] { let mut at = vec![lo, hi]; for t in terms { for s in [-300.0, -30.0, -3.0, 0.0, 3.0, 30.0, 300.0] { let v = t.omega0 + s * t.gamma.max(1e-9); if v > lo && v < hi { at.push(v); } } } at.sort_by(f64::total_cmp); for w in at.windows(2) { if w[1] - w[0] > 1e-12 { parts.push((w[0], w[1], sampled(w[0], w[1], 2048)?)); } } }
            Some((k, parts)) } _ => return Err("Only an oscillator model can supply what lies outside the window.".into()) };
    // The value at the pole is subtracted, which leaves a smooth integrand and a logarithm.
    let run = |n: usize| -> Result<Vec<f64>, String> {
        let n = n + n % 2; let h = (b - a) / n as f64; let f = sampled(a, b, n)?;
        energy.iter().map(|&w| {
            let fw = weight(w)?; let slope = { let d = ((b - a) * 1e-6).min((w - a) / 2.0).min((b - w) / 2.0); (weight(w + d)? - weight(w - d)?) / (2.0 * d) / (2.0 * w) };
            let g: Vec<f64> = f.iter().enumerate().map(|(i, f)| { let v = a + i as f64 * h; if (v - w).abs() < 1e-7 * (b - a) { slope } else { (f - fw) / (v * v - w * w) } }).collect();
            let mut s = simpson(&g, h) + fw / (2.0 * w) * (((b - w) / (b + w) * (a + w) / (a - w)).abs()).ln();
            if let Some((k, parts)) = &tails { for (a, b, f) in parts { let (a, b) = (*a, *b); let h = (b - a) / (f.len() - 1) as f64; let g: Vec<f64> = f.iter().enumerate().map(|(i, f)| { let v = a + i as f64 * h; f / (v * v - w * w) }).collect(); s += k * simpson(&g, h); } }
            Ok(background + 2.0 / PI * s)
        }).collect()
    };
    let (rebuilt, fine) = (run(q.intervals)?, run(2 * q.intervals)?); let mut worst = (0.0, energy[50]); let mut change: f64 = 0.0;
    for i in 10..91 { let e = (rebuilt[i] - real[i]).abs(); if e > worst.0 { worst = (e, energy[i]); } change = change.max((rebuilt[i] - fine[i]).abs()); }
    Ok(Reply { energy, real, loss, rebuilt, worst, change, background })
}
