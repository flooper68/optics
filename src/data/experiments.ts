export type Experiment = { id: string; title: string; detail: string; spec: string; symbol: string };
/** Catalogue in reading order. `id` is the page name under /experiments/. */
export const experimentGroups: { id: string; title: string; experiments: Experiment[] }[] = [
  { id: 'foundations', title: 'Foundations', experiments: [
    { id: 'interface', title: 'Light at an Interface', detail: 'Fresnel reflection and transmission, Brewster angle and total internal reflection.', spec: 'Fresnel · TE / TM', symbol: '↘ | ↗' },
    { id: 'thin-film', title: 'Thin-Film Interference', detail: 'Coherent optical films, antireflection coatings and depth fields.', spec: 'Scattering composition · TE / TM', symbol: '▱' },
    { id: 'matrix-methods', title: 'Transfer and Scattering Matrices', detail: 'Inspect interface and propagation matrices and their numerical conditioning.', spec: 'Wave matrices · stable scattering', symbol: '[ M ]' },
  ] },
  { id: 'materials', title: 'Materials', experiments: [
    { id: 'material-models', title: 'Lorentz and Drude Models', detail: 'Bound oscillators, free carriers, damping and complex optical response.', spec: 'Passive analytic materials', symbol: 'ε(ω)' },
    { id: 'kramers-kronig', title: 'Kramers–Kronig Relations', detail: 'Causality, finite spectral windows and reconstruction from an assumed response.', spec: 'Principal-value quadrature', symbol: 'P ∫' },
    { id: 'material-builder', title: 'Material Builder', detail: 'Compose, save and transfer passive oscillator materials.', spec: 'Reusable material models', symbol: 'Σ χ' },
    { id: 'material-library', title: 'Material Library', detail: 'Versioned optical constants, source conditions and valid spectral ranges.', spec: 'Sourced datasets · no extrapolation', symbol: 'n + ik' },
  ] },
  { id: 'layered-structures', title: 'Layered structures', experiments: [
    { id: 'layer-stack', title: 'Layer-Stack Builder', detail: 'Compose uniform layers from shared materials and calculate spectra and fields.', spec: 'Coherent stacks · 100 layers', symbol: '▱ ▱' },
    { id: 'bragg-mirrors', title: 'Bragg Mirrors', detail: 'Repeated dielectric layers, quarter-wave mirrors and finite reflection bands.', spec: 'Finite AB stacks', symbol: 'AB AB' },
    { id: 'cavities', title: 'Defect Modes and Optical Cavities', detail: 'Bragg-mirror spacers, localized resonances and spectral refinement.', spec: 'Passive coherent cavities', symbol: '| · |' },
  ] },
  { id: 'periodic-structures', title: 'Periodic structures', experiments: [
    { id: 'rcwa', title: '1D grating diffraction', detail: 'Coherent RCWA for a lamellar grating, with a contextual geometry editor, TE/TM diffraction efficiencies and Gaussian angular-spectrum fields.', spec: '1D RCWA · TE / TM · fields & beams', symbol: '↘ ↓ ↙' },
    { id: 'rcwa-2d', title: '2D periodic grating diffraction', detail: 'Full-vector RCWA for a rectangular pillar lattice, with a contextual geometry editor, polarization-resolved diffraction and electric-field reconstruction.', spec: 'Vector RCWA · 2D periodicity · 3D fields', symbol: '▥ ▥ ▥' },
    { id: 'rcwa-incoherent', title: 'Coherence in periodic multilayers', detail: 'Compare coherent fringes, thickness averaging and incoherent returns using original dispersion tables.', spec: 'Coherence · complex permittivity · absorption', symbol: 'Σ |E|²' },
  ] },
];
export const experiments = experimentGroups.flatMap(group => group.experiments);
export const experimentHref = (id: string) => `/experiments/${id}/`;
