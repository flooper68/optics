---
title: Conventions
description: Units, the sign of time, field amplitudes and normalisation used by every solver.
---

Two correct optics programs can print different numbers because their conventions differ. These are the ones used here.

## Time and direction

- Fields vary as `exp(-iωt)`. With this sign a passive material has a positive imaginary permittivity, and `n + ik` with `k ≥ 0` absorbs.
- `+z` points into the structure, from the incident side to the exit side.
- Source tables written for `exp(+iωt)` are conjugated when they are read. The thesis notebooks use `E1 - iE2`; the solver uses `E1 + iE2`.

## Units

| Quantity | Stored | Shown |
| --- | --- | --- |
| Length, wavelength | nm | nm |
| Angle | degrees | degrees |
| Oscillator resonance and damping | eV | eV |
| Oscillator strength | eV² | eV² |
| Permittivity, index | none | none |

Wavelengths are vacuum wavelengths.

## Polarization

- **TE (s):** the electric field is perpendicular to the plane of incidence. The solvers work with `Ey`.
- **TM (p):** the magnetic field is perpendicular to it. The solvers work with `Hy`. The matrices of flat layers use the tangential `Ex`.
- On the 1D gratings the plane of incidence is perpendicular to the grooves, so TE has its electric field along them.

Because those matrices use `Ex`, their TM reflection amplitude has the opposite sign to programs that use the travelling-wave basis, such as [tmm](/references/#ref-byrnes-2024-tmm). The powers are the same.

## Polarization of an order

The **Measurement** tab gives each order axes of its own: p in the plane of its direction and the normal, s across it. The directions p, s and that of travel form a right-handed set, so `rp = −rs` for light that falls straight on.

- `V` is positive for right-handed light, whose field turns clockwise for the one who receives it. Some programs subtract the other way round.
- Ψ and Δ follow the books on ellipsometry, which count time as `exp(+iωt)`: Δ is minus the phase of `rp/rs` in the convention of this site.
- Phases of the orders belong to the surface where the light leaves, at the middle of the cell.

## Normalisation

- The incident amplitude is 1. The **Depth** tab shows the total |E|² relative to the incident light.
- The field picture of a grating plots `Ey` for TE and `Hy` for TM, relative to the incident wave. It is one component, not the total field.
- R and T are fluxes along `z` divided by the incident flux along `z`. In a grating the same holds for each order.
- With `q` as the normal wave number in units of `2π/λ`, the admittance is `q` for TE and `ε/q` for TM.
- A = 1 - R - T. It is a remainder, not a separate measurement. If a solver is wrong, A is wrong too.

## Field quantities

These are different quantities:

- **One component** (`Ey`, `Hy`, …): what the field picture shows, at one instant or as a magnitude.
- **|E|²**: the squared magnitude of the whole electric field, in the **Depth** tab.
- **Absorbed power**: computed per layer from the energy flow into and out of it.
