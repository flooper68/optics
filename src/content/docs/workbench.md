---
title: Use the workbench
description: Draw a structure, choose its materials and compare up to eight methods on it.
---

The [workbench](/workbench/) is an editor for optical structures. You draw a cross-section or build a 3D shape, and several methods calculate the same structure side by side. Everything runs in your browser. The [experiment pages](/docs/choose/) contain the same editor, with examples for their topic. Ten short [video tutorials](/docs/tutorials/) show the same steps in the app.

The workbench fills the whole window. **Home**, at the top left, leads back to the landing page, and your structure stays in this browser. The **Help** menu opens this guide and a page on [methods, conventions and checks](/workbench/about/).

![The workbench: methods and materials on the left, the field in the middle, the outliner and properties on the right, the sweep and the results below](/docs/workbench.webp)

## Start

1. Choose **File → New structure**. Start with an empty structure, a template or an example. The 20 templates are common devices to change as you like, such as a Bragg mirror, a grating coupler, a metasurface or a micropillar. Most examples were checked against a published result; templates were not.
2. Draw with the block, ellipse, sine and layer tools. Drag a part to move it, or type exact sizes under **Properties**.
3. Set the wavelength, angle and polarization in the bar at the top.
4. Add methods with **+** in the **Methods** panel. You can run eight at once.
5. Read how far they are apart in the **Agreement** tab.

Results update as you edit. If that is too slow, turn off **Calculate as I edit** and press **Calculate**.

There are four kinds of structure:

| Kind | What it is |
| --- | --- |
| Grating | Lines that repeat along x and never end along y. |
| 3D pattern | Shapes that repeat along x and y, such as posts, holes or pyramids. |
| Long object | One or a few objects that never end along y, such as a wire. |
| 3D object | One or a few objects with a size in all three directions, such as a sphere or a disc on glass. |

## The panels

| Panel | What it does |
| --- | --- |
| Tools | Select, draw, turn the light, probe the field, pan and zoom. |
| Methods | The methods in use. **A** is the reference that the others are measured against. **B** is the one shown next to it. |
| Materials | The materials in this structure, and a library of measured ones. |
| View | The structure, the field at one instant, its magnitude, the difference between A and B, or everything in 3D. |
| Outliner | Every part of the structure, from the light to the substrate. |
| Properties | The settings of whatever you selected: a shape, a layer, a material or a method. |
| Sweep | One curve per method over wavelength, angles, period, thickness or the sizes of a shape. The playhead moves the whole editor. |
| Results | The tabs described below. |

The three tabs at the top change the layout. **Design** is for drawing, **Compare** shows the field of every method next to each other, and **Materials** plots n and k, the permittivity, the charges that the light moves, or a Kramers–Kronig check.

## Look at the picture alone

Press **Focus** above the view, or the F key. All panels disappear. One bar stays, with the kind of picture, the sweep, the main result and the way back. Choose **Show all panels**, or press F or Esc, to bring the panels back.

The editors on the experiment pages start this way. Their bar also lists the examples of the page.

## See it in 3D

**3D** shows the structure and a field in space. Drag to turn it, and scroll to move closer. Inside a page, hold Ctrl or ⌘ while you scroll.

- Choose what to show: the electric or magnetic field, one of their components, the energy flow, the stored energy or the absorption.
- **Cloud** fills the space with the field. **Slices** cuts it at x, y and z. Point at a slice to read the value.
- Arrows show the directions of the diffraction orders. Point at one to read how much light it carries.
- **Average over thicknesses** shows the mean field while the thickness of one layer varies.

In 3D patterns and 3D objects, **Field from** chooses the method that fills the space. Each one shows the field it calculated itself. For gratings the field comes from the Fourier modal method with Li's rules, and for long objects from the aperiodic Fourier method. Stored energy has no simple definition where a material absorbs, so those places stay empty.

## Build in 3D

![A silicon disc on glass in the 3D view, with the handles that change its size](/docs/workbench-3d.webp)

You can edit 3D patterns and 3D objects directly in the 3D view.

- **Add** places a block, cylinder, sphere, cone, pyramid, hexagon, triangle or dome. Or pick the block or ellipse tool and click where the shape should stand.
- Drag a shape to move it over the floor. Its arrow lifts it.
- Drag a dot to pull that side. The dot beside the shape turns it.
- The arrow keys move the chosen shape. Page Up and Page Down lift and lower it.
- Drag beside the shapes to turn the view.

Exact sizes are under **Properties**: position, width and depth at both ends, height, distance from the bottom of the layer, and rotation. **Form** changes one shape into another.

A 3D object sits in a window. The window grows when a shape comes near its edge. In a 3D pattern, a shape may cross the edge of the cell and comes back on the other side. Several Fourier methods cannot take shapes that overlap a neighbour, and say so.

For a 3D object, **Scattered light** draws a surface around it. The further the surface is from the middle, the more light goes that way.

## Light it with a beam

Select the light and switch on **Beam**. The pictures then show a beam of finite width, in 2D and in 3D. Tables and curves stay those of the plane wave in its middle. 3D patterns and 3D objects have no beam, but they can have circular light.

