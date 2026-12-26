---
title: Run it locally
description: Install, develop, test and build the site.
---

You need [Bun](https://bun.sh/) 1.3 and Node.js 22.23.4 or newer.

```bash
git clone https://github.com/flooper68/optics.git
cd optics
bun install
bun run dev       # http://localhost:4321
```

## Commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Development server. |
| `bun run test` | The solver and document tests that run on every change. |
| `bun run regression` | Lists the slow tests in parts. `bun run regression gold` runs one part. Run only the part that your change can break. |
| `bun run check` | Source records, citations and types. |
| `bun run build` | Checks the references, builds `dist/`, then checks every internal link. |
| `bun run preview` | Serves `dist/`. |

## Change the Rust solvers

The site uses the build in `src/wasm/`, so you need Rust only when you change `core/`. Install [Rust](https://www.rust-lang.org/tools/install), then:

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.104
cd core
cargo test --release
./build.sh
```

`bun run test` fails when `src/wasm/` was built from other sources than those in `core/`.

## Regenerate a reference

You need this only when you change what a fixture covers. Use a temporary Python environment:

```bash
python3 -m venv /tmp/optics-reference
/tmp/optics-reference/bin/pip install tmm==0.2.0 numpy==2.0.2
/tmp/optics-reference/bin/python scripts/optics-planar-reference.py
```

Each script says at the top what it needs. Two of them need the private code named in [How results are verified](/docs/verification/).

## Deploy

`dist/` is static. `wrangler.jsonc` serves it from Cloudflare. A push to `main` deploys it when the repository has the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; without them the workflow only checks, tests and builds.
