//! Method `waves` for the curl: Maxwell's equations in time on a staggered grid with cells of different size (finite differences in time).
//! Metal may cut cells, open sides swallow waves, and circuits feed the metal.
use super::{clock::March, equation::*, fields::*, layer::memory, mesh::Mesh, problem::*, record::Energy, Stepper};
/// Step of time: a share of the longest one that stays stable.
pub fn longest(p: &Problem, eq: &Equation, m: &Mesh) -> f64 { p.pace / eq.speed() / (0..3).map(|a| m.smallest(a).powi(-2)).sum::<f64>().sqrt() }

/// One edge of a source: axis, node, share of the current, new = keep·old + curl part·gain − push·volt.
struct Feed { a: usize, i: usize, keep: f32, gain: f32, push: f64, share: f64, length: f64 }
struct Drive { edges: Vec<Feed>, ohm: f64, volt: Signal, length: f64 }
/// Memory of the layers that swallow waves, for one plane across z.
#[derive(Clone, Default)]
struct Memory { x: Vec<f32>, y: Vec<f32>, z: Vec<f32> }
/// Factors of a layer at one place: memory kept, share of the slope that enters, and 1/spacing.
type Layer = Vec<[f32; 2]>;
/// A cut face: normal axis, node, and the weights of its four edges.
struct Cut { a: usize, i: usize, w: [f32; 4], shrink: f64 }

pub struct Waves {
    f: Fields, dt: f64, /** dt/(ε·spacing) at nodes and dt/(µ·size) in cells, by axis. */ ce: [Vec<f32>; 3], ch: [Vec<f32>; 3], pe: [Layer; 3], ph: [Layer; 3], me: Vec<Memory>, mh: Vec<Memory>,
    still: [Vec<u32>; 3], cuts: Vec<Cut>, drives: Vec<Drive>, threads: usize, account: bool, given: f64, heat: f64, left: f64, hold: f64, slow: f64,
}

/// Runs a job for every plane. Each thread takes the next few planes when it is done, because the cores of one computer can differ in speed.
fn planes<T: Send>(threads: usize, items: Vec<T>, job: impl Fn(usize, T) + Sync) {
    if threads < 2 { for (l, t) in items.into_iter().enumerate() { job(l, t); } return; }
    let few = items.len().div_ceil(threads * 5); let rest = std::sync::Mutex::new(items.into_iter().enumerate()); let (job, rest) = (&job, &rest);
    std::thread::scope(|s| for _ in 0..threads { s.spawn(move || loop { let part: Vec<(usize, T)> = rest.lock().unwrap().by_ref().take(few).collect(); if part.is_empty() { break; } for (l, t) in part { job(l, t); } }); });
}

