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

## Workbench solvers

The [workbench](/workbench/) solvers are checked against printed results, against each other and against exact series. The tests are in `core/tests/`. The Published tab of the results panel repeats the comparison in your browser.

| Case | Source | Result |
| --- | --- | --- |
| Deep metal grating | [Demésy et al.](/references/#ref-demesy-2013-fem-chapter), table 5.1 | Within 1e-4. The TE value is printed for order 0 but matches order −1. |
| Aluminium sine surface | [Maystre and Popov](/references/#ref-maystre-2014-integral-method), table 4.4 | Within 2e-4 |
| Elliptic rods | Same, table 4.6 | Within 3e-4 |
| Buried silver triangles | Same, table 4.5 | TE within 1e-3, but only with n = 0.06 instead of the printed 0.006. TM order 0 is not reproduced: it differs by 0.02 to 0.03. |
| Checkerboard, pyramids | Demésy et al., tables 5.4 and 5.5 | Within 5e-4 |
| Holes in a lossy film | Same, table 5.7 | Within 5e-3, with assumed dimensions that the source does not print |
| Band gap of rods | [MPB tutorial](/references/#ref-mpb-scheme-tutorial) | Within 0.7 %. A separate real-space calculation agrees with the value here. |

Circular cylinders are compared with an exact multipole series. Finite elements stay within 0.3 % of it. FDFD in TM on a metal cylinder is still 6 % off at the tested grid.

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
