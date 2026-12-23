# Shared optics documents and editor

> These notes describe the earlier editors in `src/components/optics/`. The experiment pages now embed the
> workbench (`src/components/WorkbenchEmbed.astro`), and no page shows the editors below.

The ten interface, material and layered-structure experiments store their input as an
`ExperimentDocument` and edit it in the shared `ExperimentWorkspace`. The grating
experiments keep their own settings objects.

## Version 1 data boundary

`src/lib/optics/fixtures/uniform-stack-v1.json` is a language-independent example.
`ExperimentDocument` holds stable document/material/layer IDs, an example ID and
label (or null for custom input), embedded material definitions and provenance,
uniform layers, excitation and study settings. IDs must be unique within their
material or layer collection; edits preserve them. Copies of presets retain
those IDs. The host assigns new IDs when creating new entities.

All lengths and wavelengths are nm, angles rad, angular frequencies rad/s.
These unit declarations are explicit in every file; display conversion happens
at the control boundary. Relative permittivity is dimensionless and encoded as
`{ re, im }`. No classes, functions, expressions, camera, chart state, history or
result objects belong in the document.

The first supported model is a coherent uniform stack of scalar isotropic,
nonmagnetic, linear passive constant-permittivity materials, using exp(−iωt).
Finite layers permit loss and negative real permittivity. Exterior media require
positive real permittivity with zero loss; incidence is in [0, π/2). Zero layers
and zero thickness are valid. Each material explicitly declares a positive
wavelength range, even an ideal constant material. Single-point wavelength and
sweep endpoints must be within every used material's range. Unused embedded
materials are retained, but do not constrain the study range.

`validateDocument`, `parseDocument` and `serializeDocument` enforce the same
boundary and return owned JSON copies. They reject unknown versions, model
variants, extra fields, nonfinite values, duplicate IDs, missing references,
active materials, incompatible exterior media and unsupported study values.
Errors identify the field. Unsupported fields are rejected rather than silently
removed. Wavelength sweeps have 2–10001 integer samples; this is a document
sampling limit, not a solver convergence claim. A solver must still check its
own supported regimes and numerical limits.

Provenance distinguishes ideal assumptions from identified sources. Source
records preserve title, authors, URL, revision, licence and notes. They are
metadata, not independent verification of the source. Consumers editing sourced
parameters must describe the adaptation in provenance; they must not retain a
measured-material identity for a new ideal approximation. Import does not fetch
remote data or evaluate expressions. Add dispersive model variants only together
with their validation and evaluation semantics. Do not cast RCWA settings to this
format or silently approximate unsupported materials when adding adapters.

## Editor state and persistence

`editor-state.ts` validates each transaction before adding it to history.
Preset replacement, reset and import each use one atomic replacement. Physical
edits clear the example label; undo restores the complete document and label.
Input revision increases for changes, including undo/redo, so an old calculation
cannot become current when history moves backwards. No-op edits add no history.
Continuous edits with the same key within 700 ms coalesce, with 50 undo entries.
The pure reducer was extracted from the RCWA parameter-history hook, whose API
and behavior remain unchanged.

`useExperimentDocument` connects this state to React and optional local drafts.
Mount it once for a workspace; remount when changing workspace identity. Drafts
use `flooper:optics:v1:<workspaceId>`. A saved draft is offered for explicit,
undoable restoration. Mounting never overwrites it. Subsequent deliberate edits
save the current valid document. Storage getter, read, parsing and write failures
become readable messages; editing and JSON export remain available. Invalid
imports preserve the current document. A storage error is not a solver error.

`ExperimentWorkspace` composes a genuine 3D structure scene with a layer navigator,
contextual inspector, illumination, study, file and camera controls. It reuses the
RCWA scene renderer, hover/picking, orbit controls and visual panel conventions.
The navigator and inspector float over the scene at desktop width; narrow
workspaces reflow one panel below the scene. The default view is perspective.
Front and Top are alternate camera orientations, not replacements for 3D.
Uniform materials render as continuous slabs without repeated grating cells.
`structure-view.ts` adapts document geometry only; its finite display window is
not a physical period and it never approximates complex material response. Its results boundary hides output while busy
or errored; the host supplies current results and status. It does not import a
solver. A WebGL failure leaves the navigator, parameter controls and results usable. Keep selection/camera/chart state in separate host state.
`ParameterInspector` groups the selected region's controls and description.
`ParameterNumber` keeps text drafts until Enter/blur, rejects invalid/out-of-range
values without clamping, supports Escape and has a keyboard-operable slider.
Zero-thickness layers remain in the navigator but have no rendered thickness,
including in layer-detail mode. The original RCWA control retains its existing clamp-on-commit behavior while
sharing only the neutral numeric parsing/formatting helpers.

## Solver boundary

`SolverRequest` includes an owned validated document, input revision and job ID.
A synchronous `SolverAdapter<T>` returns a version-1 `SolverResult<T>` containing
solver identity/version, output units, wavelength samples, material source
revisions, diagnostics and either valid results or an explicit invalid/null
outcome. Ideal source revisions should identify the ideal model definition.
Solvers do not depend on React, Three.js, storage or view state. Result types do
not imply that a new numerical solver has already been implemented.

For expensive studies, a host sends the request to a worker. `createSolverJobs`
issues a unique ID even when rerunning the same input revision. Cancel the gate
on every physical edit, cancellation and unmount; terminate/cancel the worker as
appropriate. Accept success and error responses only when `isCurrent` returns
true. The gate rejects stale responses; it does not itself interrupt CPU work.
Keep the controls available during jobs. Simple calculations can run directly.

## Verification

The focused document suite checks portable round trips (including complex values
and source metadata), rejected physics/schema inputs, owned history snapshots,
atomic preset/import changes, label restoration, monotonic revisions, storage
failure and stale job rejection. After a change, check both themes at 390 and
1440 px, the keyboard paths and the pages that use the changed part. Run the RCWA
tests when you change shared helpers.

The numerical adapters and material variants are described in
[optics-foundations.md](optics-foundations.md).
