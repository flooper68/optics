# Scientific solver UX and writing conventions

> These notes describe the earlier editors in `src/components/optics/` and `src/components/RCWA*`. The experiment pages now embed the
> workbench (`src/components/WorkbenchEmbed.astro`), and no page shows the editors below.

Interaction, results and writing rules shared by the experiment pages. Follow them when
you change a page or add one.

## Page sequence

1. A scientific introduction identifying the model, research question, author,
   source work, scope, and assumptions. Assume the reader has not read the thesis.
   Distinguish thesis material from later papers and browser extensions. Link
   the relevant chapter/section at the point of use and retain full references.
2. One structure editor: reference configurations, undo/redo, illumination,
   numerical settings, full-width 3D geometry, docked layer navigator and
   contextual inspector. Unit-cell diagrams are structure views in this editor.
3. Results in a consistent order: default 3D field volume, power summary,
   spectral response, diffraction orders, optional additional field diagnostics.
   In `ExperimentWorkspace` these are tabs in one results panel with the solver status in its tab bar. Each page opens on its most characteristic view: angle response for a single interface,
   the parameter sweep for films, stacks, mirrors and cavities, and the matrices
   for matrix methods. The field volume stays the first tab.
   Examples defined at normal incidence open at an oblique angle (45° for a
   single interface, 30° for films, stacks and mirrors, 20° for cavities so the
   resonance stays in the default scan). Handoff buttons are not shown in results. Detail views that
   need space, such as material dispersion, open in a dialog from the inspector.
4. Formulation, normalization, numerical validation, source code, and references.

## Shared editor consistency

Simple interfaces and planar stacks use the same 3D editor as the gratings. Keep a genuine perspective scene, shared selection,
layer navigator, contextual inspector and camera controls. Front/Top are camera
views within that editor; a schematic-only fixture is not the intended default.
Render a uniform layer as one continuous slab, with no artificial grating cells.
Reflow panels on narrow screens while retaining a visible, usable 3D scene.

## Editor interaction

- Scene, unit-cell view, and layer navigator share one selection and one physical
  model state. Selecting a region reveals its role, parameter dependence, geometry
  controls, material properties and source references.
- Give selectable geometry a hover highlight and pointer cursor. Empty space uses
  grab; camera dragging uses grabbing. A camera drag must not select a region.
- Keep material spectra and explanations in the inspector. Use bounded numerical
  entry as well as sliders. Explain linked geometry, such as shared coating slices.
- Editor layout (`ExperimentWorkspace`): a compact tool surface with 36 px controls
  (44 px on touch). The header holds the title, 3D status, example selector and
  an experiment-file icon button that opens an import/export dialog inside the
  editor. Power-fraction charts use a fixed 0–1 axis. An icon rail on the editor's left edge opens one full-height left
  dock at a time (layers, light, calculation settings, view options); panels
  have no titles, the rail tooltips name them. The selected-region inspector
  floats over the top-right of the scene without resizing it and is opened by
  selecting a region. Pages open with nothing selected and no panel open;
  closing the inspector clears the selection. A floating toolbar at the scene's bottom-left holds undo,
  redo, reset and reset view. The header centres the example selector and file
  button, with status on the right. The layer stack is a compact, left-aligned list.
  Slider drags update the display immediately and commit to the document after
  a short pause or on release; heavy results render from a deferred document.
  On narrow screens the dock and inspector stack below the scene.
- Docks must leave the structure inspectable. Frame the camera beside the
  left dock; the floating inspector does not change the camera frame. Avoid overlapping editor panels on mobile.
- Align related buttons, selects and numeric inputs, with consistent control
  heights and intentional wrapping. Keep reset and undo/redo accessible.
- Write mathematics in prose, captions and inspectors as LaTeX (`Tex` inline or
  display, `MathEquation` in Astro). Form labels, select options and SVG chart
  text stay plain Unicode. Display equations must fit a 375 px viewport; split
  them with `aligned` instead of relying on horizontal scrolling.
