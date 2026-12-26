//! Solves one problem: `cargo run --release --example sim -- problem.json report.json [fields.bin]`.
use std::{env, fs};
fn main() {
    let a: Vec<String> = env::args().collect(); let p: optics_core::sim::Problem = serde_json::from_str(&fs::read_to_string(&a[1]).expect("problem file")).expect("problem");
    match optics_core::sim::solve(&p) {
        Ok(r) => { fs::write(&a[2], serde_json::to_string(&r).unwrap()).unwrap(); if let Some(f) = a.get(3) { fs::write(f, r.fields.iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>()).unwrap(); } println!("{} · {} cells · {} steps · {:.1} s", r.method, r.cells, r.steps, r.seconds); if let Some((t, e)) = r.energy.last() { println!("energy at {t:.3e} s: {e:?}, missing {:.3e}", e.error()); } }
        Err(e) => { eprintln!("{e}"); std::process::exit(1); }
    }
}
