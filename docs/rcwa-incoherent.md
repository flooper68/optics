# Incoherent periodic-layer experiment

> These notes describe the earlier editors in `src/components/RCWA*`. The experiment pages now embed the
> workbench (`src/components/WorkbenchEmbed.astro`), and no page shows the editors below.

Page: `/experiments/rcwa-incoherent/`.

## Sources inspected

- The 1D RCWA solver (`src/lib/rcwa.ts`) and its numerical references.
- Ciompa, *Modeling of passive and active optical periodic structures* (2018),
  chapter 4, especially equations 4.25 and sections 4.3.3–4.5. The PDF is at
  https://flooper.me/research/ciompa-2018-optical-periodic-structures-thesis.pdf.
- Postava et al., *Incoherent phenomena in anisotropic periodic structures:
  from modeling to experimental demonstration*, Optics Express 32, 27822–27834
  (2024), https://doi.org/10.1364/OE.499025. The full text was read.
  Symmetric-order discussion and Fig. 6 motivated the equal-kz covariance option.
- SciApp, commit `4399b0818df2fb29a5633205a3acee9b7f24470a`:
  https://github.com/flooper68/SciApp/tree/4399b0818df2fb29a5633205a3acee9b7f24470a/python .
  Read `funkce.py`, CCL specimen notebooks, `Diplomka-model.ipynb` and
  `TestConvergenceStredovani.ipynb`.
- The author's private calculation repository (NanoEM and the notebooks for the 2024
  paper): `incoherent.ipynb`, `thickness_avg.ipynb` and `my_lib.py`. Its source is not
  public.

## Material data

The page uses exact dispersion spectra, not constant-index lossless approximations. All seven original TSV-formatted `.csv` files were
copied byte-for-byte into `public/research/rcwa-materials/`. Each has 1,088 samples
from 193 to 1700 nm. SHA-256 hashes and numerical rows are in
`src/lib/rcwa-material-data.json`. UI and numerical tests preserve all knots.

`ANGSTROMS / 10` gives wavelength in nm. `E1` and `E2` are permittivity components;
never treat them as n/k or square them. Python's `E1 - i E2` becomes `E1 + i E2`
for the browser's exp(-i omega t) convention. Between knots the browser uses
linear interpolation. It does not extrapolate. The control range is 400–1700 nm.

`CCL_grid_lak.csv` includes negative E2 in 25 samples of that range. Raw files are
preserved, but the passive solver reports these samples as unsupported rather
than clipping or altering the fitted data. The original CCL substrate is real
throughout this range; its zero absorption is a property of the source data.
Later fits remain individually named choices. No newer fit silently replaces
an older one. Thick-layer choices are restricted to the transparent substrate
spectra and air; complex spectra are supported in the thin layers.

## Model scope

Default specimen: period 10^6/740 nm, relief 530 nm, fill .5, substrate 50 µm,
incidence 6 degrees, air on both exterior sides, original CCL substrate spectrum
in both polymer regions. Presets also offer 840 and 948 lines/mm. Default Fourier
truncation is 11 orders for responsiveness; 31 are available for comparison.

The optional relief coating follows the three-slice notebook geometry, with the
selected original coating dispersion. It is an exploratory combination, not a
claim that this is the aluminium spectrum or a fitted experimental sample.
The thesis's metal example uses a constant complex aluminium index; no tabulated
aluminium data were found in the inspected example. This implementation does not
invent an aluminium spectrum or rename a polymer spectrum as aluminium.

The solver is scalar, isotropic, nonmagnetic TE/TM at incidence perpendicular to
the grooves. Thin subsystems use complex Fourier matrices and stable scattering
doubling. Thick-layer transport uses only propagating channels. At equal kz the
default covariance projection preserves order correlations; toggling it off uses
the original decorrelated-order construction. No arbitrary-angle polarization
mixing, full Mueller matrix, active layers or absorbing thick-layer transport is
claimed. Gaussian thickness averaging is a finite deterministic quadrature, not
a calibrated temporal coherence length. A = 1-R-T is an inferred flux deficit,
not an independent energy-conservation measurement.

## Verification

`bun test src/lib/rcwa-incoherent.test.js` checks original Python reference
fixtures, source knots, Fresnel/Airy limits, zero-spread averaging, absorption,
lossless conservation, symmetric orders, geometry validation and data limits.