With circular light on a 3D pattern, the results also show how much of the light passes with its handedness changed. The curves have the same quantity. [A Flat Lens of Tiny Fins](/experiments/flat-lens/) uses it.

**Moving wave** lets the picture at one instant run through one period after another.

## Fields that change in time

Some structures do not wait for steady light. A switch closes, a magnet turns or a coil glides over metal, and the fields in and around the structure change from moment to moment. Choose **File → New structure**, and then one under **Fields in time**.

There are five of them: a capacitor in a loop of wire, the same plates on straight wires in a round metal can, turning magnets above a metal plate, a turning magnet beside a metal ball, and a coil above a plate with a slot. The editor keeps its bars and panels, but some of them hold other things:

- **Outliner** lists the parts and the time: the source, the plates and the wires, the magnet and the metal, or the coil, the slot and the plate. Choose one to change its sizes under Properties.
- **Methods** holds the ways to calculate the structure. For the loop: waves in time, the state at rest, and the formula of the simple circuit. For the magnets: fields in steps, currents alone, and for the ball the exact solution. For the coil: fields on a grid, and cells in the slot alone. Some of them give only numbers and no picture.
- **Grid** sets the size of the cells. Beside each choice stands the number of cells and the time that it needs in your browser. Start with the draft.
- **Calculate** starts the solver. The picture and the curves grow while it works.
- **Time**, below the view, plays the result. Drag the playhead, or press Space. For the coil it is called **Scan** and shows the place of the coil instead of the time.
- **Results** compares the methods, adds up the energy where there is one to add, and tells how the calculation was made.

In the view, choose a field: electric or magnetic, or the current for the magnets and the coil. Drag the picture to turn it, and move the slider beside **Cut** to look inside. The arrows show the direction of the field on the cut.

The finest grids take minutes, or for a long scan more than an hour, in a browser, so the pages of this site load stored results for them.

## Rooms on a hot day

The workbench can also calculate how warm a room gets. Choose **File → New structure**, and then **Rooms**. Two rooms open side by side.

- **Rooms of ISO 13791** lists the eighteen rooms of this standard. Choose one to put it in the place of the selected room.
- **Properties** change the ceiling, the window and its blind, the fresh air by day and at night, the weather, the outer wall, and the size of the room.
- **One day**, below the view, plays the day. Drag the playhead, or press Space.
- **Rooms compared** shows the highest, the average and the lowest temperature, and how much heat the ceiling and the floor take in.
- **All eighteen** calculates every room of the standard and shows how far each result is from the published value.

Every change is solved again at once. The colours show temperatures: of the air, of the inner side of each wall, and of the layers in the cut walls. The page [A Room in a Heat Wave](/experiments/heat-wave/) explains the method, its checks and its limits.

## Compare two methods

Press **A** next to one method and **B** next to another. The view is split between them, and you can drag the divider. Where the two pictures meet without a step, the fields agree.

Slow methods, such as FDTD, wait until you press **Run**. A method that cannot take the structure says why.

## The results

| Tab | What it shows |
| --- | --- |
| Agreement | Reflected and transmitted power for each method, and its distance from A. |
| Answer | One result with its error. You say how exact it must be, and the solver picks the methods. |
| Orders | How much light goes into each diffraction order, as a table or as a map. For objects this tab is **Directions**. |
| Measurement | What an instrument would read: the light that a lens catches, the polarization of an order, the two angles of ellipsometry, or the picture on a camera. Not for single objects. |
| Fit | The sizes and indices that explain measured readings best, with their errors. |
| Convergence | The error as every method is refined step by step. |
| Depth | For flat layers: the field through the stack, and the power absorbed in each layer. |
| Matrices | For flat layers: the transfer or scattering matrix of every boundary and layer, and their product. |
| Bands | The photonic bands of a 3D pattern, or the reflection bands of repeated flat layers. |
| Modes | Resonances of flat layers and round lasers, with the gain they need. |
| Sunlight | The current of a solar cell under standard sunlight. |
| Coherence | The result with and without interference inside one thick layer, and averaged over its thickness. Also per order, and pass by pass. |
| Published | Printed results from the literature, recalculated in your browser. |

**Distance** is the largest difference over every quantity both methods report. For objects, scattering, absorption and extinction are each compared with their own value, or with 1 % of the extinction if they are smaller than that. So a small absorption that is wrong shows up as a very large distance.

### The Answer tab

Use it when you do not know which method to trust. Choose the largest error you accept and the time you allow, then press **Find the answer**.

1. The solver picks methods that suit the structure, for example the coordinate method for smooth slopes.
2. It calculates with finer and finer settings until the last three results agree. All settings get finer together. A step counts only if the calculation really became larger.
3. A second method that works in a different way does the same. Two Fourier methods cannot confirm each other.

The sentence above the table says how sure the result is:

- **Confirmed:** both methods settled, and they agree.
- **Nothing to refine:** the method is exact for this structure, as for flat layers or one sphere.
- **No second method confirmed it:** one method settled alone. An error that this method makes at every setting would not show.
- **Not settled:** the numbers still move, or two methods disagree. The sentence says whether more time, a smaller error or a larger error can help.

