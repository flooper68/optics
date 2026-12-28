# Optics

Build a structure smaller than the wavelength of light, and see what the light does. Everything is calculated in the browser.

[![Demo of the workbench: a grating, its field and its reflection curve. Click to play the film.](docs/demo.png)](https://optics.flooper.me/docs/)

**[Watch the demo](https://optics.flooper.me/docs/)** (2½ minutes, with voice) · **[Open the workbench](https://optics.flooper.me/workbench/)** · **[See the experiments](https://optics.flooper.me/#experiments)**

## What you can do

- **Draw** gratings, layer stacks, 3D patterns and single objects, or start from one of twenty templates.
- **Compare** seventeen methods on one structure: Fourier modal methods, finite elements, finite differences, scattering methods and approximations. The solvers are written in Rust and run as WebAssembly.
- **See** the field as a moving wave, as a magnitude, or as a cloud in 3D.
- **Sweep** the wavelength, the angle or a dimension, and read the result as a curve or as CSV.
- **Watch** fields change in time: a capacitor is switched on, a wheel of magnets turns above copper and drives currents in it, or a coil glides over metal and finds a slot.
- **Compare** two rooms on a hot day, and see which walls, windows and fresh air keep them cool.
- **Model devices**: the modes and the threshold of a surface-emitting laser, the current of a solar cell, light from a dipole inside a structure.
- **Check** the results against numbers printed in papers and books.

## Published work, calculated again

Each of these pages opens with a short description and a film that explains the physics, then shows the result in the editor. The paper and its authors, the explanation and the comparison follow.

| Page | Paper |
| --- | --- |
| [A mirror for every angle](https://optics.flooper.me/experiments/omnidirectional-mirror/) | Fink et al., [A Dielectric Omnidirectional Reflector](https://doi.org/10.1126/science.282.5394.1679), 1998 |
| [A thin grating as a mirror](https://optics.flooper.me/experiments/broadband-grating/) | Mateus et al., [Ultrabroadband Mirror Using Low-Index Cladded Subwavelength Grating](https://doi.org/10.1109/LPT.2003.821258), 2004, with the numbers of [the patent](https://patents.google.com/patent/US7304781) |
| [Light that cannot leave](https://optics.flooper.me/experiments/trapped-light/) | Hsu et al., [Observation of trapped light within the radiation continuum](https://doi.org/10.1038/nature12289), 2013 |
| [A mirror that cools itself](https://optics.flooper.me/experiments/cooling-mirror/) | Raman et al., [Passive radiative cooling below ambient air temperature under direct sunlight](https://doi.org/10.1038/nature13883), 2014 |
| [The blue of a butterfly](https://optics.flooper.me/experiments/butterfly-wing/) | Gralak, Tayeb and Enoch, [Morpho butterflies wings color modeled with lamellar grating theory](https://doi.org/10.1364/OE.9.000567), 2001 |
| [Colour from a very thin film](https://optics.flooper.me/experiments/germanium-coating/) | Kats, Blanchard, Genevet and Capasso, [Nanometre optical coatings](https://doi.org/10.1038/nmat3443), 2013 |
| [Gold that swallows light](https://optics.flooper.me/experiments/perfect-absorber/) | Tittl et al., [Plasmonic perfect absorbers](https://doi.org/10.1021/nn504708t), 2014 |
| [A pillar that holds light](https://optics.flooper.me/experiments/micropillar-cavity/) | Moreau, [thesis on a source of single photons](https://theses.hal.science/tel-00006244), 2002, after Gérard et al., [1998](https://doi.org/10.1103/PhysRevLett.81.1110) |
| [How long a film holds light](https://optics.flooper.me/experiments/guided-resonance/) | Fan and Joannopoulos, [Analysis of guided resonances in photonic crystal slabs](https://doi.org/10.1103/PhysRevB.65.235112), 2002 |
| [Light through tiny holes](https://optics.flooper.me/experiments/tiny-holes/) | Martín-Moreno et al., [Theory of extraordinary optical transmission through subwavelength hole arrays](https://doi.org/10.1103/PhysRevLett.86.1114), 2001 |
| [A magnetic sphere of silicon](https://optics.flooper.me/experiments/magnetic-sphere/) | García-Etxarri et al., [Strong magnetic response of submicron Silicon particles in the infrared](https://doi.org/10.1364/OE.19.004815), 2011 |
| [A crystal that blocks light](https://optics.flooper.me/experiments/woodpile/) | Lin et al., [A three-dimensional photonic crystal operating at infrared wavelengths](https://doi.org/10.1038/28343), 1998, with the numbers of [the patent](https://patents.google.com/patent/US5998298A/en) |
| [A flat lens of tiny fins](https://optics.flooper.me/experiments/flat-lens/) | Khorasaninejad et al., [Metalenses at visible wavelengths](https://doi.org/10.1126/science.aaf6644), 2016, with the numbers of [the patent](https://patents.google.com/patent/US11092717B2/en) |
| [Surface-emitting laser](https://optics.flooper.me/experiments/vcsel/) | Rozova et al., [3D finite element simulation of optical modes in VCSELs](https://doi.org/10.1117/12.906372), 2012 |
| [Grating mirror](https://optics.flooper.me/experiments/grating-mirror/) | Chung, [Study on differences between high contrast grating reflectors for TM and TE polarizations and their impact on VCSEL designs](https://doi.org/10.1364/OE.23.016730), 2015 |
| [Crystal slab](https://optics.flooper.me/experiments/crystal-slab/) | Zhang and Lu, [An efficient method for calculating resonant modes in biperiodic photonic structures](https://arxiv.org/abs/2403.04459), 2024 |
| [Nanowire solar cell](https://optics.flooper.me/experiments/solar-cell/) | Sturmberg et al., [Optimizing Photovoltaic Charge Generation of Nanowire Arrays](https://doi.org/10.1021/ph500212y), 2014 |

Four pages go beyond light. [A capacitor is switched on](https://optics.flooper.me/experiments/capacitor/) solves Maxwell's equations around a loop of wire in space and in time, and builds on Bartlett and Corle, [Measuring Maxwell's displacement current inside a capacitor](https://doi.org/10.1103/PhysRevLett.55.59), 1985. [A spinning magnet](https://optics.flooper.me/experiments/spinning-magnet/) drives currents in metal and pushes it, and is compared with measurements by Barker et al., [Revisiting the far-field model of the force and torque induced on a conductive nonmagnetic sphere by a rotating magnetic dipole](https://doi.org/10.1038/s41598-025-02214-5), 2025. [A room in a heat wave](https://optics.flooper.me/experiments/heat-wave/) calculates the eighteen rooms of ISO 13791 and compares them with the values printed in the [test report of the program Tas](https://www.edsl.myzen.co.uk/downloads/validation/ISO_Tas_952/EDSL_Tas_BS_EN_13791.pdf). [A coil finds a crack](https://optics.flooper.me/experiments/coil-crack/) calculates the signal of a coil above a plate with a slot, works back from the signal to the length and depth of the slot, and is compared with measurements by Burke, [A benchmark problem for computation of ΔZ in eddy-current nondestructive evaluation](https://doi.org/10.1007/BF00565775), 1988. The solvers of all four are in [core/src/sim](core/src/sim).

Sixteen pages about [measurements](https://optics.flooper.me/measurements/) show what an instrument would read from a structure: polarization, ellipsometry, detectors, resolution and fits.

All thirty-six experiments start at [optics.flooper.me](https://optics.flooper.me/#experiments).

## Learn more

- [Ten video tutorials](https://optics.flooper.me/docs/tutorials/) show the workbench step by step.
- [A page for each method](https://optics.flooper.me/methods/) explains how it works, derives its equations, and shows where it fails.
- [References](https://optics.flooper.me/references/) lists every paper, book, thesis and dataset with the pages that use it.
- [How results are verified](https://optics.flooper.me/docs/verification/) and [models and limits](https://optics.flooper.me/docs/models/) say what you can trust.

## Run it

You need [Bun](https://bun.sh/) 1.3 and Node.js 22.23.4 or newer.

```bash
bun install
bun run dev       # http://localhost:4321
bun run test      # solvers against analytic limits and independent references, about 3 minutes
bun run regression        # lists the slow tests in parts; add the name of a part to run it
bun run check     # source records, citations and types
bun run build     # dist/, then checks internal links
bun run preview   # serves dist/
```

## What is where

- `src/pages/experiments/`: one page per experiment
- `src/pages/measurements/`: one page per kind of measurement
- `core/`: the solvers in Rust; `src/wasm/` is their build
- `src/lib/workbench/`, `src/components/workbench/`: the editor, its examples and tests
- `src/lib/space/`, `src/lib/field3d/`: structures whose fields change in time, and the picture of them.
- `src/lib/rcwa*`, `src/lib/optics/`: earlier TypeScript solvers, partly used by the landing page, the tests and the reader for old files
- `src/data/sources/`: one record per cited work
- `scripts/`: Python reference generators, reference and link checks
- `films/`: the sources of the films: drawing code, scripts, voice and recorded pictures
- `docs/`: notes for people who change the code

More in the docs: [project structure](https://optics.flooper.me/docs/structure/), [how results are verified](https://optics.flooper.me/docs/verification/).

## Deployment

`dist/` is static and is served by Cloudflare (`wrangler.jsonc`). A push to `main` deploys it when the repository has the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Without them, CI only checks, tests and builds.

## Licence

The code is under the [MIT licence](LICENSE). The optical data have their own terms: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Built by [Přemysl Ciompa](https://flooper.me). More at [flooper.me/projects](https://flooper.me/projects/).
