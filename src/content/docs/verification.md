---
title: How results are verified
description: The tests, the independent reference solvers behind them, and what they do not cover.
---

The checks compare the solvers with analytic limits and with separate programs. They cover the mathematics. Only a few rows compare with measured samples, and they say so.

## Independent references

Each script in `scripts/` runs a different implementation and writes a fixture. The tests then compare the browser solver with that file.

| Solver | Compared with | Script |
| --- | --- | --- |
| Flat layers, coherent | [tmm 0.2.0](/references/#ref-byrnes-2024-tmm): powers, amplitudes and local E² for films, mirrors, cavities, absorbing and evanescent layers | `optics-planar-reference.py` |
| Kramers–Kronig | SciPy 1.13.1 weighted Cauchy quadrature | `optics-kk-reference.py` |
| 1D grating | 8 cases from NanoEM, the author's earlier Python solver, order by order | `rcwa-reference.py` |
| 2D grating | 2 cases with a direct matrix exponential in SciPy, order by order | `rcwa-2d-reference.py` |
| Coherence | 8 cases from [SciApp](https://github.com/flooper68/SciApp) and 2 from the code written for the 2024 paper | `rcwa-incoherent-reference.py` |

Flat-layer powers and amplitudes must agree within 1e-8, grating orders within 1e-6 and coherence results within 3e-7. The tests are in `src/lib/workbench/`.

NanoEM and the 2024 code are private, so you cannot regenerate those fixtures. SciApp, tmm and SciPy are public. In the 2024 code, the equal-order treatment picks the wrong block for TM. Its TM output is therefore not used as a reference; TM is checked by energy balance and symmetry.

## Published results

The solvers are also checked against printed results, against each other and against exact series. The tests are in `core/tests/`. The Published tab of the results panel repeats the comparison in your browser.

| Case | Source | Result |
| --- | --- | --- |
| Deep metal grating | [Demésy et al.](/references/#ref-demesy-2013-fem-chapter), table 5.1 | Within 1e-4. The TE value is printed for order 0 but matches order −1. |
| Aluminium sine surface | [Maystre and Popov](/references/#ref-maystre-2014-integral-method), table 4.4 | Within 2e-4 |
| Elliptic rods | Same, table 4.6 | Within 3e-4 |
| Buried silver triangles | Same, table 4.5 | TE within 1e-3, but only with n = 0.06 instead of the printed 0.006. TM order 0 is not reproduced: it differs by 0.02 to 0.03. |
| Checkerboard, pyramids | Demésy et al., tables 5.4 and 5.5 | Within 5e-4 |
| Holes in a lossy film | Same, table 5.7 | Within 5e-3, with assumed dimensions that the source does not print |
| Glass spheres | [Yurkin et al.](/references/#ref-yurkin-2006-dda-convergence), table 1 | The multipole series gives every printed digit at three sizes. |
| Glass cube | Same | Finite elements within 1e-3, boundary elements within 2e-2. The paper does not print the area it divides by. The value fits the sphere of equal volume. By the face of the cube it would be 5.43 instead of 4.49. |
| Band gap of rods | [MPB tutorial](/references/#ref-mpb-scheme-tutorial) | Within 0.7 %. A separate real-space calculation agrees with the value here. |

### Devices

These figures need many calculations each. The tests are in `src/lib/workbench/devices.test.js`.

| Case | Source | Printed | Here |
| --- | --- | --- | --- |
| Surface-emitting laser, 6 µm aperture: wavelength | [Rozova et al.](/references/#ref-rozova-2012-vcsel-fem) | 980.587 nm | 980.581 nm |
| Same: Im ω / Re ω | Same | −2.388 · 10⁻⁵ | −2.387 · 10⁻⁵ |
| Same: imaginary index at threshold | Same | about 0.011 | 0.0112 |
| Grating mirror, TM: light lost with no air gap, and at 0.75 µm | [Chung](/references/#ref-chung-2015-grating-mirrors), read from figure 7 | −21 and −42 dB | −20.9 and −42.1 dB |
| Grating mirror, TE: light lost with no air gap, and at 1.3 µm | Same | −10 and −41 dB | −9.6 and −41.7 dB |
| Photonic crystal slab: frequency of a resonance | [Zhang and Lu](/references/#ref-zhang-2024-biperiodic-modes), tables 1 and 2 | 0.69237 | 0.6924 to 0.6926 |
| Same: half width | Same | 3.539 · 10⁻⁴ | 3.54 to 3.56 · 10⁻⁴ |
| Nanowire solar cell, 2.33 µm high: current | [Sturmberg et al.](/references/#ref-sturmberg-2014-nanowire-arrays) | 29.2 mA/cm² | 29.1 to 29.2 mA/cm² |
| Same, 4 µm high, period 400 nm | Same | 29.9 mA/cm² | 29.8 to 29.9 mA/cm² |
| Mirror for every angle: width and centre of the common band | [Fink et al.](/references/#ref-fink-1998-omnidirectional), page 1682 | 5.6 and 12.4 µm | 5.67 and 12.40 µm with the formula of the paper; 5.24 and 12.33 µm exactly |
| Same: depth of the light, five values | Same, table 1 | 2.39 to 4.60 µm | 0.03 to 0.11 µm less, at 13.8 µm |
| Mirror that cools itself: sunlight reflected | [Raman et al.](/references/#ref-raman-2014-daytime-cooling), measured | 97% | 97.4% |
| Same: cooling power, and degrees below the air | Same, measured | 40.1 W/m² and 4.9 °C | 32.5 W/m² and 3.7 °C; 38.6 W/m² and 4.3 °C with the measured emissivity |
| Pile of silicon rods: light through five layers at 11 µm | [Fleming et al.](/references/#ref-fleming-1999-woodpile-patent), figure 4, measured | 7.7% | 9.2% |
| Same: weakening by every four layers | Same, from the measured curves | 12 dB | 12.3 dB |
| Thin grating on 0.5 µm of oxide: more than 99% reflected | [Chang-Hasnain et al.](/references/#ref-chang-hasnain-2007-grating-patent), example 3 | 1.40–1.70 µm | 1.38–1.71 µm |
| Same bars: more than 99%, and more than 99.9% | Same, example 1 | 1.33–1.80 and 1.40–1.67 µm | 1.33–1.80 and 1.41–1.68 µm |
| Film with holes: line at 10° and 50° | [Hsu et al.](/references/#ref-hsu-2013-trapped-light), read from figure 3 | 615 and 789.5 nm | 615.2 and 791.1 nm |
| Same: wave number of the trapped light | Same, read from figure 1(d) | 0.27 · 2π/a | 0.273 · 2π/a |
| Butterfly scale: highest reflection, electric field along the ridges and across them | [Gralak et al.](/references/#ref-gralak-2001-morpho), figure 6, read from the plot | 0.585 at 478 nm, 0.69 at 445 nm | 0.583 at 477 nm, 0.691 at 443 nm |
| 15 nm of germanium on gold at 670 nm: reflected, lost in gold, lost in germanium | [Kats et al.](/references/#ref-kats-2013-nanometre-coatings), text | about 15%, about 4%, over 80% | 14.0%, 4.1%, 81.9% |
| Micropillar of 1 µm: volume of the mode | [Moreau](/references/#ref-moreau-2002-single-photons), chapter 5 | 5 (λ/n)³ | 5.8 (λ/n)³ |
| Gold discs above gold: darkest colour | [Tittl et al.](/references/#ref-tittl-2014-perfect-absorbers), figure 2 | 1480 nm, about 2% left | 1503 nm, 0.5% left |
| Silicon film with round holes: two lines in tilted light | [Fan and Joannopoulos](/references/#ref-fan-2002-guided-resonances), figure 9 | 0.3076 and 0.3601 a/λ | 0.3102 and 0.3633 a/λ |
| Same: half their widths | Same | 4.19 and 0.72 · 10⁻⁴ | 4.36 and 0.78 · 10⁻⁴ |
| Same: quality of the lowest line, light straight on | Same, section III E | 213 | 204 |
| Silicon sphere: three peaks | [García-Etxarri et al.](/references/#ref-garcia-etxarri-2011-silicon-spheres), read from figure 3 | 1663, 1274 and 1153 nm | 1663, 1274 and 1152 nm |
| Tiny holes in silver: two peaks of the light that passes | [Martín-Moreno et al.](/references/#ref-martin-moreno-2001-hole-arrays), figure 3(a) | 781.5 and 788 nm | 790 and 816 nm. The paper simplifies the silver, see below. |
| Fins of a flat lens: most light that changes its handedness | [Capasso et al.](/references/#ref-capasso-2021-metalens-patent), for all three designs | up to 95% | 94, 94 and 87% at the three design wavelengths |

Sixteen things were not printed, or not clearly, and had to be worked out:

- **The oxide layer of the laser.** Its place is given only in words. Position 2 of the [layer list](/references/#ref-camfr-vcsel-tutorial) fits. The cavity thickness, 136.49 nm, comes from a position printed elsewhere, because the listed value gives a wavelength 0.3 nm shorter.
- **The spectrum of the solar cell.** The paper says AM1.5. Its program reads the spectrum of direct sunlight, and only that one fits. With whole-sky light the first current is 32.8 mA/cm².
- **The index of indium phosphide near its band edge.** The [published table](/references/#ref-aspnes-1983-semiconductors) ends at 827 nm. The last three points come from the program of the authors.
- **The wavelength of the depths in the mirror for every angle.** All five fit at 13.8 µm.
- **The films and the sky of the mirror that cools itself.** The paper does not print its indices. Tables of other films of [silica](/references/#ref-franta-2016-silica), [hafnia](/references/#ref-franta-2015-hafnia) and [silver](/references/#ref-yang-2015-silver) are used, and they send out less heat between 10 and 12 µm than the real films. The transmission of the winter sky is read from figure 2(b).
- **The pile of silicon rods.** Only the abstract of the [paper](/references/#ref-lin-1998-woodpile) could be read. The sizes and the measured curves come from the patent of the same group. The index 3.6 is used at all wavelengths.
- **The oxide below the thin grating.** Example 1 does not print its thickness. 0.83 µm fits all four edges, and from 0.75 to 0.9 µm no edge moves by more than 0.02 µm.
- **The angles of the film with holes.** The paper does not say in which medium they are measured. Only angles in air give its wavelengths.
- **The index of germanium and gold.** The authors measured both, but print them only as curves. They are read from the figure by colour, every 25 nm.
- **The layers of the micropillar.** The thesis prints the indices and the number of pairs. The thickness is chosen so that the line of the pillar 0.9 µm wide lies where it was measured.
- **The walls of the micropillar.** Here they are smooth, so a pillar 1 µm wide with 15 pairs has a quality of 5040. The real one has about 2000.
- **The size of the gold discs.** The paper calculates with 320 nm and made discs of 330 nm. Here 320 nm are used, and the dip lies 1.6% higher than printed.
- **The smallest holes in the silicon film.** For holes of a tenth of the spacing the paper gives a quality of about 5000. Here it is about 17,000, and two methods agree on it. The paper does not describe its grid, so the reason is open.
- **The index of the silicon sphere.** The caption prints 3.5 and the text √12 ≈ 3.5. The drawn curve fits √12.
- **The silver around the tiny holes.** The paper uses a simplified rule for the surface of the metal and an older table for silver. Here the field inside the silver is calculated, with the table by Johnson and Christy. The peaks lie 9 and 28 nm higher and pass more light. Holes of 240 nm have their peaks close to where the paper has them for 280 nm.
- **The index of the titania in the flat lens.** The patent says about 2.4. A measured table is used instead. With 2.4 the fin for violet light changes the handedness of 72% instead of 94%; the other two move by 2% at most.

The table gives the closest method. The Published tab shows the others too. On the checkerboard, the pyramids and the holes, 5 to 7 of the 3D methods are tested against the printed values, and the largest difference is 0.007.

For 3D objects, the tests also compare:

- the methods with the exact series for a glass sphere: finite elements, boundary elements and FDTD within 0.004 in extinction efficiency, the volume integral within 0.012;
- boundary elements with the exact series for a silver sphere: within 0.2 %;
- the field at points around a sphere and a pattern, method by method: within 5 %;
- the magnetic field next to a metal surface with the exact series;
- a pattern with the same pattern moved across the edge of its cell.

Circular cylinders are compared with an exact multipole series. Finite elements stay within 0.1 % of it with 24 cells per wavelength. FDFD in TM on a metal cylinder is still 6 % off at the tested grid.

FDFD lets its grid lines pass through every upright metal wall. A cell that a metal shares with air can average to a permittivity near zero and then resonate by itself. Before this rule, the reflection of deep metal gratings in TM was up to 0.04 off when a wall fell inside a cell. A test now holds five bar widths within 0.012 of the adaptive Fourier method, and they lie within 0.001. A flat face of a metal can still fall inside a cell, for example the top of a film, and cause the same kind of error.

Four more errors were found by comparing methods on shapes that no published table covers:

- The differential method in TM on round metal rods took steps that were too long for the fast fields inside a metal, and R + T could reach 10⁵ and far more. The steps now follow the equations themselves. For metals the field across a wall and the field along it are now kept strictly apart, so that cutting off the sum cannot create energy. Too few slices still can. A test holds rods and waves of three metals to a finite element result. The method still converges slowly on them: with 8 to 16 harmonics, R and T of silver rods are 0.03 to 0.12 off.
- The 3D differential method gave a different answer when a cone was moved inside its cell, because one coupling was mirrored. For aluminium, single orders changed by up to 0.18. Now they change by less than 0.002, and for glass by less than 0.0001. A test repeats this.
- Finite elements read the light that a single object scatters along one line, from slopes inside the elements. That left up to 0.6 % of error, and finer elements hardly helped. The energy flow is now averaged over the whole ring around the object. With 24 cells per wavelength, glass and silver cylinders 300 nm wide agree with the exact series within 0.1 %. In a window that leaves less than 0.7 of an element beside the object there is no room for a ring. There the line is still used, and the error of these cylinders stays below 0.5 %. In narrow windows, thin wires can be 1 to 2 % off, so leave some free space around an object.
- The multipole series for cylinders chose its length from their size alone. For two silver wires 1 nm apart the scattering was 3 % too low. The length now follows from the gap and from the larger of the two wires as well, and boundary elements agree within 0.1 %. When the wires almost touch and the series has to be cut, a note says so for metals, and for other materials when less than half the length is left. Metals with a permittivity between about −1.5 and −4 resonate in a narrow gap, and there even the full series can be clearly off.

## Analytic checks

- Fresnel reflection, the Brewster angle, total internal reflection and boundary continuity.
- Films at zero thickness, quarter-wave coatings and very thick absorbing layers.
- Bragg mirrors against the analytic two-layer dispersion relation.
- Gratings that become a uniform film at zero height, or when the bar fills the whole period.
- Averaging with zero spread returns the coherent answer.
- The phases of reflected and transmitted light: five methods agree on them for a line grating and five for a pattern in two directions, and for flat films they equal the formula to nine digits.
- The picture on the camera equals the field that the solver finds eight wavelengths below a grating, and lines give the same picture as a pattern in one and in two directions.
- The polarization of light from a thick plate equals the sum over all bounces, written as a formula, to ten digits. With one exact thickness it equals the Fourier modal method.
- The tools for measurements: the noise of a polarimeter with four angles is 10.0 as in the paper by Sabatke and others, wrong phase steps give the errors printed by Wyant, and repeated made-up fits scatter as much as the fit states.

## Errors of the Answer tab

The [Answer tab](/docs/workbench/#the-answer-tab) states an error, and that error was tested too. For 32 structures whose answer is known from a series or from much finer settings, 103 of 104 stated values lay within their error. The last one was 3 % outside: 0.00024 off, with an error of 0.00023. After the corrections to finite elements, FDFD and the differential method, the test was repeated on 12 single cylinders and 8 metal gratings. All 40 values lay within their error. The solver did not use the method that gave the known answer for cylinders, spheres and sine gratings.

It cannot settle everything. With one minute and an error of 2 % it settled 25 of the 32 published examples: in 19 a second method confirmed the first, and 6 need no refining. The other seven are three films with very sharp resonances, the gold discs, two silver spheres that nearly touch, and two whole devices that are too large to be treated as one object. For these it says that the result has not settled, that no second method could fully check it, or that it has none. The count depends on the computer: one of the 25, the crossed wires, needs almost the whole minute and can miss it on a slower or busy one.

## The Fit tab

- A film's thickness and index, and the width and height of grating ridges, come back from made-up spectra with noise, within the stated errors.
- 24 repeated made-up measurements scatter as much as the fit states.
- The open scan of a real oxide film gives 121.4 nm and an index of 1.460. The separate fit on the page about [fitting](/measurements/inference/) gives 122.0 nm and 1.459. The tab also reports that this simple model misses something.

## Data and references

- The six library datasets are checked against SHA-256 hashes, and the seven grating tables are compared with the bundled rows.
- The numbers in the text of the experiment pages are recalculated from the examples that the pages open with.
- `bun run check:references` fails when a page cites an unknown source, or a source lacks a title, authors, a year or a link.
- `bun run check:links` fails when a built page links to a missing page or anchor.

## What is not checked

- We measured no sample ourselves. The measured values come from papers, and from one open scan of an oxide film on the page about [fitting](/measurements/inference/).
- The **Measurement** tab models an ideal lens, spectrometer and detector. No real instrument was compared with it.
- Effective medium and beam propagation are approximations, so they have no accuracy limit in the tests.
- In 3D, the aperiodic method was up to 14 % off finite elements for glass cones and domes, and much further off for metals. No test sets a limit there.
- For round holes and discs of metal, the 3D methods converge slowly and can differ by a lot. There is no reference value for such a structure, and the results carry a warning.
- In the **Agreement** tab nobody checks that a method has settled. Use the **Convergence** or the **Answer** tab.
- Speed on phones is not measured.

`bun run test` runs the quick checks. The slow ones run in parts and on demand, with `bun run regression`. See [Run it locally](/docs/run-locally/).
