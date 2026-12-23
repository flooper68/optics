---
title: Save, share and import
description: How structures are saved, shared as files and moved between pages.
---

Nothing you edit leaves your browser. To share a setup, save it as a file and send the file.

## Structure files

Every editor on this site reads and writes the same JSON file. Use **File → Save file** and **File → Open file**, on an experiment page or in the [workbench](/workbench/).

A file contains the layers and shapes, the materials with their sources, the light and the methods with their settings. It does not contain results. Opening a file checks it first; an invalid file leaves your current structure as it was.

## From an experiment to the workbench

An experiment page starts with its own examples each time you open it. Your changes are kept as a draft in this browser: press **Restore draft** on your next visit to get them back. Each page keeps one draft, and new changes replace it.

**Open in the workbench** opens the current structure in the [workbench](/workbench/), which keeps the last structure in this browser. If you had another structure there, save it to a file first.

Private windows and cleared site data lose the stored structure, the drafts and the kept materials.

## Materials

**Keep for later**, in the properties of a material, stores it in this browser under its name. It then appears under **Saved in this browser** in every editor on this site. Keeping another material with the same name replaces it.

**Save as file** writes one material into a file. **File → Open file** adds it to the current structure.

## CSV

**File → Export sweep as CSV** writes one row per point and method. Every chart also has a **CSV** button that saves the values it shows.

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

Files from the first editors of this site, with `"schemaVersion": 1`, open too. Their layers, materials, light and sweep are converted to the units above. A sweep with more than 201 points becomes coarser. Drafts and materials that those editors stored in your browser are found as well.
