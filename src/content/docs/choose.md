---
title: Choose an experiment
description: Which experiment answers which optics question, and which model it uses.
---

## By question

| You want to know | Open |
| --- | --- |
| How much light one flat surface reflects, or where the Brewster and critical angles are | [Light at an Interface](/experiments/interface/) |
| How an antireflection coating or a single film behaves | [Thin-Film Interference](/experiments/thin-film/) |
| Why transfer matrices overflow and scattering matrices do not | [Transfer and Scattering Matrices](/experiments/matrix-methods/) |
| How damping and resonance shape a refractive index | [Lorentz and Drude Models](/experiments/material-models/) |
| Whether refraction can be recovered from absorption | [Kramers–Kronig Relations](/experiments/kramers-kronig/) |
| How to make a material from several oscillators and reuse it | [Material Builder](/experiments/material-builder/) |
| What n and k of gold, silver, aluminium, silicon, TiO₂ or silica are | [Material Library](/experiments/material-library/) |
| What any stack of flat layers reflects, transmits and absorbs | [Layer-Stack Builder](/experiments/layer-stack/) |
| How many pairs a mirror needs, and where its band is | [Bragg Mirrors](/experiments/bragg-mirrors/) |
| Where a cavity resonates and how strong the field inside is | [Defect Modes and Optical Cavities](/experiments/cavities/) |
| How a line grating splits light into orders | [1D grating diffraction](/experiments/rcwa/) |
| How an array of pillars or holes diffracts, with any polarization | [2D periodic grating diffraction](/experiments/rcwa-2d/) |
| Why the fringes of a thick substrate vanish in a measured spectrum | [Coherence in periodic multilayers](/experiments/rcwa-incoherent/) |

## By structure

- **Flat, uniform layers:** use the layered experiments. The solution is exact for the model, so there is no truncation to check.
- **Grooves that are uniform in one direction:** use the 1D grating. Walls can be straight, sloped or curved.
- **A pattern in both directions:** use the 2D grating. It allows up to 9 harmonics per axis, so check in the **Convergence** tab that the powers stop changing.
- **A single object:** open the [workbench](/workbench/) and choose **File → New structure**.

Every experiment page contains the full editor of the workbench, set up for its topic. You can change any example into something else, and **Open in the workbench** takes it along.

## When none of them fits

Nonlinear materials, gain and pulses are not covered. [Modelling methods](/methods/) compares the usual methods for them, with their costs and limits.
