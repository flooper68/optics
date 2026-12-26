//! Layers that swallow waves at an open side. The field remembers its slope there, and the memory fades (convolutional perfectly matched layer).

/// `take`: absorption, `stretch`: how much longer the layer seems, `low`: keeps slow fields from being held forever. All per time.
/// Returns the share of the memory that is kept in a step, the share of the slope that enters it, and the share of the slope that acts directly.
pub fn memory(take: f64, stretch: f64, low: f64, dt: f64) -> [f64; 3] {
    let kept = (-(take / stretch + low) * dt).exp(); [kept, if take > 0.0 { take / (take + stretch * low) / stretch * (kept - 1.0) } else { 0.0 }, 1.0 / stretch]
}
/// The layers above and below a periodic structure lit by light of frequency 1: `cells` of `size` at both ends of `n`, seen at the place `k`.
/// The stretch keeps bound tails away from the outer wall, where they would otherwise pick up gain.
pub fn around_light(k: f64, n: usize, cells: usize, size: f64, dt: f64) -> [f64; 3] {
    let d = cells as f64 * size; let t = (((cells as f64 - k).max(k - (n - cells) as f64)) * size / d).max(0.0).powi(3); memory(32.0 / d * t, 1.0 + 4.0 * t, 0.1, dt)
}
