---
title: Save, share and import
description: How drafts, experiment files and transfers between experiments work.
---

Nothing you edit leaves your browser. To share a setup, export it as a file and send the file.

## Experiment files

These pages export and import a JSON file:

- [Light at an Interface](/experiments/interface/), [Thin-Film Interference](/experiments/thin-film/), [matrix methods](/experiments/matrix-methods/), [Layer-Stack Builder](/experiments/layer-stack/), [Bragg Mirrors](/experiments/bragg-mirrors/) and [cavities](/experiments/cavities/): the file button in the editor's header.
- [Material Builder](/experiments/material-builder/): the export and import controls below the model.

A file contains the layers, the materials with their sources, the illumination and the sweep. It does not contain results or camera position. Import checks every field and names the one that is wrong; an invalid file leaves your current setup as it was.

The grating pages have no experiment file. They export their spectra as CSV.

The [workbench](/docs/workbench/#save-your-work) has its own file format. The two do not mix.

## CSV

Spectra, sampled materials and reconstructions export as CSV. The planar CSV also contains the complete experiment document and the solver name, so a table can be traced to its settings. Powers below 1e-12 are shown as zero on the page and keep their value in the file.

## Drafts

Layered and material pages save your last valid setup in this browser. It is not loaded by itself: the page offers **Restore saved draft**. Private windows and cleared site data lose it.

The Material Builder also keeps materials that you save under a name.

Undo holds 50 steps. Fast changes of one control count as one step.

## Send a material to another page

[Lorentz and Drude Models](/experiments/material-models/), [Material Builder](/experiments/material-builder/) and [Material Library](/experiments/material-library/) can open their material in a thin film or a layer stack. The transfer uses this tab's session storage. If you open the resulting address in another tab, the page tells you that the transfer is missing; use a file there.

## File format

```json
{
  "schemaVersion": 1,
  "units": { "length": "nm", "wavelength": "nm", "angularFrequency": "rad/s", "angle": "rad" },
  "materials": [{ "id": "glass", "model": { "kind": "constant-permittivity", "epsilon": { "re": 2.25, "im": 0 } } }],
  "model": { "kind": "uniform-stack", "layers": [] }
}
```

This is shortened. A complete example is [`uniform-stack-v1.json`](https://github.com/flooper68/optics/blob/main/src/lib/optics/fixtures/uniform-stack-v1.json), and [docs/optics-experiment-documents.md](https://github.com/flooper68/optics/blob/main/docs/optics-experiment-documents.md) describes the rules. Unknown fields and versions are refused.