impl Waves {
    pub fn new(p: &Problem, eq: &Equation) -> Result<Waves, String> {
        if eq.quiet() { return Err(format!("In the equation “{}” no wave runs. Use the method “spread”.", eq.name)); }
        if eq.operator != Operator::Curl { return Err("The method “waves” needs an equation with a curl.".into()); } p.only(&["metal", "sources", "duration", "pace", "energy"])?; if p.space.sides.is_some_and(|s| s.contains(&Side::Closed)) { return Err("A closed side needs an equation with a slope. For waves, a side is open or metal.".into()); } let (hold, slow) = (eq.hold, 1.0 / eq.pass);
        let f = Fields::new(p, eq)?; let m = &f.mesh; let n = f.n; if p.pace <= 0.0 || p.pace > 1.0 { return Err("The pace must lie between 0 and 1.".into()); }
        let dt = longest(p, eq, &m); let lay = m.layer;
        // Layers: absorption grows with the cube of the depth. Below the frequency `low`, whose wave is five times as long as the box, fields see a layer that is stretched but does not absorb.
        let longest = (0..3).map(|a| m.at[a][n[a] - 1] - m.at[a][0]).fold(0.0, f64::max); let low = eq.speed() / (5.0 * longest); let ratio = eq.ratio();
        let shape = |a: usize, i: f64| { let end = (n[a] - 1) as f64; let k = lay as f64; let (lo, hi) = (if m.open[2 * a] { (k - i) / k } else { 0.0 }, if m.open[2 * a + 1] { (i - (end - k)) / k } else { 0.0 }); let d = lo.max(hi).max(0.0); let h = if lo > hi { m.size(a, 0) } else { m.size(a, n[a] - 2) };
            let s = 0.8 * 4.0 / (ratio * h) * d.powi(3); let kappa = 1.0 + 6.0 * d.powi(3); let alpha = 2.0 * std::f64::consts::PI * low * hold; let [b, c, _] = memory(s / hold, kappa, alpha / hold, dt); (kappa, b, c) };
        let ce = std::array::from_fn(|a| (0..n[a]).map(|i| (dt / hold / m.dual(a, i) / shape(a, i as f64).0) as f32).collect()); let ch = std::array::from_fn(|a| (0..n[a]).map(|i| if i + 1 < n[a] { (dt / slow / m.size(a, i) / shape(a, i as f64 + 0.5).0) as f32 } else { 0.0 }).collect());
        // The memory holds the slope times dt/ε (or dt/µ), so it can be added to the field directly.
        let layer = |half: f64| -> [Layer; 3] { std::array::from_fn(|a| (0..n[a]).map(|i| { let (k, b, c) = shape(a, i as f64 + half); [b as f32, (c * k) as f32] }).collect()) }; let (pe, ph) = (layer(0.0), layer(0.5));
        let side = |a: usize| m.open[2 * a] || m.open[2 * a + 1]; let memory: Vec<Memory> = (0..n[2]).map(|l| Memory { x: if side(0) { vec![0.0; 4 * lay * n[1]] } else { vec![] }, y: if side(1) { vec![0.0; 4 * lay * n[0]] } else { vec![] }, z: if (m.open[4] && l < lay) || (m.open[5] && l + 1 + lay >= n[2]) { vec![0.0; 2 * n[0] * n[1]] } else { vec![] } }).collect();
        let still = std::array::from_fn(|a| { let mut v: Vec<u32> = f.cuts.edges[a].iter().filter(|(_, s)| **s == 0.0).map(|(i, _)| *i as u32).collect(); v.sort_unstable(); v });
        let mut cuts = vec![]; for a in 0..3 { let (u, v) = ((a + 1) % 3, (a + 2) % 3); let mut list: Vec<_> = f.cuts.faces[a].iter().collect(); list.sort_by_key(|x| *x.0); for (i, s) in list { let q = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; let e = |b: usize, i: usize| f.cuts.edges[b].get(&i).copied().unwrap_or(1.0); let g = if *s > 0.0 { dt / slow / s } else { 0.0 };
            // dB/dt = −(Eu(v) − Eu(v+1))/dv − (Ev(u+1) − Ev(u))/du
            cuts.push(Cut { a, i: *i, w: [-g * e(u, *i) / m.size(v, q[v]), g * e(u, i + f.step(v)) / m.size(v, q[v]), g * e(v, *i) / m.size(u, q[u]), -g * e(v, i + f.step(u)) / m.size(u, q[u])].map(|x| x as f32), shrink: *s }); } }
        let mut drives = vec![]; for s in &p.sources { let Source::Circuit { axis, from, to, half, ohm, volt } = s; let a = *axis; let (u, v) = ((a + 1) % 3, (a + 2) % 3); let (k0, k1) = { let (x, y) = (m.plane(a, from[a]), m.plane(a, *to)); (x.min(y), x.max(y)) }; if k0 == k1 || *ohm <= 0.0 { return Err("A source needs a length and a resistance above 0.".into()); } let length = m.at[a][k1] - m.at[a][k0];
            let share = |b: usize| -> Vec<(usize, f64)> { if *half <= 0.0 { return vec![(m.plane(b, from[b]), 1.0)]; } let r: Vec<(usize, f64)> = (1..n[b] - 1).map(|i| (i, ((m.middle(b, i)).min(from[b] + half) - m.middle(b, i - 1).max(from[b] - half)) / (2.0 * half))).filter(|x| x.1 > 1e-9).collect(); r };
            // A square patch can stick out beyond a round wire. Only places that end on metal at both sides carry current. In a problem without metal the whole patch does.
            let slack = 1e-6 * (0..3).map(|b| m.smallest(b)).fold(f64::INFINITY, f64::min); let ends = |iu: usize, iv: usize| [k0, k1].iter().all(|&k| { let mut x = [0.0; 3]; x[a] = m.at[a][k]; x[u] = m.at[u][iu]; x[v] = m.at[v][iv]; k == 0 || k + 1 == n[a] || p.metal.iter().any(|s| s.holds(x, slack)) });
            let all: Vec<(usize, usize, f64)> = share(u).into_iter().flat_map(|(iu, wu)| share(v).into_iter().map(move |(iv, wv)| (iu, iv, wu * wv))).collect(); let on: Vec<_> = all.iter().copied().filter(|x| ends(x.0, x.1)).collect(); if on.is_empty() && *half > 0.0 && !p.metal.is_empty() { return Err("The source does not end on metal at both sides. Put grid planes at its ends.".into()); } let list = if on.is_empty() { all } else { on }; let whole: f64 = list.iter().map(|x| x.2).sum();
            let mut edges = vec![]; for (iu, iv, w) in list { for k in k0..k1 { let mut q = [0; 3]; q[a] = k; q[u] = iu; q[v] = iv; let i = f.id(q); if f.cuts.edges[a].contains_key(&i) { return Err("Metal covers a part of a source.".into()); }
                let w = w / whole; let area = m.dual(u, iu) * m.dual(v, iv); let b = dt * w * length / (2.0 * ohm * hold * area); edges.push(Feed { a, i, keep: ((1.0 - b) / (1.0 + b)) as f32, gain: (1.0 / (1.0 + b)) as f32, push: dt * w / (ohm * hold * area) / (1.0 + b), share: w, length: m.size(a, k) }); } }
            drives.push(Drive { edges, ohm: *ohm, volt: volt.clone(), length }); }
        let threads = if m.cells() < 150_000 { 1 } else { std::thread::available_parallelism().map_or(1, |v| v.get()) };
        Ok(Waves { dt, ce, ch, pe, ph, mh: memory.clone(), me: memory, still, cuts, drives, threads, account: p.energy > 0, given: 0.0, heat: 0.0, left: 0.0, hold, slow, f })
    }
    fn magnetic(&mut self) {
        let old: Vec<f32> = self.cuts.iter().map(|c| self.f.h[c.a][c.i]).collect();
        let [nx, ny, nz] = self.f.n; let ps = nx * ny; let lay = self.f.mesh.layer; let open = self.f.mesh.open; let [ex, ey, ez] = &self.f.e; let [cx, cy, cz] = &self.ch; let [px, py, pz] = &self.ph; let [hx, hy, hz] = &mut self.f.h;
        let items: Vec<_> = hx.chunks_mut(ps).zip(hy.chunks_mut(ps)).zip(hz.chunks_mut(ps)).zip(self.mh.iter_mut()).collect();
        planes(self.threads, items, |l, (((hx, hy), hz), mem)| {
            let o = l * ps; let (ex0, ey0, ez0) = (&ex[o..o + ps], &ey[o..o + ps], &ez[o..o + ps]); let top = l + 1 == nz; let (ex1, ey1) = if top { (ex0, ey0) } else { (&ex[o + ps..o + 2 * ps], &ey[o + ps..o + 2 * ps]) }; let c = cz[l];
            for j in 0..ny { let r = j * nx..(j + 1) * nx; let last = j + 1 == ny; let d = cy[j];
                if !top { if !last { let u = (j + 1) * nx..(j + 2) * nx; for ((((h, a), b), p), q) in hx[r.clone()].iter_mut().zip(&ey1[r.clone()]).zip(&ey0[r.clone()]).zip(&ez0[u]).zip(&ez0[r.clone()]) { *h += c * (a - b) - d * (p - q); } }
                    let s = &ez0[r.clone()]; for (i, (((h, a), b), g)) in hy[r.clone()][..nx - 1].iter_mut().zip(&ex1[r.clone()]).zip(&ex0[r.clone()]).zip(&cx[..]).enumerate() { *h += g * (s[i + 1] - s[i]) - c * (a - b); } }
                if !last { let u = (j + 1) * nx..(j + 2) * nx; let s = &ey0[r.clone()]; for (i, (((h, a), b), g)) in hz[r.clone()][..nx - 1].iter_mut().zip(&ex0[u]).zip(&ex0[r.clone()]).zip(&cx[..]).enumerate() { *h += d * (a - b) - g * (s[i + 1] - s[i]); } }
            }
            if !mem.x.is_empty() { for j in 0..ny { for s in 0..2 * lay { if !open[(s >= lay) as usize] { continue; } let i = if s < lay { s } else { nx - 1 - 2 * lay + s }; let g = j * nx + i; let [b, q] = px[i]; let k = 2 * (j * 2 * lay + s); let w = &mut mem.x; if !top { w[k] = b * w[k] + q * cx[i] * (ez0[g + 1] - ez0[g]); hy[g] += w[k]; } if j + 1 < ny { w[k + 1] = b * w[k + 1] + q * cx[i] * (ey0[g + 1] - ey0[g]); hz[g] -= w[k + 1]; } } } }
            if !mem.y.is_empty() { for s in 0..2 * lay { if !open[2 + (s >= lay) as usize] { continue; } let j = if s < lay { s } else { ny - 1 - 2 * lay + s }; let [b, q] = py[j]; let (a, z) = mem.y[2 * s * nx..2 * (s + 1) * nx].split_at_mut(nx); for i in 0..nx { let g = j * nx + i; if !top { a[i] = b * a[i] + q * cy[j] * (ez0[g + nx] - ez0[g]); hx[g] -= a[i]; } z[i] = b * z[i] + q * cy[j] * (ex0[g + nx] - ex0[g]); hz[g] += z[i]; } } }
            if !mem.z.is_empty() && !top && ((l < lay && open[4]) || (l + 1 + lay >= nz && open[5])) { let [b, q] = pz[l]; let (a, z) = mem.z.split_at_mut(ps); for g in 0..ps { a[g] = b * a[g] + q * c * (ey1[g] - ey0[g]); hx[g] += a[g]; z[g] = b * z[g] + q * c * (ex1[g] - ex0[g]); hy[g] -= z[g]; } }
        });
        for (c, o) in self.cuts.iter().zip(old) { let (u, v) = ((c.a + 1) % 3, (c.a + 2) % 3); let (su, sv) = (self.f.step(u), self.f.step(v)); let (eu, ev) = (&self.f.e[u], &self.f.e[v]); self.f.h[c.a][c.i] = o + c.w[0] * eu[c.i] + c.w[1] * eu[c.i + sv] + c.w[2] * ev[c.i] + c.w[3] * ev[c.i + su]; }
    }
    fn electric(&mut self, now: f64) {
        let old: Vec<Vec<f32>> = self.drives.iter().map(|d| d.edges.iter().map(|k| self.f.e[k.a][k.i]).collect()).collect();
        let [nx, ny, nz] = self.f.n; let ps = nx * ny; let lay = self.f.mesh.layer; let open = self.f.mesh.open; let [hx, hy, hz] = &self.f.h; let [cx, cy, cz] = &self.ce; let [px, py, pz] = &self.pe; let still = &self.still; let [ex, ey, ez] = &mut self.f.e;
        let items: Vec<_> = ex.chunks_mut(ps).zip(ey.chunks_mut(ps)).zip(ez.chunks_mut(ps)).zip(self.me.iter_mut()).collect();
        planes(self.threads, items, |l, (((ex, ey), ez), mem)| {
            let o = l * ps; let (hx0, hy0, hz0) = (&hx[o..o + ps], &hy[o..o + ps], &hz[o..o + ps]); let inside = l > 0 && l + 1 < nz; let (hxd, hyd) = if l == 0 { (hx0, hy0) } else { (&hx[o - ps..o], &hy[o - ps..o]) }; let c = cz[l]; let top = l + 1 == nz;
            for j in 0..ny { let r = j * nx..(j + 1) * nx; let d = cy[j]; let mid = j > 0 && j + 1 < ny;
                if inside && mid { let u = (j - 1) * nx..j * nx; for ((((e, a), b), p), q) in ex[r.clone()][..nx - 1].iter_mut().zip(&hz0[r.clone()]).zip(&hz0[u]).zip(&hy0[r.clone()]).zip(&hyd[r.clone()]) { *e += d * (a - b) - c * (p - q); } }
                if inside && j + 1 < ny { let s = &hz0[r.clone()]; let (e, a, b) = (&mut ey[r.clone()], &hx0[r.clone()], &hxd[r.clone()]); for i in 1..nx - 1 { e[i] += c * (a[i] - b[i]) - cx[i] * (s[i] - s[i - 1]); } }
                if !top && mid { let s = &hy0[r.clone()]; let (e, a, b) = (&mut ez[r.clone()], &hx0[r.clone()], &hx0[(j - 1) * nx..j * nx]); for i in 1..nx - 1 { e[i] += cx[i] * (s[i] - s[i - 1]) - d * (a[i] - b[i]); } }
            }
            if !mem.x.is_empty() { for j in 0..ny { for s in 0..2 * lay { if !open[(s >= lay) as usize] { continue; } let i = if s < lay { s } else { nx - 1 - 2 * lay + s }; if i == 0 { continue; } let g = j * nx + i; let [b, q] = px[i]; let k = 2 * (j * 2 * lay + s); let w = &mut mem.x; if inside && j + 1 < ny { w[k] = b * w[k] + q * cx[i] * (hz0[g] - hz0[g - 1]); ey[g] -= w[k]; } if !top && j > 0 && j + 1 < ny { w[k + 1] = b * w[k + 1] + q * cx[i] * (hy0[g] - hy0[g - 1]); ez[g] += w[k + 1]; } } } }
            if !mem.y.is_empty() { for s in 0..2 * lay { if !open[2 + (s >= lay) as usize] { continue; } let j = if s < lay { s } else { ny - 1 - 2 * lay + s }; if j == 0 { continue; } let [b, q] = py[j]; let (a, z) = mem.y[2 * s * nx..2 * (s + 1) * nx].split_at_mut(nx); for i in 0..nx { let g = j * nx + i; if inside && i + 1 < nx { a[i] = b * a[i] + q * cy[j] * (hz0[g] - hz0[g - nx]); ex[g] += a[i]; } if !top && i > 0 && i + 1 < nx { z[i] = b * z[i] + q * cy[j] * (hx0[g] - hx0[g - nx]); ez[g] -= z[i]; } } } }
            if !mem.z.is_empty() && inside && ((l < lay && open[4]) || (l + 1 + lay >= nz && open[5])) { let [b, q] = pz[l]; let (a, z) = mem.z.split_at_mut(ps); for j in 0..ny { for i in 0..nx { let g = j * nx + i; if j > 0 && j + 1 < ny && i + 1 < nx { a[g] = b * a[g] + q * c * (hy0[g] - hyd[g]); ex[g] -= a[g]; } if i > 0 && i + 1 < nx && j + 1 < ny { z[g] = b * z[g] + q * c * (hx0[g] - hxd[g]); ey[g] += z[g]; } } } }
            for (e, s) in [ex, ey, ez].into_iter().zip(still) { let (a, b) = (s.partition_point(|x| (*x as usize) < o), s.partition_point(|x| (*x as usize) < o + ps)); for i in &s[a..b] { e[*i as usize - o] = 0.0; } }
        });
        for (k, (d, old)) in self.drives.iter().zip(old).enumerate() { let v = d.volt.value(now); let mut sum = 0.0;
            for (g, e0) in d.edges.iter().zip(old) { let e = &mut self.f.e[g.a][g.i]; let curl = *e - e0; *e = g.keep * e0 + g.gain * curl - (g.push * v) as f32; let mean = (*e as f64 + e0 as f64) / 2.0; let i = g.share / d.ohm * (v + mean * d.length); let part = g.length / d.length; sum += i * part; self.given += i * v * part * self.dt; self.heat += i * i * d.ohm / g.share * part * self.dt; }
            self.f.currents[k] = sum; }
    }
    /// Power that crosses the inner box outward.
    fn outflow(&self) -> f64 {
        let f = &self.f; let m = &f.mesh; let r: [(usize, usize); 3] = std::array::from_fn(|a| m.inner(a));
        // One direction of E on one side; H on the plane comes from the two faces beside it.
        let part = |a: usize, side: usize, turned: bool| -> f64 {
            let (u, v) = ((a + 1) % 3, (a + 2) % 3); let (t, o, sign) = if turned { (v, u, -1.0) } else { (u, v, 1.0) }; let k = if side == 0 { r[a].0 } else { r[a].1 }; let back = f.step(a); let whole = m.size(a, k) + m.size(a, k - 1); let (w0, w1) = (m.size(a, k) / whole, m.size(a, k - 1) / whole); let mut p = 0.0;
            for i in r[t].0..r[t].1 { for j in r[o].0..=r[o].1 { let mut q = [0; 3]; q[a] = k; q[t] = i; q[o] = j; let g = f.id(q); let w = m.dual(o, j) * if j == r[o].0 || j == r[o].1 { 0.5 } else { 1.0 }; p += f.e[t][g] as f64 * (f.h[o][g] as f64 * w1 + f.h[o][g - back] as f64 * w0) * m.size(t, i) * w; } } p * sign * if side == 0 { -1.0 } else { 1.0 }
        };
        let jobs: Vec<(usize, usize, bool)> = (0..12).map(|k| (k / 4, k / 2 % 2, k % 2 == 1)).filter(|(a, side, _)| m.open[2 * a + side]).collect(); let sums: Vec<std::sync::Mutex<f64>> = jobs.iter().map(|_| Default::default()).collect();
        planes(self.threads.min(6), jobs, |k, (a, side, turned)| *sums[k].lock().unwrap() = part(a, side, turned)); sums.into_iter().map(|s| s.into_inner().unwrap()).sum()
    }
}

