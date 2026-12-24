---
title: How each method works
description: One short film per workbench method, with what it is good at and where it fails.
---

The [workbench](/workbench/) has 17 methods. Each film below is a short lecture of about a minute and a half: the problem, the idea step by step, and how well it works. The films have a voice and captions, and their fields and curves are results of these methods.

The films show gratings and long objects. Most methods also work on 3D structures, and the text says what changes there.

Distances in the text are the largest difference from the reference, as the Agreement tab shows it. They hold for the structure in the film, not in general. [Use the workbench](/docs/workbench/) explains the editor.

| Method | Works on | Good for |
| --- | --- | --- |
| [Fourier modal, Li’s rules](#fourier-modal-lis-rules) | Gratings, 3D patterns | Usually the first choice for gratings. |
| [Fourier modal, Laurent’s rule](#fourier-modal-laurents-rule) | Gratings, 3D patterns | Kept to show what the later rules fixed. |
| [Fourier modal, normal vector](#fourier-modal-normal-vector) | 3D patterns | For round and slanted patterns. |
| [Fourier modal, adaptive resolution](#fourier-modal-adaptive-resolution) | Gratings, 3D patterns | For deep metal gratings with straight walls. |
| [Differential method](#differential-method) | Gratings, 3D patterns | For curved and sloped walls. |
| [Matrix exponential](#matrix-exponential) | Gratings, 3D patterns | An independent check on the modal solver. |
| [Coordinate transformation (C method)](#coordinate-transformation-c-method) | Gratings, 3D patterns | For one smooth surface. |
| [Aperiodic Fourier modal](#aperiodic-fourier-modal) | Objects, long or 3D | Fourier modes without the repetition. |
| [Finite elements](#finite-elements) | Everything | The reference for awkward shapes. |
| [Finite differences, one frequency (FDFD)](#finite-differences-one-frequency-fdfd) | Everything | Simple, and it handles any shape. |
| [Finite differences in time (FDTD)](#finite-differences-in-time-fdtd) | Gratings, 3D patterns, 3D objects | Slow, but it follows light in time. |
| [Grid modes (eigenmode expansion)](#grid-modes-eigenmode-expansion) | Gratings, 3D patterns | Layer modes without Fourier waves. |
| [Multipole series](#multipole-series) | Objects, long or 3D | The reference for circles. |
| [Boundary elements](#boundary-elements) | Objects, long or 3D | Few unknowns, any outline. |
| [Volume integral (coupled dipoles)](#volume-integral-coupled-dipoles) | Objects, long or 3D | Simple cells for any shape. |
| [Effective medium](#effective-medium) | Gratings, 3D patterns | A quick estimate for very fine patterns. |
| [Beam propagation](#beam-propagation) | Gratings, 3D patterns, 3D objects | For weak contrast, going forward. |

## Fourier methods

They describe the structure and the field as sums of smooth waves. The setting to raise is **Harmonics**.

### Fourier modal, Li’s rules

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-li.webp" src="/docs/methods/fourier-li.mp4" aria-label="Film: Fourier modal, Li’s rules"><track kind="captions" src="/docs/methods/fourier-li.vtt" srclang="en" label="English" /></video>

One period becomes a sum of waves, and curved shapes are cut into slices with straight walls. At a wall, the ordinary product of two such sums ripples. Li’s inverse rule removes the ripples.

**In the film:** With 15 harmonics on a deep metal grating, Li ends up 0.0065 from the reference and Laurent’s rule 0.67.

**Watch for:** Sloped walls become a staircase, so metal in TM needs many slices and harmonics. Source: [Li 1996](/references/#ref-li-1996-fourier-factorization).

### Fourier modal, Laurent’s rule

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-laurent.webp" src="/docs/methods/fourier-laurent.mp4" aria-label="Film: Fourier modal, Laurent’s rule"><track kind="captions" src="/docs/methods/fourier-laurent.vtt" srclang="en" label="English" /></video>

The original RCWA rule multiplies the two sums directly. Where the material and the field both jump, the product is wrong, and more waves only narrow the error.

**In the film:** On a deep metal grating, the largest error is 1 % when the field points along the walls, and 67 % when it points across them.

**Watch for:** It converges slowly in TM, and slowest on metals. Source: [Moharam and Gaylord 1981](/references/#ref-moharam-1981-rcwa).

### Fourier modal, normal vector

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-normal-vector.webp" src="/docs/methods/fourier-normal-vector.mp4" aria-label="Film: Fourier modal, normal vector"><track kind="captions" src="/docs/methods/fourier-normal-vector.vtt" srclang="en" label="English" /></video>

On a round post the wall points in every direction. Each point gets the direction that crosses the nearest wall. The field is split across and along it, and each part gets its own rule.

**In the film:** On silver discs, finite elements reflect 33 % of the light. The normal vector rule settles close to that. The other two rules jump around and mostly stay too low.

**Watch for:** Memory grows with the fourth power of the harmonics. Source: [Schuster and others 2007](/references/#ref-schuster-2007-normal-vector).

### Fourier modal, adaptive resolution

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-adaptive.webp" src="/docs/methods/fourier-adaptive.mp4" aria-label="Film: Fourier modal, adaptive resolution"><track kind="captions" src="/docs/methods/fourier-adaptive.vtt" srclang="en" label="English" /></video>

On metal, the field rises sharply at the walls. Stretching the coordinate gathers detail there, so the same number of waves follows the field more closely.

**In the film:** With 8 harmonics, Adaptive is 0.0014 from finite elements and Li 0.0100.

**In 3D patterns:** x and y are both stretched. Slopes and round outlines gain less, because every new wall position needs waves of its own.

**Watch for:** In gratings it takes vertical walls only. Source: [Granet 1999](/references/#ref-granet-1999-adaptive-resolution).

### Differential method

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/differential.webp" src="/docs/methods/differential.mp4" aria-label="Film: Differential method"><track kind="captions" src="/docs/methods/differential.vtt" srclang="en" label="English" /></video>

It starts with a set of waves and follows them through the depth, step by step. The slope of the wall is part of the equations, so there is no staircase.

**In the film:** On elliptic rods cut to 4 slices, Li is 0.15 from finite elements and Differential 0.033.

**In 3D patterns:** the direction of the outline and its slope are both part of the equations.

**Watch for:** It can become unstable for weakly absorbing metals in TM. Source: [Popov and Nevière 2001](/references/#ref-popov-2001-differential).

### Matrix exponential

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/matrix-exponential.webp" src="/docs/methods/matrix-exponential.mp4" aria-label="Film: Matrix exponential"><track kind="captions" src="/docs/methods/matrix-exponential.vtt" srclang="en" label="English" /></video>

It solves the same equations as Li’s rules without looking for layer modes. A slice is halved until the step is tiny. That step is solved, and the answer is squared until the slice is whole again.

**In the film:** On glass rods, its results match Li’s to better than one part in a million million.

**In 3D patterns:** it finds how a thin slice reflects and transmits, then doubles it until the layer is whole. No layer modes are needed, which avoids the slowest step of the other Fourier methods. The idea follows [Park and Park 2026](/references/#ref-park-2026-mode-free-rcwa). It uses the normal-vector rule, so compare it with that method.

**Watch for:** If it differs from Li, look for a numerical problem. It shares Li’s staircase, so it does not check that part.

### Coordinate transformation (C method)

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/coordinate-transformation.webp" src="/docs/methods/coordinate-transformation.mp4" aria-label="Film: Coordinate transformation (C method)"><track kind="captions" src="/docs/methods/coordinate-transformation.vtt" srclang="en" label="English" /></video>

New coordinates follow the surface. In them the surface is flat, so nothing has to be sliced.

**In the film:** On an aluminium sine surface, 5 harmonics reflect 96.6 % of the light, and 20 give the same. Li with 24 slices and 36 harmonics is still slightly off.

**In 3D patterns:** it follows any surface whose walls slope outwards, such as pyramids and domes.

**Watch for:** It takes one continuous surface between two materials. Steep profiles lose accuracy. Source: [Chandezon and others 1980](/references/#ref-chandezon-1980-coordinate).

### Aperiodic Fourier modal

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/aperiodic-fourier.webp" src="/docs/methods/aperiodic-fourier.mp4" aria-label="Film: Aperiodic Fourier modal"><track kind="captions" src="/docs/methods/aperiodic-fourier.vtt" srclang="en" label="English" /></video>

Fourier waves repeat, so a single object would get neighbours that are not there. Absorbing sides stop the waves between them.

**In the film:** On an absorbing cylinder, it is within 0.1 % of the exact series.

**In 3D objects:** polynomials that meet at the walls take the place of the waves, after [Edee and others 2018](/references/#ref-edee-2018-polynomial-modal). It suits blocks and cylinders, also when they stand on a layer. A glass cube comes out within 1 %, and a silicon disc within 4 %. Cones and domes can be up to 14 % off, and metals far more.

**Watch for:** Leave room around the shapes. Metal in TM converges slowly. Source: [Silberstein and others 2001](/references/#ref-silberstein-2001-aperiodic).

## Mesh and grid methods

They divide space into small pieces and solve for the field in each. The setting to raise is **Resolution**.

### Finite elements

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/finite-elements.webp" src="/docs/methods/finite-elements.mp4" aria-label="Film: Finite elements"><track kind="captions" src="/docs/methods/finite-elements.vtt" srclang="en" label="English" /></video>

Curved triangles fill the space and follow the outline. They are smaller where more detail is needed, and all of them are solved together.

**In the film:** On elliptic rods near a resonance, the error keeps falling with more unknowns. Li with 24 slices levels off at the error of its staircase.

**In 3D:** curved bricks take the place of triangles and bend to follow the outlines. They use third-order edge elements. The flat layers are solved exactly, and the solver only has to work out what the shapes change.

**Watch for:** Memory limits the mesh on large metal structures. Source: [Demésy and others 2013](/references/#ref-demesy-2013-fem-chapter).

### Finite differences, one frequency (FDFD)

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/fdfd.webp" src="/docs/methods/fdfd.mp4" aria-label="Film: Finite differences, one frequency (FDFD)"><track kind="captions" src="/docs/methods/fdfd.vtt" srclang="en" label="English" /></video>

A square grid covers the structure. Cells on the outline get an average of the two materials, and each cell is linked only to its neighbours.

**In the film:** Near a resonance, 10 cells per wavelength put the dip about 6 nm too high. With 50 it is within 1 nm.

**Watch for:** Metal in TM converges slowly, and sharp resonances shift. Source: [Yee 1966](/references/#ref-yee-1966-fdtd).

### Finite differences in time (FDTD)

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/fdtd.webp" src="/docs/methods/fdtd.mp4" aria-label="Film: Finite differences in time (FDTD)"><track kind="captions" src="/docs/methods/fdtd.vtt" srclang="en" label="English" /></video>

The electric and magnetic fields sit half a cell apart and update each other. A pulse crosses the structure, and the recorded signal is read at your wavelength.

**In the film:** One flash gives the transmission for many wavelengths. Near a resonance, the dip lies 1 to 2 nm too high.

**Watch for:** Absorbing materials are matched at one wavelength, so a sweep repeats the whole run for every point. Source: [Yee 1966](/references/#ref-yee-1966-fdtd).

### Grid modes (eigenmode expansion)

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/grid-modes.webp" src="/docs/methods/grid-modes.mp4" aria-label="Film: Grid modes (eigenmode expansion)"><track kind="captions" src="/docs/methods/grid-modes.vtt" srclang="en" label="English" /></video>

Points across the period hold the field. Each layer has its own patterns, called modes. Every mode moves through the layer at its own pace, and together they make the field.

**In the film:** On a deep metal grating, raising the resolution from 10 to 40 brings the distance from 0.68 to 0.017.

**In 3D patterns:** finite elements that meet at the walls take the place of the points.

**Watch for:** Sloped walls become a staircase.

## Scattering methods

They solve objects in uniform surroundings, and need the same material everywhere around the shapes.

### Multipole series

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/multipole.webp" src="/docs/methods/multipole.mp4" aria-label="Film: Multipole series"><track kind="captions" src="/docs/methods/multipole.vtt" srclang="en" label="English" /></video>

Ring-shaped waves fit naturally around a circle. They are added one by one, and only the first few matter.

**In the film:** An absorbing cylinder needs 31 unknowns. The other methods are measured against this result.

**In 3D objects:** it takes one or many spheres, also with a core of another material.

**Watch for:** It takes circles and spheres only. Source: [Waterman 1965](/references/#ref-waterman-1965-matrix-scattering).

### Boundary elements

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/boundary-elements.webp" src="/docs/methods/boundary-elements.mp4" aria-label="Film: Boundary elements"><track kind="captions" src="/docs/methods/boundary-elements.vtt" srclang="en" label="English" /></video>

Inside and outside are uniform, so only the outline matters. It is split into short pieces that send out waves.

**In the film:** With 160 unknowns, it is within 0.2 % of the exact series for a cylinder. Then the cylinder is widened to an ellipse, which the series cannot do.

**In 3D objects:** triangles cover the surface and carry electric and magnetic currents, after [Rao, Wilton and Glisson 1982](/references/#ref-rao-1982-rwg). Metals are no harder than glass.

**Watch for:** It needs one uniform material around the shapes. Source: [Maystre and Popov 2014](/references/#ref-maystre-2014-integral-method).

### Volume integral (coupled dipoles)

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/volume-integral.webp" src="/docs/methods/volume-integral.mp4" aria-label="Film: Volume integral (coupled dipoles)"><track kind="captions" src="/docs/methods/volume-integral.vtt" srclang="en" label="English" /></video>

The object is filled with small cells. Each one radiates onto all the others, and together they settle on one field.

**In the film:** With 8 cells per wavelength it is 6.67 % from the exact series. With 30 it is 0.02 %.

**In 3D objects:** the cells are small cubes. A fast Fourier transform adds up all pairs at once, with the smooth kernel of [Vico, Greengard and Ferrando 2016](/references/#ref-vico-2016-truncated-kernels).

**Watch for:** It is poor for metals: in long objects only in TM, in 3D objects always. Source: [Richmond 1965](/references/#ref-richmond-1965-dielectric-cylinder).

## Approximations

They leave out part of the physics to be quick. Compare them with a full method before you rely on them.

### Effective medium

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/effective-medium.webp" src="/docs/methods/effective-medium.mp4" aria-label="Film: Effective medium"><track kind="captions" src="/docs/methods/effective-medium.vtt" srclang="en" label="English" /></video>

When the pattern is much finer than the wave, light responds to it as one even material. The average depends on which way the field points.

**In the film:** Up to a period of 400 nm, the film sends as much light straight on as the ridges. At 700 nm, only half of the light still goes straight on, which a flat film cannot show.

**Watch for:** Use it only for periods far below the wavelength. It has no diffraction orders.

### Beam propagation

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/methods/beam-propagation.webp" src="/docs/methods/beam-propagation.mp4" aria-label="Film: Beam propagation"><track kind="captions" src="/docs/methods/beam-propagation.vtt" srclang="en" label="English" /></video>

The structure is crossed in thin steps. In each one, glass holds part of the wave back, and then the wave spreads a little.

**In the film:** A light guide 40 µm long is within 0.5 % of Li. On glass ridges in air it is 0.10 from Li, and with the index lowered to 1.05 it is 0.0044.

**Watch for:** It has no reflection and no polarization. Source: [Feit and Fleck 1978](/references/#ref-feit-1978-graded-index-fibers).

## Which one to trust

No method is right for every structure. Run two that work differently, such as a Fourier method and finite elements, and refine both. If they settle on the same value, the result is likely good. [Models and limits](/docs/models/) lists what each solver accepts, and [How results are verified](/docs/verification/) what they were checked against.
