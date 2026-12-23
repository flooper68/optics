---
title: Save, share and import
description: How structures are saved, shared as files and moved between pages.
---

Nothing you edit leaves your browser. To share a setup, save it as a file and send the file.

## Structure files

Every editor on this site reads and writes the same JSON file. Use **File → Save file** and **File → Open file**, on an experiment page or in the [workbench](/workbench/).

A file contains the layers and shapes, the materials with their sources, the light and the methods with their settings. It does not contain results. Opening a file checks it first; an invalid file leaves your current structure as it was.

## From an experiment to the workbench

An experiment page starts with its own examples each time you open it. It does not save your changes.

**Open in the workbench** opens the current structure in the [workbench](/workbench/), which keeps the last structure in this browser. If you had another structure there, save it to a file first.

Private windows and cleared site data lose the stored structure.

## CSV

**File → Export sweep as CSV** writes one row per point and method.

## Undo

Undo holds 100 steps. A drag, or fast changes of one field, count as one step.

## File format

```json
{
  "version": 1,
  "structure": {
    "kind": "grating",
    "period": 700, "wavelength": 633, "theta": 0, "polarization": "TE",
    "superstrate": "air", "substrate": "glass",
    "materials": [{ "id": "glass", "name": "Glass", "model": { "kind": "constant", "n": 1.5, "k": 0 } }],
    "layers": []
  },
  "runs": [{ "method": "li", "settings": {} }]
}
```

This is shortened; save any structure to see a complete file. Lengths are in nm, angles in degrees and oscillator frequencies in eV.

Files that the experiment pages exported before they used this editor have another format and do not open.