The error is twice the largest difference that the solver saw. For repeating structures it counts in shares of the incoming light, so 1 % means 0.01 and not a hundredth of the result. If the substrate absorbs, it states only the reflected light. **Use these methods in the editor** opens the result with both methods and their final settings.

### The Fit tab

Use it when you have readings from an instrument and want to know the structure behind them.

1. Draw the structure as you expect it to be, and make a method that suits it the reference (**A**).
2. Paste a table, or open a CSV or text file. Each row holds a wavelength or an angle first, then the readings.
3. Tick what the fit may change: thicknesses, widths, the period, the angle, or the index of a material with one fixed value. Set the range to search.
4. Check the noise, which is how much one reading scatters. Press **Fit the structure**.

The first line may name the columns:

| Name | Reading |
| --- | --- |
| `wavelength (nm)`, `wavelength (µm)`, `energy (eV)`, `wavenumber (cm-1)`, `angle` | The first column. |
| `R`, `T`, `A` | Shares of the light, or percent, in the polarization of the light source. All orders together. |
| `R0`, `T0` | Only the light that leaves like from a mirror, or goes straight through. Many instruments read this. |
| `Rp`, `Rs`, `Tp`, `Ts` | The same for p light and for s light. |
| `psi`, `delta` | The angles of [ellipsometry](/measurements/ellipsometry/) in degrees. |
| `scattering`, `absorption`, `extinction` | Cross sections, only for single objects. |

The fit first looks at places spread over the whole range, then improves the best ones. A narrow range makes it faster and safer. It tells you:

- **whether noise explains the rest.** If the readings miss the model by more, the errors are widened. If neighbours miss in the same direction, something is missing in the model;
- **whether another place fits nearly as well**, which happens often with thick films and few readings;
- **which values cannot be told apart**, because they change the readings in the same way.

The stated errors come from the noise. They do not include what the model leaves out, such as roughness or a wrong index of the substrate. Tables hold up to 400 rows, and up to six values can change together.

### The Measurement tab

It has four views. They use the results of the reference method. Only **Average over** in the Polarization view always calculates with Fourier waves.

- **Collected light** shows the share that a lens catches. Set the side, the numerical aperture (**NA**) and the axis of the cone, or click one order to read it alone. In a sweep over the wavelength you can add the bandwidth of a spectrometer. **Noise** draws readings with random numbers, which are marked as made up.
- **Polarization** calculates the structure for p light and for s light. From these two it shows how any light leaves in the chosen order, with the amplitudes and the Mueller matrix. **Average over** a thick layer mixes light that no longer interferes, over a spread of thicknesses or completely. **Polarimeter** measures the result with plates and polarizers, whose faults and noise you choose, and works back to the matrix.
- **Ψ and Δ** shows the angles of [ellipsometry](/measurements/ellipsometry/) for the light that leaves like from a mirror. It warns you when the structure turns p light into s light.
- **Camera** shows the picture of the pattern behind a lens, and what the pixels read. The orders that the lens catches interfere in the picture, so NA sets the blur. The light is one plane wave and the lens has no errors.

The settings are saved with the structure. They never change the calculation itself. The pages about [measurements](/measurements/) explain each step.

Methods can agree and still be wrong if they share an approximation. Use the Convergence tab, and compare methods that work differently. [How each method works](/methods/) shows how they differ, and [How precise is a result?](/methods/precision/) how to estimate the error.

## Lasers and solar cells

Two panels answer questions about a whole device.

**Modes** finds light that stays in a structure without any light from outside. It works on flat layers, straight up and down, and on 3D objects made of upright round cylinders on one axis, such as a surface-emitting laser. Set a range of wavelengths and the material that gives gain. For each mode you get its wavelength, its quality, how long the light lives, and the gain at which it no longer decays. Click a mode to see its field. Open the example *Surface-emitting laser* to start.

**Sunlight** gives the current of a solar cell, if every absorbed photon makes one electron. It works on gratings, flat layers and 3D patterns with a material that absorbs. Choose the wavelength range and one of two standard spectra, whole sky or sun only, and select **Calculate**. The reference method does the work. Open the example *Nanowire solar cell* to start.

## Find a narrow line

A sweep can step over a sharp resonance. Move the playhead near it and press **+** in the plot. The range becomes five times narrower with up to 201 points. **−** widens it again.

## Repeated layers

Select a layer and open **Repeats** under **Properties**. **Repeat with the next layer** makes a pair out of two layers. Then set the number of repeats, up to 300 layers in all. **Edit all copies together** applies a change of one layer to all its copies.

## Keyboard

On Windows and Linux, use Ctrl instead of ⌘.

| Key | Action |
| --- | --- |
| V, R, E, S, L | Select, block, ellipse, sine, layer |
| I, P, H, Z | Light, probe, pan, zoom |
| 1, 2, 3, 4, 5 | Structure, instant, magnitude, difference, 3D |
| Arrows, Page Up, Page Down | In the 3D view, move the chosen shape |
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
