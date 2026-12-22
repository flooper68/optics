---
title: How results are verified
description: The tests, the independent reference solvers behind them, and what they do not cover.
---

The checks compare the solvers with analytic limits and with separate programs. They cover the mathematics. They are not a comparison with measured samples.

## Independent references

Each script in `scripts/` runs a different implementation and writes a fixture. The tests then compare the browser solver with that file.

| Solver | Compared with | Script |
| --- | --- | --- |
| Flat layers | [tmm 0.2.0](/references/#ref-byrnes-2024-tmm): powers, amplitudes and local E² for films, mirrors, cavities, absorbing and evanescent layers | `optics-planar-reference.py` |
| Kramers–Kronig | SciPy 1.13.1 weighted Cauchy quadrature | `optics-kk-reference.py` |
| 1D grating | 8 cases from NanoEM, the author's earlier Python solver | `rcwa-reference.py` |
| 2D grating | 3 cases with a direct matrix exponential in SciPy | `rcwa-2d-reference.py` |
| Coherence | 8 cases from [SciApp](https://github.com/flooper68/SciApp) and 2 from the code written for the 2024 paper | `rcwa-incoherent-reference.py` |

Flat-layer powers and amplitudes must agree within 1e-8.

NanoEM and the 2024 code are private, so you cannot regenerate those fixtures. SciApp, tmm and SciPy are public. In the 2024 code, the equal-order treatment picks the wrong block for TM. Its TM output is therefore not used as a reference; TM is checked by energy balance and symmetry.

## Analytic checks

- Fresnel reflection, the Brewster angle, total internal reflection and boundary continuity.
- Films at zero thickness, quarter-wave coatings and very thick absorbing layers.
- Bragg mirrors against the analytic two-layer dispersion relation.
- Gratings that become a uniform film at zero height, or when the bar fills the whole period.
- The 2D solver with a strip pattern against the 1D solver, order by order.
- Field volumes: tangential continuity, circular waves, and flux that agrees with R and T.
- Averaging with zero spread returns the coherent answer.

## Data and references

- The six library datasets are checked against SHA-256 hashes, and the seven grating tables are compared with the bundled rows.
- `bun run check:references` fails when a page cites an unknown source, or a source lacks a title, authors, a year or a link.
- `bun run check:links` fails when a built page links to a missing page or anchor.

## What is not checked

- No experiment is compared with a measured sample.
- Fourier convergence is not decided for you. The 1D page warns when propagating orders are cut off; that is a necessary condition, not a sufficient one.
- Speed on phones is not measured.

Run everything with `bun run test`. See [Run it locally](/docs/run-locally/).
