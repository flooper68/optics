---
title: Materials data
description: Where the optical constants come from, what they are valid for and under which licence.
---

## Library datasets

[Material Library](/experiments/material-library/) has six datasets from the [refractiveindex.info database](/references/#ref-polyanskiy-2024-refractiveindex), pinned to one revision (`c5c2f18`). The database is published under [CC0 1.0](/optics-material-sources/LICENSE.txt).

| Dataset | Original work | Conditions |
| --- | --- | --- |
| Fused silica | [Malitson 1965](/references/#ref-malitson-1965-fused-silica), extended by [Tan 1998](/references/#ref-tan-1998-silica-infrared) | 20 °C, fit to index data, no loss data |
| TiO₂ | [Zhukovsky et al. 2015](/references/#ref-zhukovsky-2015-effective-medium) | 20 nm film grown at 120 °C on silicon |
| Silicon | [Green 2008](/references/#ref-green-2008-silicon) | 300 K, band-to-band absorption |
| Gold, silver | [Johnson and Christy 1972](/references/#ref-johnson-1972-noble-metals) | room temperature |
| Aluminium | [Rakić 1995](/references/#ref-rakic-1995-aluminum) | evaporated aluminium, combined optical and electron data |

The numbers belong to those samples. A sputtered film of the same metal can differ.

The files in `public/optics-material-sources/` are unchanged copies. `manifest.json` next to them has the source path, conditions and SHA-256 hash of each. `scripts/import-optics-materials.py` converts them without a network connection. It changes µm to nm and nothing else.

## Grating tables

[Coherence in periodic multilayers](/experiments/rcwa-incoherent/) offers seven tables of fitted permittivity from the author's thesis and paper work as files, and uses two of them in its examples. Each has 1,088 samples from 193 to 1700 nm. They describe polymer substrates, coatings and lacquers of specific samples.

- The columns are the real and imaginary permittivity, not n and k. The first column is in ångström.
- The files are unchanged. The two tables in the editor are converted to n and k. One lacquer fit has slightly negative absorption from 1640 to 1700 nm, so the solvers would refuse it there.
- Their source files state no separate licence. [THIRD_PARTY_NOTICES.md](https://github.com/flooper68/optics/blob/main/THIRD_PARTY_NOTICES.md) says so too.

The measurements behind the 2024 paper are in [an open dataset](/references/#ref-postava-2024-dataset) under CC BY 4.0. They are not copied here.

## Your own materials

In any editor, press **+** in the **Materials** panel. A material can be a constant n and k, a sum of oscillators, or your own table: paste rows of wavelength, n and k. A table is interpolated linearly and never extrapolated.
