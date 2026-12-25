---
title: Models and limits
description: What each solver assumes, the range it accepts and what it does not do.
---

All solvers assume linear, isotropic, nonmagnetic materials and a steady single frequency. Layers and gratings are infinite in the plane. None of them includes gain, nonlinearity or roughness. Powers always belong to a plane wave. Pictures of gratings, flat layers and single objects can also be lit with a beam, which is a sum of plane waves.

The experiment pages and the [workbench](/workbench/) use the same solvers, written in Rust and compiled to WebAssembly.

## Flat layers

Used by the [interface](/experiments/interface/), [thin film](/experiments/thin-film/), [matrix methods](/experiments/matrix-methods/), [layer stack](/experiments/layer-stack/), [Bragg mirrors](/experiments/bragg-mirrors/) and [cavities](/experiments/cavities/).

- The powers come from the methods you choose. On flat layers, the Fourier methods are exact.
- The **Depth** and **Matrices** tabs use a separate flat-layer solution. It forms no growing exponential, so thick absorbing layers stay stable. The **Matrices** tab also shows the plain product, which can fail.
- At most 300 layers. The medium above them must be transparent; the one below may absorb.
- The **Bands** tab treats a repeated group as an infinite mirror, at the angle and polarization you set. With absorption there is no sharp gap, and the tab says so.
- Reflection and transmission are calculated without gain. The quality Q of a cavity and the gain it needs to lase are in the **Modes** tab.

## Materials

- Constant n and k.
- Sums of up to 12 damped Lorentz oscillators; a resonance at zero gives a Drude metal.
- Tables of n and k, linearly interpolated and never extrapolated.
- A Sellmeier formula for silica. It has no absorption data, so `k = 0` is assumed and the results say so.

[Kramers–Kronig](/experiments/kramers-kronig/) rebuilds the real part of the permittivity from the absorption in a finite window. The error you see there comes mainly from the missing spectrum, which more intervals cannot restore. Only an oscillator model can supply what lies outside the window.

## Coherence

The **Coherence** tab, used by [Coherence in periodic multilayers](/experiments/rcwa-incoherent/), compares three treatments of one thick layer: fully coherent, averaged over a spread of thicknesses, and incoherent.

- Gratings and flat layers only, in TE and TM. The 2024 paper also treats anisotropy and Mueller matrices; this solver does not.
- The thick layer must be flat, transparent and thicker than three times the spread. The other layers may absorb.
- Averaging uses 21 to 801 thicknesses. Their number follows from the spread. The spread is a thickness spread, not a measured coherence length.
- The incoherent result ignores light that reaches across the layer without travelling. The tab warns when there is any.

## Methods

Every editor can run one structure through several methods. [How each method works](/methods/) has a page for each one, with a film and a case where it fails.

| Kind of structure | Methods |
| --- | --- |
| Grating, periodic along x | Fourier modal (Laurent's rule, Li's rules, adaptive resolution), matrix exponential, differential, coordinate transformation, finite elements, FDFD, FDTD, grid modes, effective medium, beam propagation |
| 3D pattern, periodic along x and y | Fourier modal (Laurent's rule, Li's rules, normal vector, adaptive resolution), matrix exponential, differential, coordinate transformation, finite elements, FDFD, FDTD, grid modes, effective medium, beam propagation, plane-wave bands |
| Long object, endless along y | Multipole, boundary elements, volume integral, finite elements, FDFD, aperiodic Fourier modal |
| 3D object | Multipole, boundary elements, volume integral, finite elements, FDFD, FDTD, aperiodic Fourier modal, beam propagation |

- In 3D, at most 10 harmonics on each side per axis, and fewer for some methods.
- In cross-sections, at most 60,000 unknowns for finite elements, 70,000 cells for FDFD and 120,000 for FDTD. In 3D, about 420,000 grid points for all three. Above that the 3D methods make their grid coarser and tell you.
- Boundary elements use at most 720 triangles in 3D, and the volume integral at most 45,000 cubes. Both, and the multipole series, need the same transparent material everywhere around the objects.
- For the pure Fourier methods, shapes in a 3D pattern must not overlap. Li's rules, adaptive resolution, grid modes, finite elements, FDFD and FDTD need a rectangular lattice.
- FDTD matches an absorbing material at one wavelength, so each point of a sweep is a separate run.
- Bands need lossless materials and treat the pattern as infinitely tall.
- Guided-mode expansion is not included.

## Laser modes

The **Modes** tab finds wavelengths at which light repeats itself after one round trip, without any light from outside.

- Flat layers, or 3D objects made of upright round cylinders on one axis, at most one in each layer. Each layer goes on sideways without end, and an absorbing ring closes the calculation.
- Across the radius the field is made of polynomials that meet at the cylinder walls. Along the depth every layer is solved exactly.
- The wavelength may be complex: its imaginary part gives the loss and the quality Q. For the threshold, the gain of one material is raised until the loss is zero.
- Gain spreads evenly through that material. Carriers, heat, current and output power are not modelled.

## Solar cells

The **Sunlight** tab multiplies the absorbed share by the [ASTM G173](/references/#ref-astm-g173-sunlight) spectrum, 300 to 1200 nm in steps of 5 nm, and averages two polarizations.

- Every absorbed photon counts as one electron, wherever it is absorbed. The current is therefore an upper limit.
- Voltage and efficiency are not calculated.

## A calculation can be stable and still wrong

Energy balance says that power was not lost in the arithmetic. It does not say that enough harmonics were used. For gratings, raise the harmonics until the orders you care about stop moving.
