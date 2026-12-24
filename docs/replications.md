# Papers to replicate

Candidates for experiment pages. Each was run once through the engine on 2026-12-24 with the structure below. A page still needs a convergence study, a source record in `src/data/sources/` and a test.

An experiment page opens with the paper and its authors (`src/components/Paper.astro`), then the editor, then the film, then the text.

## On the site

| Paper | Page |
| --- | --- |
| Fink et al. 1998, mirror for every angle | `omnidirectional-mirror` |
| Mateus et al. 2004, thin grating as a mirror; numbers from patent US 7,304,781 | `broadband-grating` |
| Hsu et al. 2013, trapped light | `trapped-light` |
| García-Etxarri et al. 2011, magnetic light in a silicon sphere | `magnetic-sphere` |
| Khorasaninejad et al. 2016, fins of a flat lens; numbers from patent US 11,092,717 | `flat-lens` |
| Rozova et al. 2012, modes of a surface-emitting laser | `vcsel` |
| Chung 2015, grating mirrors | `grating-mirror` |
| Zhang and Lu 2024, resonances of a crystal slab | `crystal-slab` |
| Sturmberg et al. 2014, nanowire solar cell | `solar-cell` |

## The first run looks right, but an input or a check is missing

| Paper | First run | Missing |
| --- | --- | --- |
| Lin et al., Nature 394, 251 (1998): silicon woodpile | With bars of 1.2 × 1.6 µm every 4.8 µm, eight layers block light at 10–14 µm by 11 to 25 dB. Printed: 10–14.5 µm, about 12 dB per cell of four layers | The dimensions from the paper; these are from memory |
| Raman et al., Nature 515, 540 (2014): cooling under the sun. SiO₂/HfO₂ from the top: 230, 485, 688, 13, 73, 34, 54 nm on silver | 98 % of sunlight at 300–1200 nm reflected, with n = 1.9 to 2.0 assumed for HfO₂. Printed: 97 % of all sunlight | Measured HfO₂ data, sunlight beyond 1200 nm, and infrared data for the cooling side |

## Not reproduced

- Fan and Joannopoulos, Phys. Rev. B 65, 235112 (2002): guided resonances. Printed at 0.3076 and 0.3601 c/a. For the printed slab (ε = 12, 0.5 a thick, holes of radius 0.2 a) the engine finds narrow lines near 0.383 and 0.413. A slab of thickness a does not fit either. A flat film of the printed thickness has no guided wave that low, so an input is probably misread.

## Not tried, because the structure could not be read

Kats et al. 2013 (germanium on gold; also needs germanium data), Weisbuch et al. 1992 (light and matter in a cavity), Gérard et al. 1998 (micropillar), Liu et al. 2010 (perfect absorber), Gralak et al. 2001 (Morpho wing).

## Order of the experiments

Papers first, basics after them (`src/data/experiments.ts`): Mirrors, Trapped light, Devices, Methods, Basics. The addresses of the pages did not change.

Still to come: Raman under Mirrors, and Lin under Trapped light or in a group of its own.

The patent of the flat lens prints no table for the index of its titania and no wavelength for its 95 %. Values from figure 1F of the paper would make the comparison sharper.

## Checking a calculation

The holes in silver first had wrong numbers, although two resolutions of the finite elements agreed. Both had used the same mesh. So:

- Check with a second method, not only with a finer setting of the first one.
- Check that a finer setting changes the mesh or the number of waves at all.
- Read the notes of the result. "The solver stopped with a remaining error" means that the number cannot be used.
- Scan sharp peaks in steps of 1 nm. Steps of 4 nm miss their tops.
