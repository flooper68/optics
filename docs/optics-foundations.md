# Optics foundations: implementation and numerical boundary

> These notes describe the earlier editors in `src/components/optics/`. The experiment pages now embed the
> workbench (`src/components/WorkbenchEmbed.astro`), and no page shows the editors below.

The ten interface, material and layered-structure pages use portable `ExperimentDocument` v1 input, the shared
3D `ExperimentWorkspace`, explicit material definitions and separate view state.

## Supported models

- Interface: analytic Fresnel solution for two positive, real indices.
- Planar solver: coherent isotropic, nonmagnetic, passive uniform layers with
  transparent constant-index exterior media. Reflection recursion composes scalar
  scattering responses. Forward fields are anchored at layer entrances and
  backward fields at exits, avoiding growing exponentials inside passive layers.
- Materials: constant permittivity; sums of damped Lorentz terms (zero resonance
  gives Drude); source-knot-preserving linear n/k interpolation; the pinned silica
  Sellmeier formula with an explicit transparent-band assumption for simulations.
- Kramers–Kronig: a known bound Lorentz susceptibility, positive-frequency
  principal-value integration with analytic singularity subtraction and composite
  Simpson quadrature. Zero/model tails and their scale are explicit assumptions.
- Bloch: normal-incidence lossless AB period matrix, folded passive branch,
  real half-trace classification and bisection-refined detected band edges.
- Cavities: finite Bragg mirrors and a spacer, including asymmetric mirrors,
  passive loss and a no-spacer comparison. No laser gain, ringdown or confident
  linewidth/Q extraction is claimed.

Lengths and wavelengths use nm; stored angles use radians; oscillator frequencies
use rad/s and strength uses s^-2. UI controls convert labelled units at the edge.
Time dependence is exp(-iωt), with +z into the stack. Amplitudes are tangential
Ey for TE and Ex for TM. Admittances are q and ε/q respectively. TM reflection
therefore has the opposite sign to the travelling-basis tmm convention; powers
and full field magnitudes agree after incident-normalization conversion.

The computed 3D volume uses the existing derived-field renderer. Quadratic
observables are uniform in x and y for these plane waves. E², H², Poynting flux,
normal flux, nondispersive lossless energy and absorbed-power density are distinct.
Stored energy is unavailable for absorbing/dispersive model regions in this first
version. The finite rendered box does not imply a finite beam. A fixed 32³ volume
can miss thin features; depth sampling and independent local fields validate the
solution separately. A boundary mode at exactly q=0 is reported as an unsupported
amplitude-basis singularity in the general stack solver; the interface page handles
its analytic critical-angle limit.

## Validation

`scripts/optics-planar-reference.py` generates committed fixtures with tmm 0.2.0
and NumPy 2.0.2. It covers both polarizations, oblique incidence, passive absorption,
evanescent layers, multilayers, a 50-pair mirror and symmetric/lossy cavities.
It includes independent local electric-field values, not only R and T. Power
and amplitude tolerances are 1e-8; local E² uses 1e-7 times max(1, reference).
Boundary continuity and per-layer flux loss supplement these fixtures; A=1-R-T
is explicitly only a residual. The opaque-layer test checks stability beyond
ordinary transfer-product range.

`scripts/optics-kk-reference.py` uses SciPy 1.13.1 weighted Cauchy quadrature;
committed fixtures verify signs, normalization and finite-window principal values.
The known analytic response independently checks supplied-tail reconstruction.
Other tests cover passive oscillator limits, physical unit conversions, source
knots and missing-loss handling, AB/cavity serialization, band-edge refinement,
RCWA handoff compatibility and end-to-end preservation of embedded materials.

The browser workload is bounded at 100 layers and 1001 sweep samples, with workers
terminated on cancellation, new input and unmount. A 100-by-1001 workload measured
about 111 ms in local Bun during development; this is not a phone/browser guarantee.
View settings never alter physical documents. Spectrum CSV contains solver identity,
input revision, complete document and physical settings. Display-only power values
below 1e-12 are shown as zero; raw CSV values are retained.

## Data and handoffs

`public/optics-material-sources/manifest.json` pins six datasets at upstream revision
`c5c2f188e848453def5970e347399d653df2ffc2`. Raw files and SHA-256 checks make
`scripts/import-optics-materials.py` reproducible offline. Preserve its license,
source authors, original references, conditions and valid ranges. Silica is n-only:
k=0 is an explicitly selected approximation. Legacy thesis/paper tables remain
in the existing coherence lab, including their known unsupported regions.

Handoffs transfer a validated document through same-tab session storage, with JSON
export/import as a portable alternative. Two explicit layers may become an AB
unit cell. A mirror may gain a new ideal spacer and a second mirror. Expanding a
repeat or cavity into the stack builder is an explicit copy operation. The existing
1D RCWA adapter accepts only one lossless constant-index film; it preserves film
thickness, exterior indices, wavelength, angle and polarization, setting ridge and
gap indices equal. It rejects multilayers, dispersion and absorption instead of
silently approximating them. Existing RCWA mathematics is unchanged.

## Source reading

- Steven J. Byrnes, *Multilayer optical calculations*, arXiv:1603.02720v5
  (2016; revision 2020): full-text conventions, amplitudes, flux and local fields;
  tmm source inspected as an independent implementation.
- Gang Chen, MIT 2.58J chapter 6 reading (Spring 2006): Lorentz and Drude equations.
- M. S. Dresselhaus, *Optical Properties of Solids*, MIT course notes, chapters 2
  and 6: free carriers, causality, singularity subtraction and extrapolation.
- Joannopoulos, Johnson, Winn and Meade, *Photonic Crystals: Molding the Flow of
  Light*, second edition (Princeton, 2008), chapter 4: finite multilayers,
  quarter-wave gaps, evanescent Bloch states and localized defects. First read
  from a third-party copy while the authors' server was down; pages now link the
  PDF on the authors' book page (http://ab-initio.mit.edu/book/), posted with the
  publisher's permission. No original figures or prose were reproduced.
- refractiveindex.info: original data and metadata inspected. Library entries
  describe acquisition and conditions, not detailed summaries of the original
  papers. The source identities remain distinct from the browser implementation.
