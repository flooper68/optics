export type Experiment = { id: string; /** The day its page was added, as YYYY-MM-DD. */ added: string; title: string; detail: string; spec: string; symbol: string };
/** Catalogue in reading order: pages that repeat a paper come first. `id` is the page name under /experiments/. */
export const experimentGroups: { id: string; title: string; detail: string; experiments: Experiment[] }[] = [
  { id: 'mirrors', title: 'Mirrors', detail: 'Five papers on mirrors made of thin layers, bars and stacked rods.', experiments: [
    { id: 'omnidirectional-mirror', added: '2026-12-24', title: 'A Mirror for Every Angle', detail: 'Nine layers without any metal that reflect heat from every direction.', spec: 'Fink et al., Science 1998', symbol: '↘ ↙' },
    { id: 'cooling-mirror', added: '2026-12-24', title: 'A Mirror That Cools Itself', detail: 'Seven layers on silver that stay colder than the air in full sunlight.', spec: 'Raman et al., Nature 2014', symbol: '☀ ↗' },
    { id: 'woodpile', added: '2026-12-24', title: 'A Crystal That Blocks Light', detail: 'Crossed silicon rods, mostly air, that let 1% of the light through.', spec: 'Lin et al., Nature 1998', symbol: '▤ ▥' },
    { id: 'broadband-grating', added: '2026-12-24', title: 'A Thin Grating as a Mirror', detail: 'Half a micrometre of silicon bars that reflects 99% over 300 nm of wavelength.', spec: 'Mateus et al., 2004', symbol: '▮ ▮' },
    { id: 'grating-mirror', added: '2026-12-24', title: 'Grating Mirrors', detail: 'One row of silicon bars that reflects as well as a stack of sixty layers.', spec: 'High-contrast grating · TE / TM', symbol: '▮ ▮ ▮' },
  ] },
  { id: 'colour', title: 'Colour and absorption', detail: 'Three papers on surfaces that make a colour, or take one away.', experiments: [
    { id: 'butterfly-wing', added: '2026-12-25', title: 'The Blue of a Butterfly', detail: 'A wing without blue dye whose thin lamellae send blue light out to both sides.', spec: 'Gralak et al., Optics Express 2001', symbol: '╞ ╡ ╞' },
    { id: 'germanium-coating', added: '2026-12-25', title: 'Colour from a Very Thin Film', detail: 'Fifteen nanometres of germanium on gold that keep four fifths of red light.', spec: 'Kats et al., Nature Materials 2013', symbol: '▔ Au' },
    { id: 'perfect-absorber', added: '2026-12-25', title: 'Gold That Swallows Light', detail: 'Small gold discs above a gold mirror that reflect almost nothing at one colour.', spec: 'Tittl et al., ACS Nano 2014', symbol: '▬ ▬ ▬' },
  ] },
  { id: 'trapped', title: 'Trapped light', detail: 'Six papers on light that stays in a film, a ball or a pillar for a while.', experiments: [
    { id: 'tiny-holes', added: '2026-12-24', title: 'Light Through Tiny Holes', detail: 'A silver film whose holes take up 14% of it, and which lets 87% of the light through.', spec: 'Martín-Moreno et al., PRL 2001', symbol: '▫ → ▫' },
    { id: 'trapped-light', added: '2026-12-24', title: 'Light That Cannot Leave', detail: 'A film with holes from which light should leak, and at one angle does not.', spec: 'Hsu et al., Nature 2013', symbol: '◦ ⇄ ◦' },
    { id: 'guided-resonance', added: '2026-12-24', title: 'How Long a Film Holds Light', detail: 'Small holes keep light in a silicon film for longer, and one simple formula gives the whole curve.', spec: 'Fan & Joannopoulos, PRB 2002', symbol: '◦ ⟳ ◦' },
    { id: 'crystal-slab', added: '2026-12-24', title: 'Photonic Crystal Slab', detail: 'Light trapped in a film with holes, and the narrow resonance that it leaves in the reflection.', spec: 'Guided resonance · Fano line', symbol: '◦ ◦ ◦' },
    { id: 'micropillar-cavity', added: '2026-12-25', title: 'A Pillar That Holds Light', detail: 'A pillar one micrometre wide that holds light and makes a light source inside it faster.', spec: 'Gérard, Moreau et al., 1998 to 2002', symbol: '▯ ⟳' },
    { id: 'magnetic-sphere', added: '2026-12-24', title: 'A Magnetic Sphere of Silicon', detail: 'A tiny ball without iron that answers to the magnetic field of light.', spec: 'García-Etxarri et al., 2011', symbol: '◯ H' },
  ] },
  { id: 'devices', title: 'Devices', detail: 'Whole devices from papers, with the numbers they print.', experiments: [
    { id: 'flat-lens', added: '2026-12-24', title: 'A Flat Lens of Tiny Fins', detail: 'Fins 600 nm high that bend light by the way they are turned.', spec: 'Khorasaninejad et al., Science 2016', symbol: '❘ ╱ ─ ╲' },
    { id: 'vcsel', added: '2026-12-24', title: 'Surface-Emitting Laser', detail: 'A whole laser of 115 layers: its colour, the light it holds, and the gain it needs.', spec: 'Modes · threshold', symbol: '⊜ ↑' },
    { id: 'solar-cell', added: '2026-12-24', title: 'Nanowire Solar Cell', detail: 'Wires that turn more sunlight into current than a solid film with four times the material.', spec: 'Absorption · AM1.5 sunlight', symbol: '☼ |||' },
  ] },
  { id: 'beyond-light', title: 'Beyond light', detail: 'Other physics, solved in space and in time.', experiments: [
    { id: 'capacitor', added: '2026-12-26', title: 'A Capacitor Is Switched On', detail: 'The first six nanoseconds after the switch closes: a wave arrives, runs to and fro, and leaves an even field.', spec: 'Maxwell’s equations in space and time', symbol: '─ ┤├ ─' },
    { id: 'spinning-magnet', added: '2026-12-26', title: 'A Spinning Magnet', detail: 'A wheel of magnets turns above copper, and the copper is pushed away and along, though nothing touches it.', spec: 'Barker et al., 2025 · currents in metal', symbol: '⟳ ▭' },
    { id: 'heat-wave', added: '2026-12-28', title: 'A Room in a Heat Wave', detail: 'Two rooms on the same hot day with the same fresh air at night. One reaches 30 °C and the other stays below 27.', spec: 'ISO 13791 · heat in walls, air and sun', symbol: '☼ ⌂' },
    { id: 'coil-crack', added: '2026-12-28', title: 'A Coil Finds a Crack', detail: 'A coil glides over an aluminium plate. The currents in the metal bend around a thin slot, and the coil feels it.', spec: 'Burke, 1988 · TEAM problem 15', symbol: '◎ ╻' },
  ] },
  { id: 'methods', title: 'Methods', detail: 'How the calculations for gratings and light sources work.', experiments: [
    { id: 'rcwa', added: '2026-12-22', title: '1D grating diffraction', detail: 'Draw a line grating and compare RCWA with other methods: diffraction efficiencies, fields and convergence.', spec: '1D RCWA · TE / TM · absorption', symbol: '↘ ↓ ↙' },
    { id: 'rcwa-2d', added: '2026-12-22', title: '2D periodic grating diffraction', detail: 'Full-vector RCWA for pillars and holes on a lattice, with three factorization rules side by side.', spec: 'Vector RCWA · 2D periodicity', symbol: '▥ ▥ ▥' },
    { id: 'rcwa-incoherent', added: '2026-12-22', title: 'Coherence in periodic multilayers', detail: 'Compare coherent fringes, thickness averaging and incoherent returns using original dispersion tables.', spec: 'Coherence · complex permittivity · absorption', symbol: 'Σ |E|²' },
    { id: 'dipoles', added: '2026-12-24', title: 'Dipoles in a Laser', detail: 'Where the first light comes from, how much of it there is, and in which direction it leaves.', spec: 'Dipole sheet · spontaneous emission', symbol: '↕ )))' },
  ] },
  { id: 'basics', title: 'Basics', detail: 'Interfaces, films, materials and stacks, one idea per page, and twenty devices to start from.', experiments: [
    { id: 'interface', added: '2026-12-22', title: 'Light at an Interface', detail: 'Fresnel reflection and transmission, Brewster angle and total internal reflection.', spec: 'Fresnel · TE / TM', symbol: '↘ | ↗' },
    { id: 'thin-film', added: '2026-12-22', title: 'Thin-Film Interference', detail: 'Coherent optical films, antireflection coatings and depth fields.', spec: 'Coherent films · TE / TM', symbol: '▱' },
    { id: 'matrix-methods', added: '2026-12-22', title: 'Transfer and Scattering Matrices', detail: 'Inspect interface and propagation matrices and their numerical conditioning.', spec: 'Wave matrices · stable scattering', symbol: '[ M ]' },
    { id: 'layer-stack', added: '2026-12-22', title: 'Layer-Stack Builder', detail: 'Compose uniform layers from shared materials and calculate spectra and fields.', spec: 'Coherent stacks · 300 layers', symbol: '▱ ▱' },
    { id: 'bragg-mirrors', added: '2026-12-22', title: 'Bragg Mirrors', detail: 'Repeated dielectric layers, quarter-wave mirrors and finite reflection bands.', spec: 'Finite AB stacks', symbol: 'AB AB' },
    { id: 'cavities', added: '2026-12-22', title: 'Defect Modes and Optical Cavities', detail: 'Bragg-mirror spacers, localized resonances and the field inside.', spec: 'Passive coherent cavities', symbol: '| · |' },
    { id: 'material-models', added: '2026-12-22', title: 'Lorentz and Drude Models', detail: 'Bound oscillators, free carriers, damping and complex optical response.', spec: 'Passive analytic materials', symbol: 'ε(ω)' },
    { id: 'kramers-kronig', added: '2026-12-22', title: 'Kramers–Kronig Relations', detail: 'Causality, finite spectral windows and refraction rebuilt from absorption.', spec: 'Principal-value quadrature', symbol: 'P ∫' },
    { id: 'material-builder', added: '2026-12-22', title: 'Material Builder', detail: 'Compose a material from oscillators and use it in a film.', spec: 'Up to 12 oscillators', symbol: 'Σ χ' },
    { id: 'material-library', added: '2026-12-22', title: 'Material Library', detail: 'Versioned optical constants, source conditions and valid spectral ranges.', spec: 'Sourced datasets · no extrapolation', symbol: 'n + ik' },
    { id: 'templates', added: '2026-12-24', title: 'Twenty Device Templates', detail: 'Mirrors, filters, gratings, metasurfaces and resonators to open and change.', spec: 'Layers · gratings · patterns · objects', symbol: '4 × 5' },
  ] },
];
export const experiments = experimentGroups.flatMap(group => group.experiments);
/** "Good places to start" on the landing page. The first one gets the large card. */
export const featured = ['cooling-mirror', 'flat-lens', 'vcsel'].map(id => experiments.find(experiment => experiment.id === id)!);
/** The latest experiments first. Of two from the same day, the one further down the catalogue counts as newer. */
export const newest = (count: number) => [...experiments].reverse().sort((a, b) => b.added.localeCompare(a.added)).slice(0, count);
export const experimentHref = (id: string) => `/experiments/${id}/`;
