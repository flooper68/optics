# Coherent diffraction workspaces

> These notes describe the earlier editors in `src/components/RCWA*`. The experiment pages now embed the
> workbench (`src/components/WorkbenchEmbed.astro`), and no page shows the editors below.

The 1D (`/experiments/rcwa/`) and 2D (`/experiments/rcwa-2d/`) applications use the
same editor conventions as the incoherent-layer page: a full-width geometry
scene, a floating layer navigator and contextual inspector, illumination and
calculation panels, undo/redo, and results below the editor. The numerical
solvers and their material assumptions are unchanged.

## Preserved capabilities

- 1D: TE/TM, every existing preset, Gaussian angular-spectrum illumination,
  radius and angular quadrature, transverse E_y/H_y reconstruction, optical
  phase animation, diffraction-order powers, wavelength sweeps and CSV export.
  Beam power diagnostics still refer to the central-angle plane wave.
- 2D: independent x/y periods and fill fractions, polar/azimuthal incidence,
  s/p/diagonal/circular states, Fourier resolution, vector x–y field plots,
  order maps, full 3D slice/volume reconstruction, phase animation and CSV.
- Parameters and numerical sampling are edited in the workspace. Result
  controls change only the visualization; spectrum clicks no longer change
  the physical illumination wavelength.

## Material and attribution boundaries

Both solvers retain constant real refractive indices. The inspector identifies
these as ideal nondispersive dielectric models and shows flat n/k curves, not
measured dispersion. The original dispersive datasets remain available in the
incoherent-layer application. No absorbing or dispersive 2D solver is claimed.

The visible introductions identify the thesis, author, institution, year and
supervisor. Links to verified thesis PDF pages 39 (§3.1, printed p. 33), 44
(§3.3, p. 38), 47 (Fourier convergence, p. 41), and 49 (diffraction efficiencies,
p. 43) appear beside relevant controls and explanations. The 2D formulation
and both pages' added visualization features are identified as browser
extensions, not examples reproduced from the thesis. The original citations
and complete co-authored paper attribution remain available.

## Shared implementation

`RCWACoherentEditor.tsx` serves both coherent pages. `rcwa-coherent-structure.ts`
creates the physical region metadata; the common geometry renderer supports
both uniform grooves and three-by-three rectangular lattices. The 2D gap is
partitioned into non-overlapping rectangles, including zero/unity fill limits.
The renderer keeps physical aspect ratios and updates the incident direction
with azimuth. Existing incoherent geometry retains its prior behavior.

`rcwa-parameter-history.ts` provides snapshot undo/redo and coalesces continuous
edits. A preset restores geometry and beam illumination in one history step.
The original 2D field renderer remains a result visualization, separate from
the geometry editor. Its fields and volume are still computed by the existing
workers. Renderer resource cleanup and WebGL fallbacks remain in place.

Five added tests cover physical region metadata, limiting geometries, unit-cell
area partition/non-overlap, atomic preset history and edit coalescing. Existing
numerical and field tests provide regression coverage for the underlying
calculations.


## Unified volume-first output

All three optics pages now use `RCWADerivedVolumeView` as their first computed
output. They follow the same sequence: volume, power summary, spectral response,
diffraction orders, and optional additional diagnostics. `RCWAUnitCell` is a
selectable editor view, including a 1D cross-section and a 2D footprint; it is
not a result panel. The shared `RCWAOrderMap` renders a 1D strip or 2D grid.

The derived worker reconstructs E and Z0 H, then computes electric/magnetic
squared magnitudes, all six squared components, time-averaged Poynting-vector
magnitude and signed normal component, stored energy where defined, and absorbed
power density. The volume UI supports synchronized polarization changes and
incident/reflected/transmitted mode arrows with indices and power tooltips, plus
local Poynting-vector arrows. Evanescent orders have no propagating arrows.

The incoherent page uses coherent or finite Gaussian-thickness ensembles for
its field volume. Quadratic quantities are averaged after each field solution;
this is distinct from the exact complete-decoherence power model. The observation
window is attached to the grating and excludes the remote interface while
including its reflected contributions. Transparent dispersive energy uses the
Brillouin coefficient epsilon1 - lambda*d(epsilon1)/d(lambda). Stored energy in
absorbing or unsupported dispersive voxels remains undefined and is masked,
not assigned a physical zero. Absorbed-power density is separately calculated.

Analytic tests cover uniform TE/TM and circular waves, Fresnel flux and energy,
the independent 1D/2D TE strip limit, Gaussian scalar-field agreement,
quadratic averaging, and coherent/averaged limits. Reconstructed average normal
fluxes of absorbing stacks agree with the independently calculated R/T powers.
The renderer uses the physical coordinate transform (x,-z,y) and scalar arrays
ordered x + size*(vertical + size*y), matching the established volume convention.
