/** Order and grouping of the reference list. The reference check fails when a source is missing here or listed twice. */
export const topics: { id: string; title: string; sources: string[] }[] = [
  { id: 'thesis-and-paper', title: 'Theses, paper and talks behind the grating experiments', sources: [
    'ciompa-2016-bachelor-thesis', 'ciompa-2018-thesis', 'postava-2018-wse-poster', 'postava-2019-spin-vcsels', 'postava-2024-incoherent-periodic', 'postava-2024-dataset',
  ] },
  { id: 'interfaces-and-films', title: 'Interfaces and thin films', sources: [
    'byrnes-2016-multilayer', 'byrnes-2024-tmm', 'born-1999-principles-optics', 'kwan-2002-snell', 'rashed-1990-ibn-sahl', 'brewster-1815-polarisation', 'karam-2018-fresnel-complex',
    'young-1802-light-colours', 'rayleigh-1886-reflection', 'perot-1899-interference', 'sella-2017-fabry-perot',
  ] },
  { id: 'colour', title: 'Colour on a screen', sources: ['wyman-2013-colour-matching', 'stokes-1996-srgb'] },
  { id: 'layered-media', title: 'Layered media and matrix methods', sources: [
    'macleod-2015-coatings-history', 'rouard-1937-metal-films', 'tanner-1946-german-coatings', 'weinstein-1947-thin-coatings', 'abeles-1950-stratified-media', 'berning-1957-induced-transmission', 'baumeister-1958-multilayer-filters',
    'berreman-1972-4x4-matrix', 'yeh-1979-birefringent-layers', 'ko-1988-scattering-matrix-optics', 'ko-1988-scattering-matrix-tunnelling', 'benisty-1998-source-terms', 'pettersson-1999-photocurrent',
    'rumpf-2011-scattering-matrices', 'puente-diaz-2020-stable', 'bay-2022-pyllama',
  ] },
  { id: 'periodic-stacks', title: 'Bragg mirrors, photonic crystals and cavities', sources: [
    'joannopoulos-2008-photonic-crystals', 'rayleigh-1887-periodic', 'rayleigh-1917-stratified', 'purcell-1946-spontaneous-emission', 'yablonovitch-1987-inhibited-emission', 'john-1987-photon-localization',
    'leung-1990-fcc-photonic-bands', 'zhang-1990-bloch-maxwell', 'ho-1990-photonic-gap', 'johnson-2001-block-iterative-planewave', 'fan-2003-temporal-coupled-mode', 'andreani-2006-guided-mode-expansion', 'zanotti-2024-legume',
  ] },
  { id: 'material-models', title: 'Material models, causality and dispersion', sources: [
    'sellmeier-1871-farbenfolge', 'sellmeier-1872-mitschwingungen', 'rayleigh-1899-anomalous-dispersion', 'drude-1900-metals', 'drude-1902-theory-of-optics', 'lorentz-1909-electrons',
    'kronig-1926-dispersion', 'kramers-1927-diffusion', 'toll-1956-causality', 'ter-haar-1998-kramers', 'bohren-2010-kramers-kronig', 'chen-2006-radiative-transfer', 'dresselhaus-optical-properties', 'philbin-2011-dispersive-energy', 'staelin-2009-electromagnetics',
  ] },
  { id: 'optical-constants', title: 'Measured optical constants', sources: [
    'polyanskiy-2024-refractiveindex', 'palik-1985-handbook', 'malitson-1965-fused-silica', 'tan-1998-silica-infrared', 'johnson-1972-noble-metals', 'rakic-1995-aluminum', 'rakic-1998-metallic-films', 'ciddor-1996-air', 'green-2008-silicon', 'zhukovsky-2015-effective-medium',
  ] },
  { id: 'gratings', title: 'Gratings and the Fourier modal method (RCWA)', sources: [
    'rayleigh-1907-gratings', 'burckhardt-1966-stratified-grating', 'knop-1978-rectangular-grooves', 'moharam-1981-rcwa', 'gaylord-1985-grating-diffraction', 'moharam-1995-binary-gratings', 'lalanne-1996-tm-convergence', 'granet-1996-tm-lamellar',
    'li-1996-fourier-factorization', 'li-1996-recursive-matrix', 'li-1997-crossed-gratings', 'whittaker-1999-scattering-matrix', 'li-2014-fourier-modal-method', 'rumpf-rcwa-lecture', 'edmunds-rcwa-docs',
    'granet-1999-adaptive-resolution', 'popov-2001-differential', 'chandezon-1980-coordinate', 'silberstein-2001-aperiodic', 'schuster-2007-normal-vector', 'maystre-2014-integral-method', 'park-2026-mode-free-rcwa', 'edee-2018-polynomial-modal',
    'varrcwa', 'polygon-fmm', 'rcwa4d', 'torchrdit', 'matrix-root-rcwa', 'tensor-rcwa',
  ] },
  { id: 'coherence', title: 'Coherent, partially coherent and incoherent light', sources: [
    'postava-2002-coherent-incoherent', 'katsidis-2002-general-tmm', 'antos-2005-thick-plate-gratings', 'incoherent-2025', 'fluorescence-singularities', 'fmmax-microled', 'trace-emission',
  ] },
  { id: 'field-solvers', title: 'Other field solvers', sources: [
    'goodman-2017-fourier-optics', 'kalkman-wavefield-propagation', 'feit-1978-graded-index-fibers', 'hadley-1992-wide-angle-bpm', 'yee-1966-fdtd', 'taflove-1980-fdtd-penetration', 'berenger-1994-pml', 'taflove-2005-computational-electrodynamics', 'oskooi-2010-meep',
    'reddy-1994-fem-eigenvalue', 'jin-2014-fem-electromagnetics', 'demesy-2013-fem-chapter', 'richmond-1965-dielectric-cylinder', 'rao-1982-rwg', 'vico-2016-truncated-kernels', 'yurkin-2006-dda-convergence', 'nasa-grid-convergence', 'roache-1994-grid-refinement', 'mpb-scheme-tutorial', 'zhang-2024-biperiodic-modes', 'bohren-1998-small-particles', 'waterman-1965-matrix-scattering', 'beutel-2024-treams', 'lalanne-2018-quasinormal-modes', 'quantum-qnm', 'galiffi-2022-time-varying-media', 'floquet-qnm', 'time-refraction',
  ] },
  { id: 'mirrors-and-trapped-light', title: 'Mirrors, crystal slabs, resonant particles and flat lenses', sources: [
    'gralak-2001-morpho', 'kats-2013-nanometre-coatings', 'kats-2016-thin-absorbers', 'moreau-2002-single-photons', 'gerard-1998-micropillars', 'tittl-2014-perfect-absorbers', 'liu-2010-perfect-absorber', 'fink-1998-omnidirectional', 'raman-2014-daytime-cooling', 'franta-2015-hafnia', 'franta-2016-silica', 'yang-2015-silver', 'lin-1998-woodpile', 'fleming-1999-woodpile-patent', 'mateus-2004-broadband-mirror', 'chang-hasnain-2007-grating-patent', 'chung-2015-grating-mirrors', 'garcia-etxarri-2011-silicon-spheres', 'hsu-2013-trapped-light', 'fan-2002-guided-resonances', 'martin-moreno-2001-hole-arrays', 'khorasaninejad-2016-metalens', 'capasso-2021-metalens-patent',
  ] },
  { id: 'fields-and-circuits', title: 'Fields and circuits', sources: ['bartlett-1985-displacement-current', 'milsom-2020-slow-capacitor', 'barker-2025-turning-dipole', 'pham-2021-magnetic-manipulation', 'nurge-2018-sphere-and-magnet', 'fujiwara-1990-team-7', 'burke-1988-slot-benchmark', 'team-15-slot', 'dodd-1968-probe-coil'] },
  { id: 'heat-in-rooms', title: 'Heat in rooms', sources: ['edsl-tas-13791', 'iso-13791-2012', 'cen-2007-en-15265', 'edsl-tas-15265', 'ashrae-140-addendum-c', 'walton-1983-tarp'] },
  { id: 'measurements', title: 'Measurements', sources: [
    'nicodemus-1976-radiation-measurements', 'woering-2026-raw-data-spectra', 'gil-2007-polarimetric-characterization', 'garcia-caurel-2013-ellipsometry',
    'mccrackin-1963-ellipsometry-thin-films', 'chiappisi-ellipsometry-data', 'nist-2021-scatmech-conventions', 'sabatke-2000-retardance-optimization', 'nicodemus-1977-reflectance-nomenclature',
    'barnes-1998-spectral-reflectance', 'hanssen-2001-integrating-sphere', 'labsphere-2017-integrating-sphere-guide', 'emva-2021-1288-linear',
    'nicodemus-1979-spectroradiometer-deconvolution', 'lino-da-silva-2005-bound-spectra', 'wyant-2011-phase-shifting', 'puckett-2021-422-million-q',
    'biasi-2022-interferometric-ringdown', 'van-dam-2018-quantum-yield-limits', 'brokmann-2004-radiative-nonradiative-rates', 'wahl-2009-tcspc',
    'vincent-2024-snompy', 'hammerschmidt-2017-bayesian-scatterometry',
  ] },
  { id: 'photovoltaics', title: 'Solar cells', sources: ['sturmberg-2014-nanowire-arrays', 'aspnes-1983-semiconductors', 'astm-g173-sunlight'] },
  { id: 'lasers', title: 'Lasers, gain and spin', sources: [
    'rozova-2012-vcsel-fem', 'camfr-vcsel-tutorial',
    'san-miguel-1995-vcsel-polarization', 'ziolkowski-1995-maxwell-bloch-fdtd', 'bloch-spin', 'tureci-2006-self-consistent-lasing', 'salt-foundation', 'wurtzite-spin', 'spin-exceptional', 'commercial-spin', 'mutual-spin', 'spin-lattice',
    'vcsel-thermal', 'vcsel-shape', 'vcsel-transformer', 'coupled-nanolaser-pulses', 'pcsel-transmitter', 'bic-flatband', 'moire-polariton', 'silicon-spin-photon',
  ] },
  { id: 'design-and-computing', title: 'Inverse design, learned models and photonic systems', sources: [
    'jensen-2011-topology-optimization', 'lin-2022-augmented-partial-factorization', 'apf', 'salt-design', 'physics-surrogate', 'diffusion-design', 'vcsel-neural', 'programmable-nonlinearity', 'microcomb-network',
  ] },
];