- Accompanying articles open with a lecture section that explains the
  experiment and its physics. It includes a collapsed
  `<details class="ui-disclosure optics-derivation">` titled "Derivation from
  Maxwell's equations" (Kramers–Kronig: "from causality and linear response").
  The derivation starts from the same Maxwell and Helmholtz displays as the
  interface page, uses the solver's sign and admittance conventions, and states
  only results checked numerically against the solver.
- Do not scatter structure controls through the results. Explicitly requested
  polarization shortcuts in field views may update the same canonical illumination
  state; they must invalidate every affected result and update the main editor.

## Results and derived quantities

- The computed 3D volume is available on all solver pages, including 1D. On the
  interface and layered pages it is a result tab rather than the opening view (see above).
  Choose automatic grid resolution with layer thickness in mind, retain a manual
  override, and report unresolved thin layers rather than implying zero response.
  Do not leave a legacy planar or unit-cell view as the primary output.
- Preserve the actual dimensional symmetry. A 1D volume is uniform along the
  grooves; never invent transverse structure to make the image more impressive.
- Reconstruct the quantities from solved fields. Keep electric/magnetic squared
  magnitudes, Poynting flux, normal flux, energy density and absorbed-power density
  distinct. Label formulas, units and reference normalization. A field-magnitude
  image must not be described as energy density or normal power flux.
- Show incident and propagating reflected/transmitted diffraction directions.
  Label order indices and powers; evanescent orders are not propagating rays.
  State when arrow origins/lengths are schematic or beam powers refer to a
  central-angle plane wave. Local Poynting arrows must use calculated vectors.
- In incoherent or averaged models, average quadratic quantities after solving
  each realization; do not square an averaged complex amplitude. Identify the
  field ensemble explicitly. Finite thickness averaging is not automatically
  the exact complete-decoherence limit.
- Stored energy in transparent dispersive media requires the appropriate
  dispersion derivative. Complex permittivity alone does not uniquely determine
  stored energy in an absorbing medium. Mark unsupported values rather than
  inventing a proxy or silently treating omitted values as physical zero.
- Keep field-display options and order maps consistent. Use one-dimensional order
  strips or two-dimensional grids as appropriate; retain the same observable
  definitions, selection behavior and detailed readouts.
- Phase-resolved slices and other secondary diagnostics remain available, but
  unit-cell geometry belongs in the editor. No time-domain pulse simulation is
  implied by advancing a monochromatic phase.

## Scientific voice and attribution

Use precise headings such as “Power summary,” “Spectral response,” “Diffraction
orders,” and “Parameter dependence.” Avoid sales language and teaser headings.
Occasional dry humor may remain, but cannot obscure a scientific statement.
Preserve article titles, authors and uncertainty. Cite exact thesis PDF sections
where verified; never imply a new browser feature appeared in the original work.

Use the material data actually assumed by the solver. If indices are constant,
show a constant-index model and say so. Do not label an ideal dielectric with a
measured material identity. Preserve source spectral knots, units and sign
conventions. Link the original data and identify interpolation and invalid fits.

## Verification

Check analytical limits and established numerical references for new derived
quantities. In particular, verify incident-wave normalization, Poynting directions,
Fresnel fluxes, component sums, coherent/averaged limits and absorbing-material
restrictions. Energy conservation alone is not a Fourier convergence test.

Inspect the rendered layout and interactions at desktop and mobile widths. Check
selection, hover, unit-cell navigation, undo/redo, polarization synchronization,
default volume visibility, order arrows, display quantities and exports. Keep
expensive reconstruction in cancellable workers, release GPU resources on
navigation, and retain numerical/editor access when WebGL is unavailable.

Implementation references: `RCWACoherentEditor.tsx`,
`RCWAIncoherent3DView.tsx`, `RCWAUnitCell.tsx`, `RCWADerivedVolumeView.tsx`,
`RCWAOrderMap.tsx`, and the corresponding `src/lib/rcwa-*` modules.
