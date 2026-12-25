---
title: Video tutorials
description: Ten short films show the workbench step by step, from the first result to a whole laser.
---

Ten films of about a minute and a half show how to use the [workbench](/workbench/). Each one answers one question and builds on the films before it. All of them have voice and captions, and the steps are written below each film.

Everything you see is the real app. Only the waiting is cut out: a large calculation takes seconds or minutes on your computer.

| | Film | What it shows |
|---|---|---|
| 1 | [Your first result](#1-your-first-result) | Does a thin coating stop the reflection of glass? Open a template and read the answer. |
| 2 | [Draw your own structure](#2-draw-your-own-structure) | From an empty page to a grating of titanium dioxide ridges. |
| 3 | [Choose the right material](#3-choose-the-right-material) | What n and k mean, where the numbers come from, and how to use your own. |
| 4 | [Compare methods](#4-compare-methods) | Four methods calculate the same glass rods, and one of them disagrees. |
| 5 | [Can I trust the number?](#5-can-i-trust-the-number) | Two tests: calculate more finely, and solve a problem with a known answer. |
| 6 | [Find a narrow line](#6-find-a-narrow-line) | A thin grating is a mirror for one colour only. A sweep finds that colour. |
| 7 | [Build a mirror from flat layers](#7-build-a-mirror-from-flat-layers) | Ten pairs of clear layers reflect 99.99 % of one colour. |
| 8 | [Build in 3D](#8-build-in-3d) | One silicon disc on glass, and where it throws the light. |
| 9 | [Look at the light](#9-look-at-the-light) | Four ways to see why a structure reflects. |
| 10 | [A laser and a solar cell](#10-a-laser-and-a-solar-cell) | Which light lives in a laser, and how much current a solar cell can give. |

## 1. Your first result

Does a thin coating stop the reflection of glass? Open a template and read the answer.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/first-result.webp" src="/docs/tutorials/first-result.mp4" aria-label="Tutorial: Your first result"><track kind="captions" src="/docs/tutorials/first-result.vtt" srclang="en" label="English" /></video>

1. Choose **File → New structure…**, then **Anti-reflection coating**, and press **Open**.
2. Read the table under **Agreement**. *Reflected* is the share of the light that comes back.
3. Drag the blue marker on the **Sweep** curve to another colour.
4. Type a **Wavelength** or an **Angle** in the bar at the top.

Blue and orange are the valleys and hills of the wave. They do not show the colour of the light.

## 2. Draw your own structure

From an empty page to a grating of titanium dioxide ridges.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/draw.webp" src="/docs/tutorials/draw.mp4" aria-label="Tutorial: Draw your own structure"><track kind="captions" src="/docs/tutorials/draw.vtt" srclang="en" label="English" /></video>

1. Choose **File → New structure…** and take **Grating** under *Empty*.
2. Drag a square on the edge of the block to change its shape, or type exact sizes under **Properties**.
3. Click a material in the library and press **Use for Block 1**.
4. Take a tool on the left, for example **Ellipse**, and drag to draw another shape.
5. Press **⌘ Z** or **Ctrl Z** to undo. **File → Save file** keeps your work.

You draw one period. The app repeats it to the left and to the right without end.

## 3. Choose the right material

What n and k mean, where the numbers come from, and how to use your own.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/materials.webp" src="/docs/tutorials/materials.mp4" aria-label="Tutorial: Choose the right material"><track kind="captions" src="/docs/tutorials/materials.vtt" srclang="en" label="English" /></video>

1. Open the **Materials** tab and click a material to see its curves.
2. Choose a second one under **Compare with**.
3. Press **Use for …** to give the material to the selected shape.
4. For a material of your own, press the plus next to **Materials** and choose fixed numbers, a formula or a table. After typing a table, press **Apply table**.

Check that your wavelength lies inside the measured range. It is printed next to the name. More in [Materials data](/docs/materials/).

## 4. Compare methods

Four methods calculate the same glass rods, and one of them disagrees.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/compare.webp" src="/docs/tutorials/compare.mp4" aria-label="Tutorial: Compare methods"><track kind="captions" src="/docs/tutorials/compare.vtt" srclang="en" label="English" /></video>

1. Read the column **Distance** in the table under **Agreement**.
2. Press **B** next to a method. The view then shows the reference on the left and this method on the right.
3. Choose **Difference** to see only the disagreement.
4. Click the name of a method and change its **Resolution** or its number of waves.

A result deserves more trust when methods that work differently agree. [How precise is a result?](/methods/precision/) shows how to estimate the error and four traps to avoid. [How each method works](/methods/) explains all of them.

## 5. Can I trust the number?

Two tests: calculate more finely, and solve a problem with a known answer.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/trust.webp" src="/docs/tutorials/trust.mp4" aria-label="Tutorial: Can I trust the number?"><track kind="captions" src="/docs/tutorials/trust.vtt" srclang="en" label="English" /></video>

1. Open **Convergence** and press **Refine every method**. The arrow at the top right of the panel makes it larger.
2. Each line is one method. A line that falls is a good sign.
3. A line that goes flat above zero has an error that more waves do not remove.
4. Open **Published** and press **Recalculate all** to repeat results from books and papers.

Where a published number does not fit, a note under the table says so. See also [How results are verified](/docs/verification/).

## 6. Find a narrow line

A thin grating is a mirror for one colour only. A sweep finds that colour.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/sweeps.webp" src="/docs/tutorials/sweeps.mp4" aria-label="Tutorial: Find a narrow line"><track kind="captions" src="/docs/tutorials/sweeps.vtt" srclang="en" label="English" /></video>

1. Open the template **Guided-mode filter**. The curve under **Sweep** shows the reflection for each colour.
2. Press the plus beside the curve to calculate a narrower range with more points.
3. Switch between **TE** and **TM** at the top. This grating is a mirror only in TE.
4. Choose another quantity, such as **Period**, from the list next to *Sweep*. Press the plus again for a closer look.
5. **File → Export sweep as CSV** saves the numbers.

In TE, the electric field points along the ridges. In TM, it swings across them.

## 7. Build a mirror from flat layers

Ten pairs of clear layers reflect 99.99 % of one colour.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/layers.webp" src="/docs/tutorials/layers.mp4" aria-label="Tutorial: Build a mirror from flat layers"><track kind="captions" src="/docs/tutorials/layers.vtt" srclang="en" label="English" /></video>

1. Open the template **Bragg mirror**.
2. Open **Depth** to see how the light fades inside the stack.
3. Under **Properties**, change **Thickness** and **Repeats**. **Quarter wave** calculates the thickness for you.
4. Open **Bands** for the range of colours that cannot pass, and **Matrices** for the calculation itself.

More pairs make the mirror stronger. They do not make its range of colours wider.

## 8. Build in 3D

One silicon disc on glass, and where it throws the light.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/build-3d.webp" src="/docs/tutorials/build-3d.mp4" aria-label="Tutorial: Build in 3D"><track kind="captions" src="/docs/tutorials/build-3d.vtt" srclang="en" label="English" /></video>

1. Choose **File → New structure…** and take **3D object**.
2. Press **3D**. Drag beside the shape to turn the picture.
3. Set **Form** to **Cylinder** and type the size. Then choose the material.
4. The sliders under *Cloud* make the light denser or thinner. The film uses *Hide below* 30 %, *Density* 20 and *Colours up to* 5.
5. Switch on **Scattered light**. The surface bulges where more light goes.

Methods still differ by a few percent here, so repeat the tests from *Can I trust the number?* before you use the result.

## 9. Look at the light

Four ways to see why a structure reflects.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/fields.webp" src="/docs/tutorials/fields.mp4" aria-label="Tutorial: Look at the light"><track kind="captions" src="/docs/tutorials/fields.vtt" srclang="en" label="English" /></video>

1. **Instant** shows the wave at one moment. **Moving wave** lets it run.
2. **Magnitude** shows only how strong the light is.
3. Take the **Probe** and point at a place to read its value.
4. Select **Light** in the Outliner and switch on **Beam** for a narrow beam instead of an endless wave.
5. In **3D**, choose **Cloud** or **Slices** and move the sliders. The film uses *Density* 18 and *Colours up to* 1.8. Press **F** for a picture without panels.

The tables always belong to the endless wave, also while the picture shows a beam.

## 10. A laser and a solar cell

Which light lives in a laser, and how much current a solar cell can give.

<video controls playsinline preload="none" width="1600" height="900" poster="/docs/tutorials/devices.webp" src="/docs/tutorials/devices.mp4" aria-label="Tutorial: A laser and a solar cell"><track kind="captions" src="/docs/tutorials/devices.vtt" srclang="en" label="English" /></video>

1. Open the example **Surface-emitting laser**, then the tab **Modes**. The search takes about ten seconds.
2. Read *Quality Q*, how long the light stays, and *Threshold gain*, how strongly the thin layer must amplify it. *Not found* means that the app's search did not end at such a value for this light.
3. Open the example **Nanowire solar cell**, then the tab **Sunlight**, and press **Calculate**.

The current counts one electron for each absorbed photon, so it is the best possible value. The pages on [the laser](/experiments/vcsel/) and [the solar cell](/experiments/solar-cell/) explain the physics.

## Where to go next

- [Use the workbench](/docs/workbench/) describes every panel and every key.
- [How each method works](/methods/) has a page for each of the 17 methods, with a film, the derivation and a case where it fails.
- [Choose an experiment](/docs/choose/) leads to finished examples with their physics.
