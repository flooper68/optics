# Third-party notices

The code in this repository is under the [MIT licence](LICENSE). The data and packages
below are not covered by it.

## Optical constants from refractiveindex.info

`public/optics-material-sources/*.yml` are unchanged files from the
[refractiveindex.info database](https://github.com/polyanskiy/refractiveindex.info-database),
revision `c5c2f188e848453def5970e347399d653df2ffc2`, by Mikhail N. Polyanskiy and
contributors. The database is dedicated to the public domain under
[CC0 1.0 Universal](public/optics-material-sources/LICENSE.txt).
`src/data/optics-material-library.json` is generated from them.

| File | Original work |
| --- | --- |
| `SiO2-Malitson.yml` | I. H. Malitson, *J. Opt. Soc. Am.* 55, 1205 (1965), <https://doi.org/10.1364/JOSA.55.001205>; infrared range from C. Z. Tan (1998) |
| `TiO2-Zhukovsky.yml` | S. V. Zhukovsky, A. Andryieuski, O. Takayama, E. Shkondin, R. Malureanu, F. Jensen, A. V. Lavrinenko, *Phys. Rev. Lett.* 115, 177402 (2015), <https://doi.org/10.1103/PhysRevLett.115.177402> |
| `Si-Green-2008.yml` | M. A. Green, *Sol. Energy Mater. Sol. Cells* 92, 1305 (2008), <https://doi.org/10.1016/j.solmat.2008.06.009> |
| `Au-Johnson.yml`, `Ag-Johnson.yml` | P. B. Johnson, R. W. Christy, *Phys. Rev. B* 6, 4370 (1972), <https://doi.org/10.1103/PhysRevB.6.4370> |
| `Al-Rakic.yml` | A. D. Rakić, *Appl. Opt.* 34, 4755 (1995), <https://doi.org/10.1364/AO.34.004755> |

Conditions, source paths and SHA-256 hashes are in
`public/optics-material-sources/manifest.json`.

## Fitted spectra for the grating samples

`public/research/rcwa-materials/*.csv` and `src/lib/rcwa-material-data.json` are fitted
permittivity tables from Přemysl Ciompa's thesis work and from the research behind the
2024 paper with K. Postava, T. Kohut, M. Drong, R. Ješko, H. Jaffrès, T. Fördös,
L. Kotačka and H.-J. Drouhin (<https://doi.org/10.1364/OE.499025>). Their source files
state no separate licence, and the MIT licence of the code is not claimed for them.
Cite the thesis or the paper when you use them.

The open dataset of that paper, <https://doi.org/10.5281/zenodo.10987303> (CC BY 4.0), is
linked and not included.

## Reference values

The JSON fixtures next to the tests hold numbers computed with
[tmm](https://pypi.org/project/tmm/) 0.2.0 (Steven J. Byrnes, MIT), SciPy and the author's
own earlier solvers. The programs themselves are not included.

## Adapted code

The reset in `src/styles/lab.css` follows the preflight styles of
[Tailwind CSS](https://github.com/tailwindlabs/tailwindcss), MIT, Copyright (c) Tailwind Labs, Inc.

## Packages in the built site

| Package | Licence |
| --- | --- |
| React, React DOM, Scheduler | MIT |
| three.js | MIT |
| KaTeX and its fonts | MIT |
| Radix UI, Floating UI | MIT |
| Rust crates in `src/wasm/`: faer, gemm, nano-gemm, pulp, dyn-stack, equator, reborrow, qd, libm, zmij | MIT |
| Rust crates in `src/wasm/`: spade, robust, num-complex, num-traits, serde, wasm-bindgen, hashbrown, smallvec and their helpers | MIT or Apache-2.0 |
| Rust crates in `src/wasm/`: bytemuck, foldhash | Zlib |
| Hanken Grotesk, JetBrains Mono (through Fontsource) | SIL Open Font License 1.1 |

Exact versions are in `package.json`, `bun.lock` and `core/Cargo.lock`. The licence texts are in each package.
