# Papers to replicate

Candidates for experiment pages. Each was run once through the engine on 2026-12-24 with the structure below. A page still needs a convergence study, a source record in `src/data/sources/` and a test.

An experiment page opens with the paper and its authors (`src/components/Paper.astro`), then the editor, then the film, then the text.

## On the site

| Paper | Page |
| --- | --- |
| Rozova et al. 2012, modes of a surface-emitting laser | `vcsel` |
| Chung 2015, grating mirrors | `grating-mirror` |
| Zhang and Lu 2024, resonances of a crystal slab | `crystal-slab` |
| Sturmberg et al. 2014, nanowire solar cell | `solar-cell` |

## The first run agrees

| Paper | Structure | Printed | First run |
| --- | --- | --- | --- |
| Fink et al., Science 282, 1679 (1998): mirror for every angle | Nine layers on salt, Te first and last; 0.8 µm Te (n = 4.6), 1.65 µm polystyrene (1.6) | High reflection at 10–15 µm for every angle | At least 0.94 at 0°, 45° and 80°, both polarizations; at least 0.99 except TM at 80° |
| Mateus et al. 2004: grating mirror. Numbers from patent US 7,304,781 | Silicon bars (3.48), period 700, height 460, fill 0.75, on oxide (1.47) on silicon | R > 0.99 at 1.33–1.80 µm, R > 0.999 at 1.40–1.67 µm | 1.335–1.80 µm and 1.41–1.68 µm in TM, with 830 nm of oxide. The patent does not print that thickness for this example. |
| García-Etxarri et al., Optics Express 19, 4815 (2011): magnetic light | Silicon sphere (3.5), radius 230 nm, in vacuum | Magnetic resonance at 1680 nm, electric at 1250 nm | Peaks of the whole curve at 1680 and 1284 nm. The electric part alone still has to be separated. |
| Hsu et al., Nature 499, 188 (2013): trapped light | Si₃N₄ (2.02), 180 nm, square lattice 336 nm, holes 160 nm, in silica (1.46) | The resonance disappears near 35°. Measured Q reaches 10⁶, the limit of the instrument | Q is 8 · 10⁴ at 30°, above 10⁹ at 37° and 9 · 10⁴ at 45°, in p polarization along x |

## The first run looks right, but an input or a check is missing

| Paper | First run | Missing |
| --- | --- | --- |
| Khorasaninejad et al., Science 352, 1190 (2016): metalens. TiO₂ fins, 600 nm high: 40 × 150 on 200 nm for 405 nm; 95 × 250 on 325 for 532; 85 × 410 on 430 for 660 | 94 %, 94 % and 87 % of circular light changes its handedness | Length and cell of the 532 nm fin, and the calculated efficiency, from the paper. Measured lenses: 86, 73 and 66 %. The editor does not show this quantity yet. |
| Lin et al., Nature 394, 251 (1998): silicon woodpile | With bars of 1.2 × 1.6 µm every 4.8 µm, eight layers block light at 10–14 µm by 11 to 25 dB. Printed: 10–14.5 µm, about 12 dB per cell of four layers | The dimensions from the paper; these are from memory |
| Martín-Moreno et al., PRL 86, 1114 (2001): light through tiny holes. Silver, 320 nm, period 750, holes 280 | 60 % passes at 815 nm although only 14 % is open | A convergence study, and numbers read from the figures |
| Raman et al., Nature 515, 540 (2014): cooling under the sun. SiO₂/HfO₂ from the top: 230, 485, 688, 13, 73, 34, 54 nm on silver | 98 % of sunlight at 300–1200 nm reflected, with n = 1.9 to 2.0 assumed for HfO₂. Printed: 97 % of all sunlight | Measured HfO₂ data, sunlight beyond 1200 nm, and infrared data for the cooling side |

## Not reproduced

- Fan and Joannopoulos, Phys. Rev. B 65, 235112 (2002): guided resonances. Printed at 0.3076 and 0.3601 c/a. For the printed slab (ε = 12, 0.5 a thick, holes of radius 0.2 a) the engine finds narrow lines near 0.383 and 0.413. A slab of thickness a does not fit either. A flat film of the printed thickness has no guided wave that low, so an input is probably misread.

## Not tried, because the structure could not be read

Kats et al. 2013 (germanium on gold; also needs germanium data), Weisbuch et al. 1992 (light and matter in a cavity), Gérard et al. 1998 (micropillar), Liu et al. 2010 (perfect absorber), Gralak et al. 2001 (Morpho wing).

## Proposed structure of the experiments

Papers first, basics after them. Nothing is deleted, and addresses stay.

| Group | Pages |
| --- | --- |
| Mirrors | A mirror for every angle (Fink), a thin grating as a mirror (Mateus), grating mirrors with ridges on ridges (Chung), a surface that cools in the sun (Raman) |
| Trapped light | Light that cannot leave (Hsu), resonances of a crystal slab (Zhang and Lu), a magnetic sphere (García-Etxarri), light through tiny holes (Martín-Moreno) |
| Lenses and crystals | A flat lens (Khorasaninejad), the woodpile (Lin) |
| Devices | A surface-emitting laser (Rozova), a nanowire solar cell (Sturmberg) |
| Methods | The four pages on gratings and dipoles, each with the paper behind its method |
| Basics | The ten pages on interfaces, films, materials, stacks and cavities, and the templates |

Order of work: Fink, Mateus, García-Etxarri and Hsu first, because their first run agrees. Khorasaninejad next, because it only needs one more quantity in the editor.