impl March for Waves {
    fn dt(&self) -> f64 { self.dt }
    fn step(&mut self, n: usize) -> Result<(), String> {
        self.magnetic(); if self.account { self.left += self.outflow() * self.dt / 2.0; }
        self.electric((n as f64 + 0.5) * self.dt); if self.account { self.left += self.outflow() * self.dt / 2.0; } Ok(())
    }
}
impl Stepper for Waves {
    fn fields(&self) -> &Fields { &self.f }
    /// Electric energy now, and magnetic energy from the product of the half steps before and after, which is what this scheme conserves.
    fn energy(&mut self) -> Energy {
        let f = &self.f; let m = &f.mesh; let r: [(usize, usize); 3] = std::array::from_fn(|a| m.inner(a)); let mut sum = 0.0; let half = |b: usize, i: usize| if i == r[b].0 && i > 0 { m.size(b, i) / 2.0 } else if i == r[b].1 && i + 1 < f.n[b] { m.size(b, i - 1) / 2.0 } else { m.dual(b, i) };
        for a in 0..3 { let (u, v) = ((a + 1) % 3, (a + 2) % 3); let (su, sv) = (f.step(u), f.step(v)); let hi = |b: usize, on: bool| if on { r[b].1 + 1 } else { r[b].1 };
            for l in r[2].0..hi(2, a != 2) { for j in r[1].0..hi(1, a != 1) { for i in r[0].0..hi(0, a != 0) { let q = [i, j, l]; let g = f.id(q); let e = f.e[a][g] as f64; if e != 0.0 { let s = f.cuts.edges[a].get(&g).copied().unwrap_or(1.0); sum += 0.5 * self.hold * e * e * m.size(a, q[a]) * s * half(u, q[u]) * half(v, q[v]); } } } }
            for l in r[2].0..hi(2, a == 2) { for j in r[1].0..hi(1, a == 1) { for i in r[0].0..hi(0, a == 0) { let q = [i, j, l]; let g = f.id(q); let h = f.h[a][g] as f64; if h == 0.0 || f.cuts.faces[a].contains_key(&g) { continue; } let (du, dv) = (m.size(u, q[u]), m.size(v, q[v])); let next = h + self.dt / self.slow * ((f.e[u][g + sv] - f.e[u][g]) as f64 / dv - (f.e[v][g + su] - f.e[v][g]) as f64 / du); sum += 0.5 * self.slow * h * next * du * dv * half(a, q[a]); } } } }
        for c in &self.cuts { let (u, v) = ((c.a + 1) % 3, (c.a + 2) % 3); let q = [c.i % f.n[0], c.i / f.n[0] % f.n[1], c.i / (f.n[0] * f.n[1])]; let (su, sv) = (f.step(u), f.step(v)); let h = f.h[c.a][c.i] as f64; let next = h + (c.w[0] * f.e[u][c.i] + c.w[1] * f.e[u][c.i + sv] + c.w[2] * f.e[v][c.i] + c.w[3] * f.e[v][c.i + su]) as f64; sum += 0.5 * self.slow * h * next * m.size(u, q[u]) * m.size(v, q[v]) * c.shrink * half(c.a, q[c.a]); }
        Energy { given: self.given, stored: sum, heat: self.heat, left: self.left }
    }
}
