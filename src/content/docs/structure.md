---
title: Project structure
description: Where the pages, solvers, sources and tests are, and how to add a source.
---

| Path | Contents |
| --- | --- |
| `src/pages/experiments/` | One Astro page per experiment: its text, equations and references. |
| `src/components/` | The React editors and result views. `optics/` has the flat-layer and material ones. |
| `src/lib/` | Solvers, workers and tests. `rcwa*` are the gratings, `optics/` the rest. |
| `src/data/sources/` | One record per paper, book, thesis or dataset. |
| `src/data/experiments.ts` | The catalogue on the landing page. |
| `src/lib/landing-*`, `src/scripts/` | The landing page: the light field in the header, the soap film colours, the drawings on the cards and the 3D views. |
| `scripts/landing/` | Records the landing page's videos and still pictures into `public/landing/`. |
| `src/content/docs/` | These pages. `src/config/docs.ts` sets their order. |
| `scripts/` | Reference generators and the reference and link checks. |
| `docs/` | Notes for people who change the code. |

The solvers do not import React or Three.js. You can run them from a script:

```ts
import { DEFAULT_RCWA, solveRCWA } from './src/lib/rcwa';
const { reflection, transmission } = solveRCWA({ ...DEFAULT_RCWA, angle: 20 });
```

## Workers

Sweeps, 2D gratings and field volumes run in web workers. A new input or leaving the page stops the old worker, and late answers are dropped.

## Add a source

1. Add a record to a file in `src/data/sources/`: authors as printed, original title, year, venue, link, what you read and when.
2. Put its id under one topic in `topics.ts`.
3. Cite it: `<Cite id="…" />` next to the claim, and the id in the page's `<References>`. In a hand-written list, use a link to the work and `<EntryLink id="…" />`.
4. Run `bun run check:references`.

The "Used in" lines on [references](/references/) are generated from the pages, so there is nothing else to update. [docs/references.md](https://github.com/flooper68/optics/blob/main/docs/references.md) has the fields.
