# Optics

Nineteen optics experiments that compute in the browser: interfaces, thin films, materials, mirrors, gratings, lasers and solar cells.

- **Site**: <https://optics.flooper.me>
- **Docs**: <https://optics.flooper.me/docs/>
- **Workbench**: <https://optics.flooper.me/workbench/>, with [video tutorials](https://optics.flooper.me/docs/tutorials/), a [guide](https://optics.flooper.me/docs/workbench/) and [a film per method](https://optics.flooper.me/docs/workbench-methods/)
- **References**: <https://optics.flooper.me/references/>, every paper, book, thesis and dataset with the pages that use it
- **Methods**: <https://optics.flooper.me/methods/>, a comparison of optical modelling methods

![The computed field volume of the 1D grating, with its reflected and transmitted orders](docs/screenshot.png)

You edit a structure, and the reflection, transmission and fields are solved again. Every page contains the same editor, which is also available as the [workbench](https://optics.flooper.me/workbench/). It runs one structure through Fourier, finite element, finite difference and scattering solvers written in Rust, and compares them. Each page states its model and its limits. The materials are ideal, or they come from a named dataset.

## Run it

You need [Bun](https://bun.sh/) 1.3 and Node.js 22.23.4 or newer.

```bash
bun install
bun run dev       # http://localhost:4321
bun run test      # solvers against analytic limits and independent references
bun run check     # source records, citations and types
bun run build     # dist/, then checks internal links
bun run preview   # serves dist/
```

## What is where

- `src/pages/experiments/`: one page per experiment
- `core/`: the solvers in Rust; `src/wasm/` is their build
- `src/lib/workbench/`, `src/components/workbench/`: the editor, its examples and tests
- `src/lib/rcwa*`, `src/lib/optics/`: earlier TypeScript solvers, partly used by the landing page, the tests and the reader for old files
- `src/data/sources/`: one record per cited work
- `scripts/`: Python reference generators, reference and link checks
- `docs/`: notes for people who change the code

More in the docs: [project structure](https://optics.flooper.me/docs/structure/), [how results are verified](https://optics.flooper.me/docs/verification/).

## Deployment

`dist/` is static and is served by Cloudflare (`wrangler.jsonc`). A push to `main` deploys it when the repository has the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Without them, CI only checks, tests and builds.

## Licence

The code is under the [MIT licence](LICENSE). The optical data have their own terms: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Built by [Přemysl Ciompa](https://flooper.me). More at [flooper.me/projects](https://flooper.me/projects/).
