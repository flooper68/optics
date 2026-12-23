import { DEFAULTS, type Kind, type Settings, type Structure } from './model';

export type SettingKey = keyof Settings;
export type Method = {
  id: string; name: string; short: string; family: 'Fourier' | 'Mesh and grid' | 'Scattering' | 'Approximation'; kinds: Kind[];
  /** Settings the method reads; the first one drives the convergence study. */
  uses: SettingKey[]; steps: number[]; defaults?: Partial<Record<Kind, Partial<Settings>>>;
  summary: string; watch: string; slow?: boolean; sources: string[];
};
export const SETTINGS: Record<SettingKey, { label: string; hint: string; min: number; max: number; step: number }> = {
  harmonics: { label: 'Harmonics', hint: 'Kept on each side of order 0, per axis', min: 0, max: 120, step: 1 },
  slices: { label: 'Slices', hint: 'Per layer with sloped or curved walls', min: 1, max: 400, step: 1 },
  resolution: { label: 'Resolution', hint: 'Cells or elements per wavelength in the material', min: 6, max: 120, step: 1 },
  pml: { label: 'Absorbing layer', hint: 'Thickness in wavelengths', min: 0.2, max: 3, step: 0.1 },
  padding: { label: 'Clearance', hint: 'Space around the structure, in wavelengths', min: 0.15, max: 3, step: 0.1 },
};
const x = { crossed: { harmonics: 4, slices: 8 } };
export const METHODS: Method[] = [
  { id: 'li', name: 'Fourier modal, Li’s rules', short: 'Li', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: x, sources: ['li-1996-fourier-factorization', 'li-1997-crossed-gratings'],
    summary: 'RCWA with the product rules that respect which field component jumps at a wall.', watch: 'Sloped walls become a staircase. TM on metal needs many slices and harmonics.' },
  { id: 'laurent', name: 'Fourier modal, Laurent’s rule', short: 'Laurent', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: x, sources: ['moharam-1981-rcwa', 'li-1996-fourier-factorization'],
    summary: 'The original RCWA product rule, kept to show what the later rules fixed.', watch: 'Converges slowly in TM, worst for metals.' },
  { id: 'normal', name: 'Fourier modal, normal vector', short: 'Normal vector', family: 'Fourier', kinds: ['crossed'], uses: ['harmonics', 'slices'], steps: [2, 3, 4, 5, 6, 7], defaults: x, sources: ['schuster-2007-normal-vector'],
    summary: 'Applies the inverse rule along the outline’s normal, so round and slanted plans are handled directly.', watch: 'Memory grows with the fourth power of the harmonics.' },
  { id: 'adaptive', name: 'Fourier modal, adaptive resolution', short: 'Adaptive', family: 'Fourier', kinds: ['grating'], uses: ['harmonics'], steps: [3, 5, 8, 12, 18, 26, 36], sources: ['granet-1999-adaptive-resolution'],
    summary: 'Stretches the coordinate so that more of the Fourier basis lands near the walls.', watch: 'Vertical walls only.' },
  { id: 'differential', name: 'Differential method', short: 'Differential', family: 'Fourier', kinds: ['grating'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26], sources: ['popov-2001-differential'],
    summary: 'Integrates Maxwell’s equations through the depth, with the wall slope built into the product rules.', watch: 'Can become unstable for weakly absorbing metals in TM.' },
  { id: 'exponential', name: 'Matrix exponential', short: 'Exponential', family: 'Fourier', kinds: ['grating'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26], sources: [],
    summary: 'Same Fourier equations as Li’s rules, solved by matrix exponentials instead of layer modes.', watch: 'Should match Li’s rules closely. A difference points to a numerical problem.' },
  { id: 'chandezon', name: 'Coordinate transformation (C method)', short: 'C method', family: 'Fourier', kinds: ['grating'], uses: ['harmonics'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: { grating: { harmonics: 20 } }, sources: ['chandezon-1980-coordinate'],
    summary: 'Flattens a single surface by a change of coordinates, so no slicing is needed.', watch: 'One continuous surface between two media only. Steep profiles lose accuracy.' },
  { id: 'aperiodic', name: 'Aperiodic Fourier modal', short: 'Aperiodic', family: 'Fourier', kinds: ['finite'], uses: ['harmonics', 'slices', 'pml'], steps: [10, 15, 20, 30, 40, 55], defaults: { finite: { harmonics: 30 } }, sources: ['silberstein-2001-aperiodic'],
    summary: 'Fourier modes in a window with absorbing sides, which makes one object look isolated.', watch: 'Metal in TM converges slowly. The window must leave room around the shapes.' },
  { id: 'fem', name: 'Finite elements', short: 'Finite elements', family: 'Mesh and grid', kinds: ['grating', 'finite'], uses: ['resolution', 'padding', 'pml'], steps: [8, 12, 18, 26, 38], sources: ['demesy-2013-fem-chapter', 'jin-2014-fem-electromagnetics'],
    summary: 'Curved quadratic triangles that follow the outlines, with finer elements at metal surfaces.', watch: 'Memory limits the mesh on large metal structures.' },
  { id: 'fdfd', name: 'Finite differences, one frequency', short: 'FDFD', family: 'Mesh and grid', kinds: ['grating', 'finite'], uses: ['resolution', 'padding', 'pml'], steps: [10, 14, 20, 28, 40, 56], sources: ['yee-1966-fdtd', 'berenger-1994-pml'],
    summary: 'Solves the staggered-grid equations at one wavelength, with averaged cells at the outlines.', watch: 'Second-order at best. TM on metal is slow, and sharp resonances shift.' },
  { id: 'fdtd', name: 'Finite differences in time', short: 'FDTD', family: 'Mesh and grid', kinds: ['grating', 'crossed'], uses: ['resolution', 'padding'], steps: [8, 10, 13, 17, 22], defaults: { grating: { resolution: 16 }, crossed: { resolution: 16, padding: 0.3 } }, slow: true, sources: ['yee-1966-fdtd', 'taflove-2005-computational-electrodynamics', 'berenger-1994-pml'],
    summary: 'Sends a pulse through the grid and reads the amplitudes at your wavelength.', watch: 'Slow. Absorbing media are matched at this wavelength only.' },
  { id: 'eme', name: 'Grid modes (eigenmode expansion)', short: 'Grid modes', family: 'Mesh and grid', kinds: ['grating'], uses: ['resolution', 'slices'], steps: [10, 14, 20, 28, 40], sources: [],
    summary: 'Layer modes found on a grid across the period instead of in a Fourier basis.', watch: 'Sloped walls become a staircase.' },
  { id: 'multipole', name: 'Multipole series', short: 'Multipole', family: 'Scattering', kinds: ['finite'], uses: [], steps: [], sources: ['waterman-1965-matrix-scattering'],
    summary: 'Exact series for circular cylinders in one uniform medium. The best reference when it applies.', watch: 'Circles only, all surroundings the same material.' },
  { id: 'boundary', name: 'Boundary elements', short: 'Boundary', family: 'Scattering', kinds: ['finite'], uses: ['resolution'], steps: [8, 12, 18, 26, 38], sources: ['maystre-2014-integral-method'],
    summary: 'Unknowns sit only on the outlines, and the open surroundings are exact.', watch: 'All surroundings must be the same material.' },
  { id: 'volume', name: 'Volume integral (coupled dipoles)', short: 'Volume', family: 'Scattering', kinds: ['finite'], uses: ['resolution'], steps: [8, 12, 16, 22, 30], sources: ['richmond-1965-dielectric-cylinder'],
    summary: 'Fills the object with small cells that radiate onto each other.', watch: 'Poor for metals in TM. All surroundings must be the same material.' },
  { id: 'effective', name: 'Effective medium', short: 'Effective medium', family: 'Approximation', kinds: ['grating', 'crossed'], uses: ['slices'], steps: [], sources: [],
    summary: 'Replaces each slice with an average material.', watch: 'Only for periods far below the wavelength. It has no diffraction orders.' },
  { id: 'beam', name: 'Beam propagation', short: 'Beam', family: 'Approximation', kinds: ['grating'], uses: ['harmonics', 'slices'], steps: [], sources: ['feit-1978-graded-index-fibers', 'goodman-2017-fourier-optics'],
    summary: 'Follows a forward scalar wave with alternating phase and diffraction steps.', watch: 'No reflection and no polarization. Useful for weak index contrast.' },
];
export const getMethod = (id: string) => METHODS.find(m => m.id === id);
export const methodsFor = (kind: Kind) => METHODS.filter(m => m.kinds.includes(kind));
export const FAMILIES = ['Fourier', 'Mesh and grid', 'Scattering', 'Approximation'] as const;
export function settingsFor(method: Method, kind: Kind, custom: Partial<Settings> = {}): Settings {
  const s = { ...DEFAULTS, ...method.defaults?.[kind], ...custom }; if (kind === 'crossed') s.harmonics = Math.min(9, s.harmonics); return s;
}
/** Reasons a method cannot take this structure, known before any calculation. */
export function blocker(method: Method, s: Structure): string | null {
  const shapes = s.layers.flatMap(l => l.shapes); const vertical = shapes.every(q => (s.kind === 'crossed' || q.profile === 'trapezoid') && q.width === q.topWidth && q.skew === 0);
  const same = [s.substrate, ...s.layers.map(l => l.material)].every(m => m === s.superstrate);
  if (method.id === 'adaptive' && !vertical) return 'Needs vertical walls.';
  if (s.kind === 'finite' && !shapes.length) return 'Add a shape first: a uniform stack does not scatter.';
  if (method.family === 'Scattering' && !same) return 'Needs the same material everywhere around the shapes.';
  if (method.id === 'multipole' && !shapes.every(q => { const l = s.layers.find(v => v.shapes.includes(q))!; return q.profile === 'ellipse' && Math.abs(q.width - l.thickness) < 1e-6; })) return 'Needs circles: ellipses as wide as their layer is thick.';
  if (method.id === 'li' && s.kind === 'crossed' && s.latticeAngle !== 90) return 'Written for rectangular lattices. Use the normal-vector rule.';
  if (method.id === 'fdtd' && s.kind === 'crossed' && s.latticeAngle !== 90) return 'The grid needs a rectangular lattice.';
  if (method.id === 'chandezon') { const l = s.layers.filter(v => v.thickness > 0); if (l.length !== 1 || l[0].shapes.length !== 1 || l[0].material !== s.superstrate || l[0].shapes[0].material !== s.substrate) return 'Needs one layer whose single shape continues the substrate into the superstrate.';
    const q = l[0].shapes[0]; if (q.profile === 'ellipse' || Math.abs(q.width - s.period) > 1e-6 * s.period || (q.profile === 'trapezoid' && q.topWidth > 0)) return 'Needs a sine or triangle as wide as the period.'; }
  return null;
}
