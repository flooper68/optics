//! Solves one room: `cargo run --release --example room -- room.json report.json`.
use optics_core::sim::room; use std::{env, fs};
fn main() {
    let a: Vec<String> = env::args().collect(); let b: room::Building = serde_json::from_str(&fs::read_to_string(&a[1]).expect("room file")).unwrap_or_else(|e| { eprintln!("{e}"); std::process::exit(1) });
    match room::solve(&b) {
        Ok(r) => { fs::write(&a[2], serde_json::to_string(&r).unwrap()).unwrap(); println!("{} cells · {} steps · {} rounds · {:.2} s · heating {:.1} kWh · cooling {:.1} kWh · missing {:.1e}", r.cells, r.steps, r.rounds, r.seconds, r.heating, r.cooling, r.energy.error()); }
        Err(e) => { eprintln!("{e}"); std::process::exit(1); }
    }
}
