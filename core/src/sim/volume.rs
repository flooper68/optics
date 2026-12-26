//! Method `volume` for currents in a material at rest: cells only in the material, and every bar of current acts on every other one straight through empty space.
//!
//! It is made to check `spread`, and so it does most things in another way: no box and no grid around the material, bars from the middle of one cell to the middle of the next, and no steps in time.
//! The motion must repeat after `duration`. Its field is split into tones, each tone is solved by itself, and the sum gives the push and the heat. The two methods share only the formulas of the magnets, the share of material in a bar ([`Problem::line`]), the gaps in it ([`Pieces`]) and the small equations that keep currents closed.
use super::{currents::Closed, equation::Equation, fields::MU0, magnet, pieces::Pieces, problem::*, record::*, Quantity};
use num_complex::Complex64 as C;
use std::f64::consts::PI;

/// ∫ 1/|r − r′| over a block around the origin.
fn block(p: [f64; 3], half: [f64; 3]) -> f64 {
    let mut sum = 0.0; for k in 0..8usize { let sign = if k.count_ones() % 2 == 1 { 1.0 } else { -1.0 }; let d: [f64; 3] = std::array::from_fn(|a| if k >> a & 1 == 1 { half[a] - p[a] } else { -half[a] - p[a] }); let r = d.iter().map(|v| v * v).sum::<f64>().sqrt();
        for a in 0..3 { let (u, v) = (d[(a + 1) % 3], d[(a + 2) % 3]); let q = u.hypot(v); if q > 0.0 { sum += sign * u * v * (d[a] / q).asinh(); } if d[a] != 0.0 { sum -= sign * d[a] * d[a] / 2.0 * (u * v / (d[a] * r)).atan(); } } } sum
}
struct Bar { along: usize, cell: [usize; 3], at: [f64; 3] }

