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
| Angle | rad in planar documents, degrees in the grating solvers | degrees |
| Oscillator frequency | rad/s | the unit written at the control |
| Oscillator strength | s⁻² | the unit written at the control |
| Permittivity, index | none | none |

Wavelengths are vacuum wavelengths.

## Polarization

- **TE (s):** the electric field is perpendicular to the plane of incidence. The solver works with tangential `Ey`.
- **TM (p):** the magnetic field is perpendicular to it. The planar solver works with tangential `Ex`.
- On the 1D gratings the plane of incidence is perpendicular to the grooves, so TE has its electric field along them.

Because the TM amplitude is `Ex`, the TM reflection amplitude has the opposite sign to programs that use the travelling-wave basis, such as [tmm](/references/#ref-byrnes-2024-tmm). The powers are the same.

## Normalisation

- The incident amplitude is 1. In the flat-layer solver that is the tangential field, so TM field maps are divided by the total incident E², `1/cos²θ`.
- The phase view of the 1D grating plots `Ey` for TE and `Hy` for TM, relative to the incident wave. It is one component, not the total field.
- R and T are fluxes along `z` divided by the incident flux along `z`. In a grating the same holds for each order.
- With `q` as the normal wave number in units of `2π/λ`, the admittance is `q` for TE and `ε/q` for TM.
- A = 1 - R - T. It is a remainder, not a separate measurement. If a solver is wrong, A is wrong too.

## Field quantities

These are different quantities and have separate labels:

- **E²** and **H²**: squared magnitudes, relative to the incident wave.
- **Poynting vector**: time-averaged energy flow. Its `z` part is the normal flux.
- **Energy density**: shown only where it is defined. In a transparent dispersive layer it uses the Brillouin form. In absorbing layers it is left out, because permittivity alone does not determine it.
- **Absorbed power density**: computed from the field and the imaginary permittivity.
