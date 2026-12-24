---
title: Overview
description: What the optics experiments compute, how the site is organised and where to start.
---

This site has nineteen optics experiments. Each one is a calculation you can edit: change a layer, a material, an angle or a grating, and the reflection, transmission and fields are solved again. All of them use the same editor. Everything runs in your browser. There is no server and no account.

## The experiments

| Group | What it covers |
| --- | --- |
| [Foundations](/#foundations) | One interface, one film, and the matrices behind both. |
| [Materials](/#materials) | Oscillator models, causality, and measured optical constants. |
| [Layered structures](/#layered-structures) | Arbitrary stacks, Bragg mirrors and cavities. |
| [Periodic structures](/#periodic-structures) | Diffraction gratings solved with RCWA, in one and two dimensions, with and without coherence. |
| [Photonic devices](/#devices) | A whole laser, grating mirrors, a photonic crystal, a solar cell and twenty templates, each with a lecture. |

If you know the question and not the page, use [Choose an experiment](/docs/choose/).

The [workbench](/workbench/) is that editor on a page of its own: you draw any structure and compare up to eight methods on it. Start with the [video tutorials](/docs/tutorials/), look things up in [Use the workbench](/docs/workbench/), or watch [how each method works](/docs/workbench-methods/).

## How a page is built

1. A short text says what the model is and what it leaves out.
2. The editor holds the structure, the light and the methods. **Example** at its top left lists setups for the topic.
3. The results are in the same editor: the field in the middle, the sweep and the result tabs below it.
4. The physics, the derivation and the references are in the text around the editor.

## Where it comes from

The grating experiments started from Přemysl Ciompa's master's thesis, [Modeling of passive and active optical periodic structures](/references/#ref-ciompa-2018-thesis) (VŠB – Technical University of Ostrava, 2018, supervised by Kamil Postava), and from [a 2024 paper](/references/#ref-postava-2024-incoherent-periodic) written with eight co-authors. The browser solvers are new code. The solvers for 2D patterns and the other methods of the workbench are additions that are not in the thesis or the paper.

Every other source is on the [references](/references/) page, with the experiments that use it.