pub fn solve(p: &Problem, eq: &Equation) -> Result<Report, String> {
    if !eq.quiet() { return Err("The method “volume” needs the equation for currents.".into()); } p.only(&["fill", "magnets", "step", "duration"])?; for m in &p.magnets { m.check()?; }
    if p.probes.iter().any(|q| !matches!(q, Probe::Force { .. } | Probe::Torque { .. } | Probe::Heat {} | Probe::Field { quantity: Quantity::Magnetic, .. })) { return Err("The method “volume” gives only force, torque, heat and the magnetic field.".into()); }
    let moments = (p.duration / p.step).round() as usize; if p.step <= 0.0 || moments < 4 || p.space.cell <= 0.0 || p.space.fine.iter().any(|f| f.3 <= 0.0) || (moments as f64 * p.step / p.duration - 1.0).abs() > 1e-6 { return Err("The method “volume” needs at least four equal steps in “duration”.".into()); }
    if p.frames.is_some() || p.every > 1 { return Err("The method “volume” stores no pictures and gives every moment. Leave out “frames” and “every”.".into()); }
    // Cells of equal size, fitted to the material. Along each axis they are as small as the smallest range of `fine` asks for.
    let real: Vec<_> = p.fill.iter().filter(|s| s.hold > 0.0).map(|s| s.shape.bounds()).collect(); if real.is_empty() { return Err("There is no material that conducts.".into()); }
    let lo: [f64; 3] = std::array::from_fn(|a| real.iter().map(|b| b.0[a]).fold(f64::INFINITY, f64::min)); let hi: [f64; 3] = std::array::from_fn(|a| real.iter().map(|b| b.1[a]).fold(f64::NEG_INFINITY, f64::max));
    let room = 1e-9 * (0..3).map(|a| p.space.to[a] - p.space.from[a]).fold(0.0, f64::max); if (0..3).any(|a| !(lo[a] >= p.space.from[a] - room && hi[a] <= p.space.to[a] + room)) { return Err("The material leaves the box.".into()); }
    let n: [usize; 3] = std::array::from_fn(|a| ((hi[a] - lo[a]) / p.space.fine.iter().filter(|f| f.0 == a).map(|f| f.3).fold(p.space.cell, f64::min) - 1e-6).ceil().max(1.0) as usize); let h: [f64; 3] = std::array::from_fn(|a| (hi[a] - lo[a]) / n[a] as f64); let size: f64 = h.iter().product(); if n.iter().map(|v| *v as f64).product::<f64>() > 2e5 { return Err("There are too many cells for this method. Use larger ones.".into()); }
    let pieces = Pieces::new(p, &std::array::from_fn(|a| (0..=n[a]).map(|i| lo[a] + i as f64 * h[a]).collect()))?;
    let (mut bars, mut holds, mut ends) = (vec![], vec![], vec![]); let mut names = std::collections::HashMap::new();
    for along in 0..3 { let (u, w) = ((along + 1) % 3, (along + 2) % 3); let planes: Vec<f64> = (0..n[along]).map(|i| lo[along] + (i as f64 + 0.5) * h[along]).collect(); if planes.len() < 2 { continue; }
        for j in 0..n[w] { for i in 0..n[u] { let (mut from, mut to) = ([0.0; 3], [0.0; 3]); for (a, k) in [(u, i), (w, j)] { from[a] = lo[a] + k as f64 * h[a]; to[a] = from[a] + h[a]; }
        let shut = |k: usize| pieces.as_ref().is_some_and(|s| { let mut q = [0; 3]; q[along] = k; q[u] = i; q[w] = j; let mut next = q; next[along] += 1; !s.joined(q, next) });
        for (k, bar) in p.line(along, &planes, from, to, &shut).into_iter().enumerate() { let Some((sum, _)) = bar else { continue }; let mut cell = [0; 3]; cell[along] = k; cell[u] = i; cell[w] = j; let mut next = cell; next[along] += 1; let mut at: [f64; 3] = std::array::from_fn(|a| lo[a] + (cell[a] as f64 + 0.5) * h[a]); at[along] += h[along] / 2.0;
        if bars.len() == 60_000 || (bars.len() + 1) * moments > 20_000_000 { return Err("There are too many bars of current for this method. Use larger cells or fewer steps.".into()); }
        let mut name = |c: [usize; 3]| { let count = names.len(); *names.entry(c).or_insert(count) }; ends.push([name(cell), name(next)]); bars.push(Bar { along, cell, at }); holds.push(sum * size / (h[along] * h[along])); } } } }
    if bars.is_empty() { return Err("The material is thinner than the cells.".into()); }
    let closed = Closed::new(ends, names.len(), &holds)?; let count = bars.len();
    // How strongly two bars side by side act on each other: only their distance in cells counts.
    let half = h.map(|v| v / 2.0); let near = [(-0.8611363115940526, 0.3478548451374538), (-0.3399810435848563, 0.6521451548625461), (0.3399810435848563, 0.6521451548625461), (0.8611363115940526, 0.3478548451374538)]; let far = [(-0.5773502691896257, 1.0), (0.5773502691896257, 1.0)];
    let table: Vec<f64> = (0..n[0] * n[1] * n[2]).map(|i| { let c = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; let g: &[(f64, f64)] = if c.iter().all(|v| *v < 3) { &near } else { &far }; let mut s = 0.0; for (x, u) in g { for (y, v) in g { for (z, w) in g { s += u * v * w / 8.0 * block([c[0] as f64 * h[0] + x * half[0], c[1] as f64 * h[1] + y * half[1], c[2] as f64 * h[2] + z * half[2]], half); } } } s / size }).collect();
    let groups: [Vec<usize>; 3] = std::array::from_fn(|a| (0..count).filter(|i| bars[*i].along == a).collect());
    let answer = |f: &[C]| -> Vec<C> { let part = |i: usize| { let b = &bars[i]; let k = MU0 / (4.0 * PI) * h[b.along] * h[b.along]; groups[b.along].iter().map(|j| { let o = &bars[*j].cell; let d = |a: usize| b.cell[a].abs_diff(o[a]); f[*j] * table[(d(2) * n[1] + d(1)) * n[0] + d(0)] }).sum::<C>() * k };
        if count < 1500 || std::thread::available_parallelism().map_or(true, |v| v.get() < 3) { return (0..count).map(part).collect(); } let part = &part; let each = count.div_ceil(16); let next = &std::sync::atomic::AtomicUsize::new(0); std::thread::scope(|s| { let all: Vec<_> = (0..4).map(|_| s.spawn(move || { let mut mine = vec![]; loop { let g = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed); if g * each >= count { return mine; } mine.push((g, (g * each..((g + 1) * each).min(count)).map(part).collect::<Vec<C>>())); } })).collect(); let mut all: Vec<_> = all.into_iter().flat_map(|h| h.join().unwrap()).collect(); all.sort_by_key(|g| g.0); all.into_iter().flat_map(|g| g.1).collect() }) };
    let shown = |z: &[C], c: f64| -> Vec<C> { let (re, im): (Vec<f64>, Vec<f64>) = z.iter().map(|v| (v.re, v.im)).unzip(); closed.part(c, &holds, &re).into_iter().zip(closed.part(c, &holds, &im)).map(|(a, b)| C::new(a, b)).collect() };
    // The motion of the magnets, and the tones in it.
    let fields: Vec<Vec<([f64; 3], [f64; 3])>> = (0..=moments).map(|t| bars.iter().map(|b| magnet::field(&p.magnets, b.at, t as f64 * p.step)).collect()).collect(); let along = |t: usize, i: usize| fields[t][i].0[bars[i].along] * h[bars[i].along];
    let top = (0..count).map(|i| along(0, i).abs()).fold(0.0, f64::max); if (0..count).any(|i| (along(moments, i) - along(0, i)).abs() > 1e-6 * top) { return Err("The magnets are not back in place after “duration”.".into()); }
    let mut flow = vec![vec![0.0; count]; moments]; let mut rounds = 0; let mut strongest = 0.0f64;
    for tone in 1..moments.div_ceil(2) {
        let turn = |t: usize, sign: f64| C::from_polar(1.0, sign * 2.0 * PI * (tone * t % moments) as f64 / moments as f64); let omega = 2.0 * PI * tone as f64 / p.duration;
        let push: Vec<C> = (0..count).map(|i| (0..moments).map(|t| along(t, i) * turn(t, -1.0)).sum::<C>() * (2.0 / moments as f64) * C::new(0.0, -omega)).collect();
        // f / holds + iω · answer(f) = push, up to a gradient: conjugate gradients for a symmetric complex matrix.
        // The two halves of the push are solved one after the other: a push that turns in a circle has no square, and would stop them at once.
        let sum = |a: &[C], b: &[C]| a.iter().zip(b).map(|(a, b)| a * b).sum::<C>(); let norm = |z: &[C]| z.iter().zip(&holds).map(|(z, h)| z.norm_sqr() / h).sum::<f64>(); let per = |z: &[C]| z.iter().zip(&holds).map(|(z, h)| z / h).collect::<Vec<C>>();
        let whole = norm(&shown(&push, 1.0)); strongest = strongest.max(whole); if whole <= 1e-9 * strongest { continue; }
        for unit in [C::new(1.0, 0.0), C::new(0.0, 1.0)] {
        let half: Vec<C> = push.iter().map(|v| C::new(if unit.im == 0.0 { v.re } else { v.im }, 0.0)).collect(); let mut z = shown(&half, 1.0); if norm(&z) <= 1e-10 * whole { continue; } let mut r = per(&z); let mut f = vec![C::default(); count]; let mut d = z.clone(); let mut rz = sum(&r, &z); let mut done = false;
        for _ in 0..400 { rounds += 1; let a = answer(&d); let ad: Vec<C> = (0..count).map(|i| d[i] / holds[i] + C::new(0.0, omega) * a[i]).collect(); let t = rz / sum(&d, &ad); for i in 0..count { f[i] += t * d[i]; r[i] -= t * ad[i]; } z = shown(&r, 1.0); r = per(&z); if norm(&z) <= 1e-10 * whole { done = true; break; } let new = sum(&r, &z); let turn = new / rz; rz = new; for i in 0..count { d[i] = z[i] + turn * d[i]; } }
        if !done { return Err("The equations of a tone did not settle.".into()); } for t in 0..moments { let w = turn(t, 1.0); for i in 0..count { flow[t][i] += (f[i] * unit * w).re; } } }
    }
    let mut out = Report { method: p.method.clone(), cells: names.len(), nodes: n.map(|v| v + 1), planes: std::array::from_fn(|a| (0..=n[a]).map(|i| lo[a] + i as f64 * h[a]).collect()), dt: p.step, steps: rounds, probes: p.probes.iter().map(|q| Series { probe: q.clone(), values: vec![] }).collect(), ..Default::default() };
    for t in 0..moments { let (mut force, mut torque, mut heat) = ([0.0; 3], [0.0; 3], 0.0); for (i, b) in bars.iter().enumerate() { let mut l = [0.0; 3]; l[b.along] = flow[t][i] * h[b.along]; let push = magnet::cross(l, fields[t][i].1); let turn = magnet::cross(b.at, push); for a in 0..3 { force[a] += push[a]; torque[a] += turn[a]; } heat += flow[t][i] * flow[t][i] / holds[i]; }
        out.times.push(t as f64 * p.step); for s in &mut out.probes { s.values.push(match &s.probe { Probe::Force { axis } => force[*axis], Probe::Torque { axis, around } => torque[*axis] - magnet::cross(*around, force)[*axis], Probe::Field { axis, at, .. } => {
            // Each bar is a block with an even current, whose field follows from the pull of a block.
            let mut b = magnet::field(&p.magnets, *at, t as f64 * p.step).1[*axis]; for (i, o) in bars.iter().enumerate() { let mut j = [0.0; 3]; j[o.along] = flow[t][i] * h[o.along] / size; b += MU0 / (4.0 * PI) * magnet::cross(j, magnet::block(std::array::from_fn(|a| at[a] - o.at[a]), half).0)[*axis]; } b }
            _ => heat }); } } Ok(out)
}
