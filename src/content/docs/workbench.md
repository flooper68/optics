---
title: Use the workbench
description: Draw a structure, choose its materials and compare up to eight methods on it.
---

The [workbench](/workbench/) is an editor for optical structures. You draw a cross-section, and several methods calculate the same structure side by side. Everything runs in your browser. The [experiment pages](/docs/choose/) contain the same editor, with examples for their topic.

![The workbench: methods and materials on the left, the field in the middle, the outliner and properties on the right, the sweep and the results below](/docs/workbench.webp)

## Start

1. Choose **File → New structure**. Take a blank grating, 2D pattern or single object, or open an example that was checked against a published result.
2. Draw with the block, ellipse, sine and layer tools. Drag a part to move it, or type exact sizes under **Properties**.
3. Set the wavelength, angle and polarization in the bar at the top.
4. Add methods with **+** in the **Methods** panel. You can run eight at once.
5. Read how far they are apart in the **Agreement** tab.

Results update as you edit. If that is too slow, turn off **Calculate as I edit** and press **Calculate**.

## The panels

| Panel | What it does |
| --- | --- |
| Tools | Select, draw, turn the light, probe the field, pan and zoom. |
| Methods | The methods in use. **A** is the reference that the others are measured against. **B** is the one shown next to it. |
| Materials | The materials in this structure, and a library of measured ones. |
| View | The structure, the field at one instant, its magnitude, the difference between A and B, or everything in 3D. |
| Outliner | Every part of the structure, from the light to the substrate. |
| Properties | The settings of whatever you selected: a shape, a layer, a material or a method. |
| Sweep | One curve per method over wavelength, angle, period, thickness or width. The playhead moves the whole editor. |
| Results | The tabs described below. |

The three tabs at the top change the layout. **Design** is for drawing, **Compare** shows the field of every method next to each other, and **Materials** plots n and k, the permittivity, the charges that the light moves, or a Kramers–Kronig check.

## Look at the picture alone

Press **Focus** above the view, or the F key. All panels disappear. One bar stays, with the kind of picture, the sweep and the way back. Press F or Esc to bring the panels back.

## See it in 3D

**3D** shows the structure and a field in space. Drag to turn it, and scroll to move closer. Inside a page, hold Ctrl or ⌘ while you scroll.

- Choose what to show: the electric or magnetic field, one of their components, the energy flow, the stored energy or the absorption.
- **Cloud** fills the space with the field. **Slices** cuts it at x, y and z. Point at a slice to read the value.
- Arrows show the directions of the diffraction orders. Point at one to read how much light it carries.
- **Average over thicknesses** shows the mean field while the thickness of one layer varies.

The 3D field always comes from one method: the Fourier modal method with Li's rules, or the aperiodic Fourier method for single objects. Stored energy has no simple definition where a material absorbs, so those places stay empty.

## Light it with a beam

Select the light and switch on **Beam**. The pictures then show a beam of finite width, in 2D and in 3D. Tables and curves stay those of the plane wave in its middle. Patterns in x and y have no beam, but they can have circular light.

**Moving wave** lets the picture at one instant run through one period after another.

## Compare two methods

Press **A** next to one method and **B** next to another. The view is split between them, and you can drag the divider. Where the two pictures meet without a step, the fields agree.

Slow methods, such as FDTD, wait until you press **Run**. A method that cannot take the structure says why.

## The results

| Tab | What it shows |
| --- | --- |
| Agreement | Reflected and transmitted power for each method, and its distance from A. |
| Orders | How much light goes into each diffraction order, as a table or as a map. For a single object this tab is **Directions**. |
| Convergence | The error as every method is refined step by step. |
| Depth | For flat layers: the field through the stack, and the power absorbed in each layer. |
| Matrices | For flat layers: the transfer or scattering matrix of every boundary and layer, and their product. |
| Bands | The photonic bands of a 2D pattern, or the reflection bands of repeated flat layers. |
| Coherence | The result with and without interference inside one thick layer, and averaged over its thickness. Also per order, and pass by pass. |
| Published | Printed results from the literature, recalculated in your browser. |

**Distance** is the largest difference over every quantity both methods report. For a single object it is the relative difference in scattering.

Methods can agree and still be wrong if they share an approximation. Use the Convergence tab, and compare methods that work differently. [How each method works](/docs/workbench-methods/) shows how they differ.

## Find a narrow line

A sweep can step over a sharp resonance. Move the playhead near it and press **+** in the plot. The range becomes five times narrower with up to 201 points. **−** widens it again.

## Repeated layers

Select a layer and open **Repeats** under **Properties**. **Repeat with the next layer** makes a pair out of two layers. Then set the number of repeats, up to 100 layers in all. **Edit all copies together** applies a change of one layer to all its copies.

## Keyboard

On Windows and Linux, use Ctrl instead of ⌘.

| Key | Action |
| --- | --- |
| V, R, E, S, L | Select, block, ellipse, sine, layer |
| I, P, H, Z | Light, probe, pan, zoom |
| 1, 2, 3, 4, 5 | Structure, instant, magnitude, difference, 3D |
| F | Focus view |
| 0, +, − | Fit, zoom in, zoom out |
| Space | Play or pause the sweep |
| ⌘Z, ⇧⌘Z | Undo, redo |
| ⌘D, ⌫ | Duplicate, delete |
| ⌘O, ⌘S | Open a file, save a file |
| ⌘↩ | Calculate now |

Hold Shift while you drag for steps of 1 nm, or 0.1° for the light.

## Save your work

The workbench keeps your last structure in this browser and opens it next time. **File → Save file** writes a JSON file with the structure, its materials and the methods, and **File → Open file** reads it back. **File → Export sweep as CSV** writes the curves. The editors on the experiment pages use the same files. See [Save, share and import](/docs/documents/).