The generator `scripts/rcwa-incoherent-reference.py` runs the original SciApp
function bodies, with NumPy's legacy `cfloat` dtype alias restored. Eight cases
cover coherent and incoherent per-order powers, TE/TM, absorbing thin coatings,
oblique incidence and both substrate orientations. Two extra normal-incidence
TE cases use the unmodified body of the private 2024 code's
`prop_trans_symetric_orders` with its Numba decorator removed.

The legacy symmetric projection's index mapping does not correctly select the
second (TM) polarization block. Its TM output is therefore not used as a claimed
reference. Browser TE/TM share the same scalar covariance implementation;
normal-incidence TM has energy and symmetry checks. This limitation must not be hidden by relaxing tolerances.


## 3D structure inspector

`thinLayerSpecs` in
`src/lib/rcwa-incoherent-structure.ts` supplies the same layer slices to both the
numerical solver and the 3D view. The inspector describes physical depth ranges,
material-region widths, permittivity, n/k, and the source spectrum. Editing a
material is bound to the existing experiment control; region selection is local
view state and does not restart the solver.

The Three.js scene displays five centered periods and supports picking, orbit,
zoom, camera buttons, layer explosion, selection isolation and exterior media.
Physical scale shares one scale on all axes. Detail mode clamps the thick layer
height to at most 1.5 periods and thin slices to at least 0.1 period, with the
resulting factor reported in the inspector. Exploded gaps are not part of the
computed stack. The source coating geometry has no sidewall coating.

Four structure tests cover coating slices, exact physical depth ordering, capping
placement, empty slices, fill endpoints, and separation of physical metadata from
visual scaling. Original numerical reference tests remain unchanged and pass.
Renderer effects release GPU resources, observers and listeners on unmount;
WebGL loss leaves the accessible region list and optical properties available.


### Full-width scene and material popup

The scene spans the panel width. Clicking a mesh or a region button opens a
nonmodal floating material dialog over the canvas; close it with ×, the toggle,
or Escape. The dialog includes the source-based material description and all
1,088 original spectral knots over 193–1700 nm, switchable between n/k and
real/imaginary permittivity. Each component has its own vertical scale. Hovering
the graph reads interpolated epsilon and derived n/k without changing solver
settings. Negative fitted imaginary values remain visible in this source view;
the solver's existing passive-material restrictions are unchanged.

Mouse hover raycasts the same visible meshes as selection, highlights every
repetition of the hovered region, shows its name, and uses a pointer cursor.
Empty space uses grab, active camera gestures use grabbing, and leaving the
canvas clears the transient highlight. Hover does not change the selected
material or trigger a solve. Region-list buttons also have hover/focus styling.
An introduction explains the physical question, initial specimen, three models,
R/T/A, diffraction orders, plot meanings, and a suggested first experiment.


### Unified solver workspace and thesis guide

Physical editing, the layer navigator, illumination, presets and numerical
settings now live in one full-width 3D editor. The left navigator and the scene
share a region selection. The right inspector offers contextual Edit part and
Material & spectrum views. Each part explains what it is, why it appears in the
model, and what changing it affects. The incident-light arrow is selectable.
The camera accounts for open desktop panels when framing the scene.

All dimensions have sliders and bounded exact numeric entry. Coating dimensions
remain linked to the original three-slice geometry. Undo/redo records coherent
model snapshots, groups continuous edits of one property, and restores linked
constraints together. Reset and presets are undoable. No arbitrary layer types
or reorder operations beyond the solver's supported geometry are implied.

Below the editor are numerical results and display/export controls only; the
separate structure slider column, duplicate material inspector and external
stack list were removed. Wavelength sweep settings are part of the editor's
Calculation settings. Changing a result's plotted quantity does not edit the
physical model.

The visible introduction identifies the page as an interactive presentation of
Přemysl Ciompa's 2018 master's thesis at VŠB, supervised by Kamil Postava, and
explains the research question for a reader without prior context. It identifies
chapter 4 as the focus, and the later co-authored 2024 article as the source of
the symmetric-order addition. `src/data/rcwa-thesis-guide.ts` centralizes verified
PDF-page links beside the relevant controls and results. PDF pages 50, 55, 56,
57, 60, 62, 64 correspond to printed pages 44, 49, 50, 51, 54, 56, 58.
