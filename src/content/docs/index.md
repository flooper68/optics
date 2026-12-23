---
title: Overview
description: What the optics experiments compute, how the site is organised and where to start.
---

This site has thirteen optics experiments. Each one is a calculation you can edit: change a layer, a material, an angle or a grating, and the reflection, transmission and fields are solved again. Everything runs in your browser. There is no server and no account.

## The experiments

| Group | What it covers |
| --- | --- |
| [Foundations](/#foundations) | One interface, one film, and the matrices behind both. |
| [Materials](/#materials) | Oscillator models, causality, and measured optical constants. |
| [Layered structures](/#layered-structures) | Arbitrary stacks, Bragg mirrors and cavities. |
| [Periodic structures](/#periodic-structures) | Diffraction gratings solved with RCWA, in one and two dimensions, with and without coherence. |

If you know the question and not the page, use [Choose an experiment](/docs/choose/).

The [workbench](/workbench/) goes further: you draw any structure and compare up to eight methods on it. Start with [Use the workbench](/docs/workbench/), or watch [how each method works](/docs/workbench-methods/).

## How a page is built

1. A short text says what the model is and what it leaves out.
2. The editor holds the structure, the illumination and the numerical settings. A 3D view, a layer list and an inspector share one selection.
3. The results follow: field volume, powers, spectrum or sweep, and diffraction orders where there are any.
4. The physics, the derivation and the references are below the results.

## Where it comes from

The grating experiments started from Přemysl Ciompa's master's thesis, [Modeling of passive and active optical periodic structures](/references/#ref-ciompa-2018-thesis) (VŠB – Technical University of Ostrava, 2018, supervised by Kamil Postava), and from [a 2024 paper](/references/#ref-postava-2024-incoherent-periodic) written with eight co-authors. The browser solvers are new code. The 2D lattice solver, the field volumes and the Gaussian beam are additions that are not in the thesis or the paper.

Every other source is on the [references](/references/) page, with the experiments that use it.
