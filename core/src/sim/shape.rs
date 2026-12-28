//! Shapes that any method can ask whether they hold a point.
use serde::Deserialize;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "lowercase", deny_unknown_fields)]
pub enum Shape {
    /// A round sheet without thickness, across z. It lies on a grid plane.
    Disc { center: [f64; 3], radius: f64 },
    /// A straight round wire from one point to another, with flat ends.
    Wire { from: [f64; 3], to: [f64; 3], radius: f64 },
    Ball { center: [f64; 3], radius: f64 },
    Block { from: [f64; 3], to: [f64; 3] },
    /// Everything outside a round can that stands along z.
    Outside { center: [f64; 3], radius: f64, height: f64 },
}
impl Shape {
    /// Lowest and highest corner of a box around the shape.
    pub fn bounds(&self) -> ([f64; 3], [f64; 3]) {
        let around = |c: &[f64; 3], r: [f64; 3]| (std::array::from_fn(|a| c[a] - r[a]), std::array::from_fn(|a| c[a] + r[a]));
        match self { Shape::Disc { center, radius } => around(center, [*radius, *radius, 0.0]), Shape::Ball { center, radius } => around(center, [*radius; 3]), Shape::Wire { from, to, radius } => (std::array::from_fn(|a| from[a].min(to[a]) - radius), std::array::from_fn(|a| from[a].max(to[a]) + radius)), Shape::Block { from, to } => (std::array::from_fn(|a| from[a].min(to[a])), std::array::from_fn(|a| from[a].max(to[a]))), Shape::Outside { .. } => ([f64::NEG_INFINITY; 3], [f64::INFINITY; 3]) }
    }
    pub fn middle(&self) -> [f64; 3] { let (lo, hi) = self.bounds(); std::array::from_fn(|a| (lo[a] + hi[a]) / 2.0) }
    /// Whether the shape holds a point. `slack` is a small length, so that a point on the surface counts as inside.
    pub fn holds(&self, p: [f64; 3], slack: f64) -> bool {
        match self {
            Shape::Disc { center: c, radius } => (p[2] - c[2]).abs() <= slack && (p[0] - c[0]).hypot(p[1] - c[1]) <= radius + slack,
            Shape::Wire { from, to, radius } => { let d: [f64; 3] = std::array::from_fn(|a| to[a] - from[a]); let l2: f64 = d.iter().map(|v| v * v).sum(); let l = l2.sqrt(); let t: f64 = (0..3).map(|a| (p[a] - from[a]) * d[a]).sum::<f64>() / l; let r2: f64 = (0..3).map(|a| (p[a] - from[a]).powi(2)).sum::<f64>() - t * t; t >= -slack && t <= l + slack && r2.max(0.0).sqrt() <= radius + slack }
            Shape::Ball { center: c, radius } => (0..3).map(|a| (p[a] - c[a]).powi(2)).sum::<f64>().sqrt() <= radius + slack,
            Shape::Block { from, to } => (0..3).all(|a| p[a] >= from[a].min(to[a]) - slack && p[a] <= from[a].max(to[a]) + slack),
            Shape::Outside { center: c, radius, height } => (p[2] - c[2]).abs() >= height / 2.0 - slack || (p[0] - c[0]).hypot(p[1] - c[1]) >= radius - slack,
        }
    }
    /// Share of the straight piece a–b that lies outside the shape, for pieces that cross its round outline once.
    pub fn free(&self, a: [f64; 3], b: [f64; 3], slack: f64) -> f64 {
        let (ia, ib) = (self.holds(a, slack), self.holds(b, slack)); if ia && ib { return 0.0; } if !ia && !ib { return 1.0; }
        let (mut lo, mut hi) = (0.0, 1.0); for _ in 0..40 { let m = (lo + hi) / 2.0; if self.holds(std::array::from_fn(|k| a[k] + (b[k] - a[k]) * m), slack) == ia { lo = m } else { hi = m } } if ia { 1.0 - lo } else { lo }
    }
}
