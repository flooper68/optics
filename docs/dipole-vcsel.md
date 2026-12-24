# Dipole sources as a model of a whole VCSEL

Question: can a model with dipoles in the active layer describe a complete surface-emitting laser, and what is missing in this project?

**Answer:** yes for the optics, no for the laser as a whole. Dipoles add what the mode finder cannot give: spontaneous emission, its share in the lasing mode, its directions and its polarization. Threshold comes out the same in both models. Output power, threshold current and dynamics need equations for the carriers as well.

## How it works

The active layer is a thin sheet of current at depth z. The electric field is continuous there, and the magnetic field jumps by the current J. The layers above and below answer with their admittances Y (the ratio of the magnetic to the electric field):

    (Y_above + Y_below) · E = J

- **Spontaneous emission:** J is given by the dipoles. The power is ½ Re(J* · E), summed over all directions and both polarizations. Its ratio to the power in plain material is the Purcell factor.
- **Threshold:** J is caused by the field itself, J = σE, with a gain σ. Light needs no source when det(Y_above + Y_below − σ) = 0. This is the resonance that the mode finder looks for.
- **Polarization:** transitions to heavy holes are circular dipoles in the plane, with a sign set by the electron spin. Transitions to light holes also have a part along the axis. Unequal spins or strain make σ a 2 × 2 matrix, and the layers then need 4 × 4 matrices.

In a round laser, Y and σ are matrices over the waves of the round cell. `core/src/cavity.rs` already calculates these matrices.

## What was calculated

All cases use the laser of the example "Surface-emitting laser", which was checked against a paper.

| Check | Dipoles | Independent value |
| --- | --- | --- |
| Threshold of the flat laser: wavelength | 980.9815 nm | 980.9815 nm (mode finder) |
| Same: imaginary index of the well | 0.00910 | 0.00911 (mode finder) |
| Dipole in uniform material: power | 1.00000 | 1 |
| Dipole 200 nm below a glass surface: power | 0.9386 | 0.9386 (separate sum over angles) |

These are tests in `src/lib/workbench/dipoles.test.js`. The calculation is in `src/lib/workbench/dipoles.ts`, and the page “Dipoles in a Laser” shows it.

| Flat laser, dipole in the well | Result |
| --- | --- |
| Total power at 980.98 nm, against plain material | 1.025 |
| Range of that ratio from 940 to 1020 nm | 0.87 to 1.17 |
| Share that leaves on top within 5° | 7.7 % |
| Share that leaves on top in all directions | 8.1 % |

So the mirrors hardly change how fast carriers recombine. They change where the light goes.

| Round laser | Mode volume | Rate into the mode, against plain material | Share for a 20 nm wide emission |
| --- | --- | --- | --- |
| 6 µm aperture | 8.3 µm³ | 4.1 | about 1 % |
| 3 µm aperture | 4.0 µm³ | 6.3 | about 2 % |
| 2 µm aperture | 4.6 µm³ | 4.2 | about 1 % |

The rate is that of a dipole on the axis whose line is narrower than the resonance. It was estimated from the field and the quality Q of the mode, not from a dipole calculation in the round laser. The last column scales it with the width of the emission. 20 nm is an assumption.

## What a full model still needs

| Part | State | Work |
| --- | --- | --- |
| Modes, loss, threshold gain | done, checked against a paper | – |
| Dipole sheet in flat and round lasers: total power, share of each mode, directions | Y matrices exist | source vector, sum over orders m, light to the outside |
| Light lost upwards, downwards and in the oxide | missing | power through each mirror, for the efficiency |
| Carriers and photons: threshold current, power against current, modulation | missing | rate equations with gain and share of the mode from above |
| Polarization and spin | layers are isotropic in the mode finder | σ as a 2 × 2 matrix, then 4 × 4 layers |
| Gain spectrum, heat, current spreading | missing | measured or calculated input; largest uncertainty of the whole model |

Recommended order: dipole sheet, efficiency, rate equations, polarization. The first two need no new material data. After the third the model gives a curve of power against current.

Limits: dipoles in this form are linear. They do not describe how strong light uses up the carriers at one place (spatial hole burning). That needs σ to depend on the field and on the radius.

## Papers

- L. Kuen and co-authors, [Riesz-projection solver for a VCSEL](https://arxiv.org/abs/2306.02926) (read in full): a complete laser with a dipole, a current sheet and a plane wave as sources. Dipole and current sheet give almost identical convergence, and a plane wave is worse. Its laser was recalculated here. With a GaAs layer on top the decay fits its figure (0.39 to 0.41 against about 0.4 · 10¹² s⁻¹). The wavelength is about 3 nm off and the distance between the modes does not fit. The order of layers is not fully clear and no exact values are printed, so it is not used as a check.
- V. Labinac and co-authors, [The birefringent spin-laser as coupled oscillators](https://arxiv.org/abs/2508.01945) (read in part): equations for intensity, phase and carriers with a list of parameters. A candidate for checking step 4.
- T. Fördös and co-authors, [Eigenmodes of spin VCSELs](https://doi.org/10.1103/PhysRevA.96.043828) (abstract only): scattering matrices with a gain tensor, threshold, polarization and splitting of modes.
- T. Fördös, K. Postava, H. Jaffrès and J. Pištora, "Matrix approach for modeling of emission from multilayer spin-polarized light-emitting diodes and lasers", J. Opt. 16, 065008 (2014) (not accessible, known from search results only): 4 × 4 matrices with a dipole layer. The closest match to the method described here, and the paper to get first.

## A mistake that was found on the way

The mode finder started its round trip in the layer with the longest optical path. In the laser of Kuen and co-authors that is a mirror layer, and no mode was found. It now starts where a sheet of dipoles would radiate most.
