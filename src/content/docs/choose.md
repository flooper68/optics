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
| How a surface can stay colder than the air in sunlight | [A Mirror That Cools Itself](/experiments/cooling-mirror/) |
| How layers without metal can reflect light from every direction | [A Mirror for Every Angle](/experiments/omnidirectional-mirror/) |
| Which colour a surface-emitting laser has, and how much gain it needs to start | [Surface-Emitting Laser](/experiments/vcsel/) |
| How mirrors change the light of an emitter: how much, and in which direction | [Dipoles in a Laser](/experiments/dipoles/) |
| How wide the band of a single thin grating can be, and why it needs oxide below it | [A Thin Grating as a Mirror](/experiments/broadband-grating/) |
| How one row of bars can reflect as well as a thick stack | [Grating Mirrors](/experiments/grating-mirror/) |
| Where the sharp, uneven lines of a film with holes come from | [Photonic Crystal Slab](/experiments/crystal-slab/) |
| Why a wing without blue dye is blue | [The Blue of a Butterfly](/experiments/butterfly-wing/) |
| How a film of 15 nm gives gold a colour | [Colour from a Very Thin Film](/experiments/germanium-coating/) |
| How a metal surface can reflect almost nothing | [Gold That Swallows Light](/experiments/perfect-absorber/) |
| How a small cavity makes a light source faster | [A Pillar That Holds Light](/experiments/micropillar-cavity/) |
| How the size of the holes sets how long a film holds light | [How Long a Film Holds Light](/experiments/guided-resonance/) |
| How light can stay in a film although it could leave | [Light That Cannot Leave](/experiments/trapped-light/) |
| Why a tiny silicon ball answers to the magnetic field of light | [A Magnetic Sphere of Silicon](/experiments/magnetic-sphere/) |
| How silicon rods can block light that each of them lets through | [A Crystal That Blocks Light](/experiments/woodpile/) |
| How light gets through holes that are too small for it | [Light Through Tiny Holes](/experiments/tiny-holes/) |
| How a flat lens bends light with fins that are only turned | [A Flat Lens of Tiny Fins](/experiments/flat-lens/) |
| What happens in a capacitor right after the switch closes | [A Capacitor Is Switched On](/experiments/capacitor/) |
| How a turning magnet pushes copper without touching it | [A Spinning Magnet](/experiments/spinning-magnet/) |
| How a coil finds a crack that nobody can see | [A Coil Finds a Crack](/experiments/coil-crack/) |
| Why one room stays cool in a heat wave and another does not | [A Room in a Heat Wave](/experiments/heat-wave/) |
| How much sunlight a solar cell with wires or pyramids can use | [Nanowire Solar Cell](/experiments/solar-cell/) |
| What a real instrument would read from a structure, and what can go wrong | [Measurements](/measurements/) |
| Which device to start from: polarizer, metasurface, coupler, absorber and others | [Twenty Device Templates](/experiments/templates/) |

## By structure

- **Flat, uniform layers:** use the layered experiments. The solution is exact for the model, so there is no truncation to check.
- **Grooves that are uniform in one direction:** use the 1D grating. Walls can be straight, sloped or curved.
- **A pattern in both directions:** use the 2D grating. It allows up to 9 harmonics on each side per axis, or 10 with some methods, so check in the **Convergence** tab that the powers stop changing.
- **A single object:** open the [workbench](/workbench/) and choose **File → New structure**.
- **A whole device:** start from one of the [twenty templates](/experiments/templates/).
- **Anything, when you do not know the method:** open the [**Answer** tab](/docs/workbench/#the-answer-tab). It picks the methods and states an error.

Every experiment page contains the full editor of the workbench, set up for its topic. You can change any example into something else, and **Open in the workbench** takes it along.

## When none of them fits

Nonlinear materials, gain and pulses are not covered. [Methods in research](/methods/background/) compares the usual methods for them, with their costs and limits.
