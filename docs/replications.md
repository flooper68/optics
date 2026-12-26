# Papers to replicate

Candidates for experiment pages. Each was run once through the engine on 2026-12-24 with the structure below. A page still needs a convergence study, a source record in `src/data/sources/` and a test.

An experiment page opens with the paper and its authors (`src/components/Paper.astro`), then the editor, then the film, then the text.

## On the site

| Paper | Page |
| --- | --- |
| Fink et al. 1998, mirror for every angle | `omnidirectional-mirror` |
| Raman et al. 2014, a mirror that cools itself; sky and measured emissivity from figure 2(b) | `cooling-mirror` |
| Lin et al. 1998, silicon woodpile; sizes and curves from patent US 5,998,298 | `woodpile` |
| Martín-Moreno et al. 2001, light through tiny holes | `tiny-holes` |
| Mateus et al. 2004, thin grating as a mirror; numbers from patent US 7,304,781 | `broadband-grating` |
| Hsu et al. 2013, trapped light | `trapped-light` |
| Fan and Joannopoulos 2002, resonances of a film with round holes | `guided-resonance` |
| Gralak et al. 2001, scale of a blue butterfly | `butterfly-wing` |
| Kats et al. 2013, germanium on gold; index of both read from Kats and Capasso 2016, arXiv:1606.05707 | `germanium-coating` |
| Tittl et al. 2014, gold discs above gold, from the group of Liu et al. 2010 | `perfect-absorber` |
| Moreau 2002, micropillars, from the group of Gérard et al. 1998 | `micropillar-cavity` |
| García-Etxarri et al. 2011, magnetic light in a silicon sphere | `magnetic-sphere` |
| Khorasaninejad et al. 2016, fins of a flat lens; numbers from patent US 11,092,717 | `flat-lens` |
| Rozova et al. 2012, modes of a surface-emitting laser | `vcsel` |
| Chung 2015, grating mirrors | `grating-mirror` |
| Zhang and Lu 2024, resonances of a crystal slab | `crystal-slab` |
| Sturmberg et al. 2014, nanowire solar cell | `solar-cell` |

Beyond light, a page that builds on a paper and does not repeat it: Bartlett and Corle 1985, magnetic field between the plates of a capacitor (`capacitor`). Only the abstract could be read, so the page has its own plates. See [simulations.md](simulations.md).

## Not found

Weisbuch et al. 1992 (light and matter in a cavity). No open source prints the layers; only 24 and 33 pairs of mirrors and wells of 76 Å are known. It needs a library copy. Liu et al. 2010 and Gérard et al. 1998 could not be read either; their pages use later work of the same groups.

## Order of the experiments

Papers first, basics after them (`src/data/experiments.ts`): Mirrors, Colour and absorption, Trapped light, Devices, Beyond light, Methods, Basics. The addresses of the pages did not change.

The patent of the flat lens prints no table for the index of its titania and no wavelength for its 95 %. Values from figure 1F of the paper would make the comparison sharper.

## Checking a calculation

The holes in silver first had wrong numbers, although two resolutions of the finite elements agreed. Both had used the same mesh. So:

- Check with a second method, not only with a finer setting of the first one.
- Check that a finer setting changes the mesh or the number of waves at all.
- Check the polarization before you blame the printed numbers. The lines of Fan and Joannopoulos seemed to be missing, because light with the other polarization cannot reach them.
- Read the notes of the result. "The solver stopped with a remaining error" means that the number cannot be used.
- Scan sharp peaks in steps of 1 nm. Steps of 4 nm miss their tops.
