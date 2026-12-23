---
title: How each method works
description: One short film per workbench method, with what it is good at and where it fails.
---

The [workbench](/workbench/) has 17 methods. Each film below takes under a minute: three drawings that show the idea, then a demonstration in the editor. The films have captions and no sound.

Distances in the text are the largest difference from the reference, as the Agreement tab shows it. They hold for the structure in the film, not in general. [Use the workbench](/docs/workbench/) explains the editor.

| Method | Works on | Good for |
| --- | --- | --- |
| [Fourier modal, Li’s rules](#fourier-modal-lis-rules) | Gratings, 2D patterns | Usually the first choice for gratings. |
| [Fourier modal, Laurent’s rule](#fourier-modal-laurents-rule) | Gratings, 2D patterns | Kept to show what the later rules fixed. |
| [Fourier modal, normal vector](#fourier-modal-normal-vector) | 2D patterns | For round and slanted patterns. |
| [Fourier modal, adaptive resolution](#fourier-modal-adaptive-resolution) | Gratings | For deep metal gratings with straight walls. |
| [Differential method](#differential-method) | Gratings | For curved and sloped walls. |
| [Matrix exponential](#matrix-exponential) | Gratings | An independent check on the modal solver. |
| [Coordinate transformation (C method)](#coordinate-transformation-c-method) | Gratings | For one smooth surface. |
| [Aperiodic Fourier modal](#aperiodic-fourier-modal) | Single objects | Fourier modes without the repetition. |
| [Finite elements](#finite-elements) | Gratings, single objects | The reference for awkward shapes. |
| [Finite differences, one frequency (FDFD)](#finite-differences-one-frequency-fdfd) | Gratings, single objects | Simple, and it handles any shape. |
| [Finite differences in time (FDTD)](#finite-differences-in-time-fdtd) | Gratings, 2D patterns | Slow, but it follows light in time. |
| [Grid modes (eigenmode expansion)](#grid-modes-eigenmode-expansion) | Gratings | Layer modes without Fourier waves. |
| [Multipole series](#multipole-series) | Single objects | The reference for circles. |
| [Boundary elements](#boundary-elements) | Single objects | Few unknowns, any outline. |
| [Volume integral (coupled dipoles)](#volume-integral-coupled-dipoles) | Single objects | Simple cells for any shape. |
| [Effective medium](#effective-medium) | Gratings, 2D patterns | A quick estimate for very fine patterns. |
| [Beam propagation](#beam-propagation) | Gratings | For weak contrast, going forward. |

## Fourier methods

They describe the structure and the field as sums of smooth waves. The setting to raise is **Harmonics**.

### Fourier modal, Li’s rules

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-li.webp" src="/docs/methods/fourier-li.mp4" aria-label="Film: Fourier modal, Li’s rules"></video>

One period becomes a sum of waves, and curved shapes are cut into slices with straight walls. At a wall, the ordinary product of two such sums ripples. Li’s inverse rule removes the ripples.

**In the film:** On a deep metal grating, Li ends up 0.0062 from the reference and Laurent’s rule 0.67.

**Watch for:** Sloped walls become a staircase, so metal in TM needs many slices and harmonics. Source: [Li 1996](/references/#ref-li-1996-fourier-factorization).

### Fourier modal, Laurent’s rule

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-laurent.webp" src="/docs/methods/fourier-laurent.mp4" aria-label="Film: Fourier modal, Laurent’s rule"></video>

The original RCWA rule multiplies the two sums directly. Where the material and the field both jump, the product is wrong, and more waves only narrow the error.

**In the film:** The Difference view shows the error around the metal in TM. In TE, where no field jumps, Laurent and Li agree.

**Watch for:** It converges slowly in TM, and slowest on metals. Source: [Moharam and Gaylord 1981](/references/#ref-moharam-1981-rcwa).

### Fourier modal, normal vector

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-normal-vector.webp" src="/docs/methods/fourier-normal-vector.mp4" aria-label="Film: Fourier modal, normal vector"></video>

On a round post the wall points in every direction. Each point gets the direction that crosses the nearest wall. The field is split across and along it, and each part gets its own rule.

**In the film:** On a checkerboard of glass posts, the three Fourier rules agree to 0.017 at the same number of harmonics.

**Watch for:** Memory grows with the fourth power of the harmonics. Source: [Schuster and others 2007](/references/#ref-schuster-2007-normal-vector).

### Fourier modal, adaptive resolution

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/fourier-adaptive.webp" src="/docs/methods/fourier-adaptive.mp4" aria-label="Film: Fourier modal, adaptive resolution"></video>

On metal, the field rises sharply at the walls. Stretching the coordinate gathers detail there, so the same number of waves follows the field more closely.

**In the film:** With 8 harmonics, Adaptive is 0.0013 from finite elements and Li 0.0099.

**Watch for:** It takes vertical walls only. Source: [Granet 1999](/references/#ref-granet-1999-adaptive-resolution).

### Differential method

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/differential.webp" src="/docs/methods/differential.mp4" aria-label="Film: Differential method"></video>

It starts with a set of waves and follows them through the depth, step by step. The slope of the wall is part of the equations, so there is no staircase.

**In the film:** On elliptic rods cut to 4 slices, Li is 0.15 from finite elements and Differential 0.033.

**Watch for:** It can become unstable for weakly absorbing metals in TM. Source: [Popov and Nevière 2001](/references/#ref-popov-2001-differential).

### Matrix exponential

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/matrix-exponential.webp" src="/docs/methods/matrix-exponential.mp4" aria-label="Film: Matrix exponential"></video>

It solves the same equations as Li’s rules without looking for layer modes. A slice is halved until the step is tiny. That step is solved, and the answer is squared until the slice is whole again.

**In the film:** Its results match Li’s to better than 0.000001, also after the wavelength changes.

**Watch for:** If it differs from Li, look for a numerical problem. It shares Li’s staircase, so it does not check that part.

### Coordinate transformation (C method)

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/coordinate-transformation.webp" src="/docs/methods/coordinate-transformation.mp4" aria-label="Film: Coordinate transformation (C method)"></video>

New coordinates follow the surface. In them the surface is flat, so nothing has to be sliced.

**In the film:** On an aluminium sine surface, 5 harmonics are enough to stay within 0.0003 of finite elements. Li, with its staircase, is 0.0074 away.

**Watch for:** It takes one continuous surface between two materials. Steep profiles lose accuracy. Source: [Chandezon and others 1980](/references/#ref-chandezon-1980-coordinate).

### Aperiodic Fourier modal

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/aperiodic-fourier.webp" src="/docs/methods/aperiodic-fourier.mp4" aria-label="Film: Aperiodic Fourier modal"></video>

Fourier waves repeat, so a single object would get neighbours that are not there. Absorbing sides stop the waves between them.

**In the film:** On an absorbing cylinder, it is within 0.1 % of the exact series.

**Watch for:** Leave room around the shapes. Metal in TM converges slowly. Source: [Silberstein and others 2001](/references/#ref-silberstein-2001-aperiodic).

## Mesh and grid methods

They divide space into small pieces and solve for the field in each. The setting to raise is **Resolution**.

### Finite elements

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/finite-elements.webp" src="/docs/methods/finite-elements.mp4" aria-label="Film: Finite elements"></video>

Curved triangles fill the space and follow the outline. They are smaller where more detail is needed, and all of them are solved together.

**In the film:** A buried silver triangle is turned into an ellipse. As every method is refined, Li levels off at the error of its staircase.

**Watch for:** Memory limits the mesh on large metal structures. Source: [Demésy and others 2013](/references/#ref-demesy-2013-fem-chapter).

### Finite differences, one frequency (FDFD)

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/fdfd.webp" src="/docs/methods/fdfd.mp4" aria-label="Film: Finite differences, one frequency (FDFD)"></video>

A square grid covers the structure. Cells on the outline get an average of the two materials, and each cell is linked only to its neighbours.

**In the film:** Near a resonance, 10 cells per wavelength leave FDFD 0.32 from finite elements. With 50 it is 0.018.

**Watch for:** Metal in TM converges slowly, and sharp resonances shift. Source: [Yee 1966](/references/#ref-yee-1966-fdtd).

### Finite differences in time (FDTD)

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/fdtd.webp" src="/docs/methods/fdtd.mp4" aria-label="Film: Finite differences in time (FDTD)"></video>

The electric and magnetic fields sit half a cell apart and update each other. A pulse crosses the structure, and the recorded signal is read at your wavelength.

**In the film:** FDTD waits until you press **Run**. It then lands 0.088 from finite elements, close to FDFD at 0.071.

**Watch for:** Absorbing materials are matched at one wavelength, so a sweep repeats the whole run for every point. Source: [Yee 1966](/references/#ref-yee-1966-fdtd).

### Grid modes (eigenmode expansion)

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/grid-modes.webp" src="/docs/methods/grid-modes.mp4" aria-label="Film: Grid modes (eigenmode expansion)"></video>

Points across the period hold the field. Each layer has its own patterns, called modes. Every mode moves through the layer at its own pace, and together they make the field.

**In the film:** On a deep metal grating, raising the resolution from 10 to 40 brings the distance from 0.68 to 0.018.

**Watch for:** Sloped walls become a staircase.

## Scattering methods

They solve single objects in uniform surroundings, and need the same material everywhere around the shapes.

### Multipole series

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/multipole.webp" src="/docs/methods/multipole.mp4" aria-label="Film: Multipole series"></video>

Ring-shaped waves fit naturally around a circle. They are added one by one, and only the first few matter.

**In the film:** An absorbing cylinder needs 31 unknowns. The other methods are measured against this result.

**Watch for:** It takes circles only: ellipses as wide as their layer is thick. Source: [Waterman 1965](/references/#ref-waterman-1965-matrix-scattering).

### Boundary elements

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/boundary-elements.webp" src="/docs/methods/boundary-elements.mp4" aria-label="Film: Boundary elements"></video>

Inside and outside are uniform, so only the outline matters. It is split into short pieces that send out waves.

**In the film:** The cylinder is widened to an ellipse. The multipole series no longer applies, and Boundary still agrees with finite elements to 0.21 %.

**Watch for:** It needs one uniform material around the shapes. Source: [Maystre and Popov 2014](/references/#ref-maystre-2014-integral-method).

### Volume integral (coupled dipoles)

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/volume-integral.webp" src="/docs/methods/volume-integral.mp4" aria-label="Film: Volume integral (coupled dipoles)"></video>

The object is filled with small cells. Each one radiates onto all the others, and together they settle on one field.

**In the film:** With 8 cells per wavelength it is 6.67 % from the exact series. With 30 it is 0.02 %.

**Watch for:** It is poor for metals in TM. Source: [Richmond 1965](/references/#ref-richmond-1965-dielectric-cylinder).

## Approximations

They leave out part of the physics to be quick. Compare them with a full method before you rely on them.

### Effective medium

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/effective-medium.webp" src="/docs/methods/effective-medium.mp4" aria-label="Film: Effective medium"></video>

When the pattern is much finer than the wave, light responds to it as one even material. The average depends on which way the field points.

**In the film:** At a period of 700 nm it is 0.18 from Li. At 200 nm it is 0.0012.

**Watch for:** Use it only for periods far below the wavelength. It has no diffraction orders.

### Beam propagation

<video controls muted playsinline preload="none" width="1600" height="900" poster="/docs/methods/beam-propagation.webp" src="/docs/methods/beam-propagation.mp4" aria-label="Film: Beam propagation"></video>

The structure is crossed in thin steps. In each one, glass holds part of the wave back, and then the wave spreads a little.

**In the film:** On glass ridges it is 0.10 from Li. With the index lowered to 1.05 it is 0.0044.

**Watch for:** It has no reflection and no polarization. Source: [Feit and Fleck 1978](/references/#ref-feit-1978-graded-index-fibers).

## Which one to trust

No method is right for every structure. Run two that work differently, such as a Fourier method and finite elements, and refine both. If they settle on the same value, the result is likely good. [Models and limits](/docs/models/) lists what each solver accepts, and [How results are verified](/docs/verification/) what they were checked against.
