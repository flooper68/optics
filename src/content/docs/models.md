---
title: Models and limits
description: What each solver assumes, the range it accepts and what it does not do.
---

All solvers assume linear, isotropic, nonmagnetic materials and a steady single frequency. Layers and gratings are infinite in the plane. None of them includes gain, nonlinearity, roughness or a finite sample.

## Flat layers

Used by [thin film](/experiments/thin-film/), [matrix methods](/experiments/matrix-methods/), [layer stack](/experiments/layer-stack/), [Bragg mirrors](/experiments/bragg-mirrors/) and [cavities](/experiments/cavities/).

- Reflection is composed layer by layer. No growing exponential is formed, so thick absorbing layers stay stable.
- At most 100 finite layers and 1001 sweep samples.
- The outer media must be transparent, with a positive index.
- A layer in which the wave travels exactly along the surface (`q = 0`) is refused by the stack solver. The [interface](/experiments/interface/) page handles its critical angle separately, with the analytic limit.
- Bragg mirrors take 1–50 pairs, cavities 0–24 pairs per mirror. The infinite-mirror bands are computed for normal incidence and lossless layers.
- Cavities have no gain, and the page gives no linewidth or Q.

The field volume is 32 samples along each axis. A layer thinner than one sample can be missed there. The depth plot and the powers do not depend on that grid.

## Materials

- Constant permittivity.
- Sums of damped Lorentz oscillators; a resonance at zero gives a Drude metal. At most 32 terms.
- Tables of n and k, linearly interpolated and never extrapolated.
- A Sellmeier formula for silica. It has no absorption data, so a simulation asks you to accept `k = 0` first.

[Kramers–Kronig](/experiments/kramers-kronig/) integrates a known Lorentz response over a finite window. The error you see there comes mainly from the missing spectrum, which more quadrature points cannot restore.

## 1D grating

[1D grating diffraction](/experiments/rcwa/) uses rigorous coupled-wave analysis (RCWA) for one rectangular grating layer.

- Constant, real, positive indices. No absorption and no dispersion.
- Incidence below 89°, in the plane perpendicular to the grooves.
- 0–20 harmonics on each side of the zero order.
- TM uses the inverse factorization rule, which converges much faster than the direct one.
- The Gaussian beam is a sum of up to 121 plane waves, with a radius of 1–4 wavelengths. The powers next to it belong to the central plane wave.

## 2D grating

[2D periodic grating diffraction](/experiments/rcwa-2d/) solves the full vector problem for a rectangular pillar in a rectangular cell.

- Constant, real, positive indices.
- Polar incidence below 85°, any azimuth.
- 0–3 harmonics per axis, which is at most 49 orders. High-contrast structures may not be converged at that size.
- It uses the plain Laurent rule. The faster rules for crossed gratings are [described by Li](/references/#ref-li-1997-crossed-gratings) and not implemented here.

## Coherence

[Coherence in periodic multilayers](/experiments/rcwa-incoherent/) puts a thin grating next to a thick layer and compares three treatments: fully coherent, averaged over a spread of thicknesses, and incoherent.

- Scalar TE and TM only. The 2024 paper also treats anisotropy and Mueller matrices; this page does not.
- 0–15 harmonics on each side, incidence below 80°.
- Averaging uses 3–201 samples. The spread is a thickness spread, not a measured coherence length.
- The thick layer must be transparent. The thin layers may absorb.
- Tables cover 193–1700 nm; the controls allow 400–1700 nm. One fitted table has slightly negative absorption from 1640 to 1700 nm. The solver refuses those points and does not correct them.

## Workbench

The [workbench](/workbench/) runs one structure through several solvers written in Rust. They are separate from the solvers above. [How each method works](/docs/workbench-methods/) has a short film for each one.

| Kind of structure | Methods |
| --- | --- |
| Grating, periodic along x | Fourier modal (Laurent's rule, Li's rules, adaptive resolution), matrix exponential, differential, coordinate transformation, finite elements, FDFD, FDTD, grid modes, effective medium, beam propagation |
| Pattern, periodic along x and y | Fourier modal (Laurent's rule, Li's rules, normal vector), FDTD, effective medium, plane-wave bands |
| Single object | Multipole, boundary elements, volume integral, finite elements, FDFD, aperiodic Fourier modal |

- At most 9 harmonics on each side per axis for 2D patterns, 60,000 unknowns for finite elements, 70,000 cells for FDFD, 120,000 for FDTD on gratings and 420,000 on 2D patterns.
- Shapes in a 2D pattern must not overlap. Li's rules and FDTD need a rectangular lattice there.
- Finite elements, boundary elements and the volume integral take cross-sections only. FDTD does not take single objects.
- FDTD matches an absorbing material at one wavelength, so each point of a sweep is a separate run.
- Bands need lossless materials and treat the pattern as infinitely tall.
- Guided-mode expansion is not included.

## A calculation can be stable and still wrong

Energy balance says that power was not lost in the arithmetic. It does not say that enough harmonics were used. For gratings, raise the harmonics until the orders you care about stop moving.
