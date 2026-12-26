//! The loop in time. Every solver that marches in time runs in it, for light as well as for fields, heat and circuits.
use crate::math::{c64, cis};
use std::f64::consts::PI;

/// Something that goes forward in time by equal steps.
pub trait March {
    /// Length of one step.
    fn dt(&self) -> f64;
    /// Goes from step `n` to `n + 1`.
    fn step(&mut self, n: usize) -> Result<(), String>;
}
/// Steps on from step `from` as long as `after` says so. It is told the number of steps that are done and the time. Returns that number.
pub fn run<M: March + ?Sized>(m: &mut M, from: usize, mut after: impl FnMut(&mut M, usize, f64) -> Result<bool, String>) -> Result<usize, String> {
    let dt = m.dt(); let mut n = from; loop { m.step(n)?; n += 1; if !after(m, n, n as f64 * dt)? { return Ok(n); } }
}

/// A march that starts with a pulse of light and is listened to at one frequency. Time is counted so that this frequency is 1.
pub trait Pulsed: March {
    /// Adds the field now, times this weight, to the sum at the frequency. Returns how strong the field is.
    fn gather(&mut self, weight: c64) -> f64;
    /// Strength of the field at places that are watched in every step.
    fn hear(&self) -> f64 { 0.0 }
    /// How much the sums changed since the last question, and how large they are.
    fn change(&mut self) -> Option<(f64, f64)> { None }
}
/// The pulse: its length and the time of its middle.
#[derive(Clone, Copy)]
pub struct Pulse { pub length: f64, pub middle: f64 }
impl Pulse {
    pub fn size(&self, t: f64) -> f64 { (-0.5 * ((t - self.middle) / self.length).powi(2)).exp() }
    /// The pulse at the frequency 1.
    pub fn at(&self, t: f64) -> c64 { cis(-(t - self.middle)) * self.size(t) }
}
/// When a run may end.
pub struct Ending {
    pub pulse: Pulse, /** Time between two sums, and between two questions whether it is quiet. */ pub gather: f64, pub ask: f64, pub weight: Weight,
    /** Pulse lengths after its middle before a run can count as quiet. */ pub wait: f64, /** Share of the strongest field that counts as quiet, and the change of the sums that counts as none. */ pub quiet: f64, pub same: f64, /** Quiet answers in a row that are needed. */ pub needed: usize,
    /** Time in which the sums fade out, which suppresses what still rings at other frequencies. */ pub fade: f64, /** Whether a quiet run also fades. */ pub fades: bool,
    /** Steps after which it gives up. It starts to fade this many fade times before. */ pub most: usize, pub reserve: f64, /** Whether it also stops there in the middle of a fade. */ pub strict: bool,
}
/// What one sum counts: 1, or twice the time that passes between two of them.
pub enum Weight { One, Time }
/// Marches until the field has died out. Returns the steps, and whether it was quiet at the end.
pub fn listen<M: Pulsed>(m: &mut M, e: &Ending) -> Result<(usize, bool), String> {
    let dt = m.dt(); let every = ((e.gather / dt) as usize).max(1); let check = ((e.ask / dt) as usize).max(1); let scale = match e.weight { Weight::One => 1.0, Weight::Time => 2.0 * every as f64 * dt };
    let (mut peak, mut recent, mut calm, mut end, mut stop, mut cut) = (0.0f64, 0.0f64, 0usize, f64::INFINITY, false, false);
    if e.strict && e.most == 0 { return Ok((0, false)); }
    let steps = run(m, 0, |m, step, now| {
        if step % every == 0 { let w = cis(now) * scale * if now < end { 1.0 } else { (0.5 + 0.5 * (PI * (now - end) / e.fade).cos()).max(0.0) }; recent = recent.max(m.gather(w)); }
        if stop || now > end + e.fade { return Ok(false); }
        recent = recent.max(m.hear());
        if step % check == 0 && end.is_infinite() {
            peak = peak.max(recent); let still = m.change().is_none_or(|(ch, to)| ch < e.same * to);
            calm = if now > e.pulse.middle + e.wait * e.pulse.length && recent < e.quiet * peak && still { calm + 1 } else { 0 };
            if calm >= e.needed && !e.fades { stop = true; } else if calm >= e.needed || now > e.most as f64 * dt - e.reserve * e.fade { end = now; } recent = 0.0;
        }
        cut = e.strict && step >= e.most; Ok(!cut)
    })?;
    Ok((steps, calm >= e.needed && !cut))
}

/// Seconds that a calculation took. Browsers have no clock here; there, the page measures the time.
pub struct Watch(#[cfg(not(target_arch = "wasm32"))] std::time::Instant);
impl Watch {
    #[cfg(not(target_arch = "wasm32"))] pub fn start() -> Watch { Watch(std::time::Instant::now()) }
    #[cfg(not(target_arch = "wasm32"))] pub fn seconds(&self) -> f64 { self.0.elapsed().as_secs_f64() }
    #[cfg(target_arch = "wasm32")] pub fn start() -> Watch { Watch() }
    #[cfg(target_arch = "wasm32")] pub fn seconds(&self) -> f64 { 0.0 }
}
