//! Answers a list of requests, one on each line: `cargo run --release --example answers -- requests.jsonl answers.jsonl [threads]`. See scripts/answers.ts.
use std::{env, fs, io::Write, sync::{atomic::{AtomicUsize, Ordering}, Mutex}, time::Instant};
fn main() {
    let a: Vec<String> = env::args().collect(); let text = fs::read_to_string(&a[1]).expect("requests"); let list: Vec<&str> = text.lines().collect(); let threads = a.get(3).and_then(|v| v.parse().ok()).unwrap_or(4);
    let (next, out) = (AtomicUsize::new(0), Mutex::new(fs::File::create(&a[2]).expect("answers")));
    std::thread::scope(|s| for _ in 0..threads { s.spawn(|| loop { let i = next.fetch_add(1, Ordering::Relaxed); let Some(l) = list.get(i) else { break }; let q: serde_json::Value = serde_json::from_str(l).expect("request"); let t = Instant::now();
        let (json, field) = optics_core::api::run(&q["input"].to_string()); let hash = field.iter().fold(0xcbf29ce484222325u64, |h, v| (h ^ v.to_bits() as u64).wrapping_mul(0x100000001b3));
        writeln!(out.lock().unwrap(), "{}", serde_json::json!({ "line": i, "ms": t.elapsed().as_millis() as u64, "field": format!("{hash:x}:{}", field.len()), "json": json })).unwrap(); }); });
}
