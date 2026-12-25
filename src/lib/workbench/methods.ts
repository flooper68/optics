import { DEFAULTS, isAlone, isSolid, type Kind, type Settings, type Structure } from './model';
import { isSphere } from './edit';

export type SettingKey = keyof Settings;
export type Method = {
  id: string; name: string; short: string; family: 'Fourier' | 'Mesh and grid' | 'Scattering' | 'Approximation'; kinds: Kind[];
  /** Settings the method reads; the first one drives the convergence study. */
  uses: SettingKey[]; steps: number[]; defaults?: Partial<Record<Kind, Partial<Settings>>>;
  summary: string; watch: string; slow?: boolean; sources: string[];
  /** What is different for structures in three dimensions. */
  solid?: Partial<Pick<Method, 'uses' | 'steps' | 'summary' | 'watch' | 'sources'>> & { /** Most harmonics per axis; memory grows with the fourth power. */ most?: number };
};
export const SETTINGS: Record<SettingKey, { label: string; hint: string; min: number; max: number; step: number }> = {
  harmonics: { label: 'Harmonics', hint: 'Kept on each side of order 0, per axis', min: 0, max: 120, step: 1 },
  slices: { label: 'Slices', hint: 'Per layer with sloped or curved walls', min: 1, max: 400, step: 1 },
  resolution: { label: 'Resolution', hint: 'Cells or elements per wavelength in the material', min: 6, max: 120, step: 1 },
  pml: { label: 'Absorbing layer', hint: 'Thickness in wavelengths', min: 0.2, max: 3, step: 0.1 },
  padding: { label: 'Clearance', hint: 'Space around the structure, in wavelengths', min: 0.15, max: 3, step: 0.1 },
};
const x = { crossed: { harmonics: 4, slices: 8 } }, few = [2, 3, 4, 5, 6, 7], grid = { crossed: { resolution: 12, padding: 0.3 }, body: { resolution: 12, padding: 0.3 } };
export const METHODS: Method[] = [
  { id: 'li', name: 'Fourier modal, Li’s rules', short: 'Li', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: x, sources: ['li-1996-fourier-factorization', 'li-1997-crossed-gratings'],
    summary: 'RCWA with the product rules that respect which field component jumps at a wall.', watch: 'Sloped walls become a staircase. TM on metal needs many slices and harmonics.',
    solid: { steps: few, watch: 'Sloped walls become a staircase. Rectangular lattices only, and round outlines become a staircase too.' } },
  { id: 'laurent', name: 'Fourier modal, Laurent’s rule', short: 'Laurent', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: x, sources: ['moharam-1981-rcwa', 'li-1996-fourier-factorization'],
    summary: 'The original RCWA product rule, kept to show what the later rules fixed.', watch: 'Converges slowly in TM, worst for metals.',
    solid: { steps: few } },
  { id: 'normal', name: 'Fourier modal, normal vector', short: 'Normal vector', family: 'Fourier', kinds: ['crossed'], uses: ['harmonics', 'slices'], steps: [2, 3, 4, 5, 6, 7], defaults: x, sources: ['schuster-2007-normal-vector'],
    summary: 'Applies the inverse rule along the outline’s normal, so round and slanted plans are handled directly.', watch: 'Memory grows with the fourth power of the harmonics.' },
  { id: 'adaptive', name: 'Fourier modal, adaptive resolution', short: 'Adaptive', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: { crossed: { harmonics: 5, slices: 8 } }, sources: ['granet-1999-adaptive-resolution'],
    summary: 'Stretches the coordinate so that more of the Fourier basis lands near the walls.', watch: 'Vertical walls only.',
    solid: { most: 10, uses: ['harmonics', 'slices'], steps: [5, 6, 7, 8, 9], summary: 'Stretches x and y so that more of the Fourier basis lands near the walls.', watch: 'Rectangular lattices only. Every new wall position needs harmonics of its own, so slopes and round outlines gain less.' } },
  { id: 'differential', name: 'Differential method', short: 'Differential', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26], defaults: x, sources: ['popov-2001-differential'],
    summary: 'Integrates Maxwell’s equations through the depth, with the wall slope built into the product rules.', watch: 'Metals in TM converge slowly, and the result can wander.',
    solid: { most: 6, steps: [2, 3, 4, 5, 6], summary: 'Integrates Maxwell’s equations through the depth with the outline’s true slope in the product rules, so no staircase is needed.', watch: 'Slower than the layer methods for vertical walls.' } },
  { id: 'exponential', name: 'Matrix exponential', short: 'Exponential', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics', 'slices'], steps: [3, 5, 8, 12, 18, 26], defaults: x, sources: [],
    summary: 'Same Fourier equations as Li’s rules, solved by matrix exponentials instead of layer modes.', watch: 'Should match Li’s rules closely. A difference points to a numerical problem.',
    solid: { most: 9, steps: few, summary: 'Takes the cosine and the sine of the layer matrix from their series and carries the field up in thin steps. No layer modes are calculated.', watch: 'Uses Li’s rules for rectangles and the normal-vector rule for other shapes, and should match them closely.', sources: ['park-2026-mode-free-rcwa'] } },
  { id: 'chandezon', name: 'Coordinate transformation (C method)', short: 'C method', family: 'Fourier', kinds: ['grating', 'crossed'], uses: ['harmonics'], steps: [3, 5, 8, 12, 18, 26, 36], defaults: { grating: { harmonics: 20 }, crossed: { harmonics: 5 } }, sources: ['chandezon-1980-coordinate'],
    summary: 'Flattens a single surface by a change of coordinates, so no slicing is needed.', watch: 'One continuous surface between two media only. Steep profiles lose accuracy.',
    solid: { most: 6, steps: [2, 3, 4, 5, 6], watch: 'One surface between two media, with walls that slope outwards. Steep profiles lose accuracy.' } },
  { id: 'aperiodic', name: 'Aperiodic Fourier modal', short: 'Aperiodic', family: 'Fourier', kinds: ['finite', 'body'], uses: ['harmonics', 'slices', 'pml'], steps: [10, 15, 20, 30, 40, 55], defaults: { finite: { harmonics: 30 }, body: { harmonics: 8, slices: 8 } }, sources: ['silberstein-2001-aperiodic'],
    summary: 'Fourier modes in a window with absorbing sides, which makes one object look isolated.', watch: 'Metal in TM converges slowly. The window must leave room around the shapes.',
    solid: { most: 10, uses: ['harmonics', 'slices'], steps: [7, 8, 10], summary: 'Layer modes in a window with absorbing sides, built from polynomials that meet at the walls of the objects. Objects may stand on or in layers.', watch: 'Good for dielectrics with vertical walls. Pointed shapes and metals need more functions than fit here.', sources: ['silberstein-2001-aperiodic', 'edee-2018-polynomial-modal'] } },
  { id: 'fem', name: 'Finite elements', short: 'Finite elements', family: 'Mesh and grid', kinds: ['grating', 'finite', 'crossed', 'body'], uses: ['resolution', 'padding', 'pml'], steps: [8, 12, 18, 26, 38], defaults: { crossed: { resolution: 10, padding: 0.3 }, body: { resolution: 8, padding: 0.3 } }, sources: ['demesy-2013-fem-chapter', 'jin-2014-fem-electromagnetics'],
    summary: 'Curved quadratic triangles that follow the outlines, with finer elements at metal surfaces.', watch: 'Memory limits the mesh on large metal structures.',
    solid: { steps: [8, 10, 12, 15], summary: 'Third-order edge elements on bricks that bend to follow the outlines. An iterative solver works on layer problems that are inverted exactly.', watch: 'Round outlines take more solver steps than flat ones. Rectangular lattices only.' } },
  { id: 'fdfd', name: 'Finite differences, one frequency', short: 'FDFD', family: 'Mesh and grid', kinds: ['grating', 'finite', 'crossed', 'body'], uses: ['resolution', 'padding', 'pml'], steps: [10, 14, 20, 28, 40, 56], defaults: grid, sources: ['yee-1966-fdtd', 'berenger-1994-pml'],
    summary: 'Solves the staggered-grid equations at one wavelength, with averaged cells at the outlines.', watch: 'Second-order at best. TM on metal is slow, and sharp resonances shift.',
    solid: { steps: [8, 11, 15, 20], watch: 'Second-order at best. Curved metal surfaces are poor on this grid.' } },
  { id: 'fdtd', name: 'Finite differences in time', short: 'FDTD', family: 'Mesh and grid', kinds: ['grating', 'crossed', 'body'], uses: ['resolution', 'padding'], steps: [8, 10, 13, 17, 22], defaults: { ...grid, grating: { resolution: 16 } }, slow: true, sources: ['yee-1966-fdtd', 'taflove-2005-computational-electrodynamics', 'berenger-1994-pml'],
    summary: 'Sends a pulse through the grid and reads the amplitudes at your wavelength.', watch: 'Slow. Absorbing media are matched at this wavelength only.',
    solid: { steps: [8, 10, 13, 17] } },
  { id: 'eme', name: 'Grid modes (eigenmode expansion)', short: 'Grid modes', family: 'Mesh and grid', kinds: ['grating', 'crossed'], uses: ['resolution', 'slices'], steps: [10, 14, 20, 28, 40], defaults: x, sources: [],
    summary: 'Layer modes found on a grid across the period instead of in a Fourier basis.', watch: 'Sloped walls become a staircase.',
    solid: { most: 10, uses: ['harmonics', 'slices'], steps: few, summary: 'Layer modes from finite elements across the cell instead of a Fourier basis. The elements meet at the walls.', watch: 'Rectangular lattices only. Sloped walls become a staircase.' } },
  { id: 'multipole', name: 'Multipole series', short: 'Multipole', family: 'Scattering', kinds: ['finite', 'body'], uses: [], steps: [], sources: ['waterman-1965-matrix-scattering'],
    summary: 'Exact series for circular cylinders in one uniform medium. The best reference when it applies.', watch: 'Circles only, all surroundings the same material.',
    solid: { summary: 'Exact series for spheres and spheres with a core, one or many, in one uniform medium. The best reference when it applies.', watch: 'Spheres only, all surroundings the same material.', sources: ['bohren-1998-small-particles', 'waterman-1965-matrix-scattering'] } },
  { id: 'boundary', name: 'Boundary elements', short: 'Boundary', family: 'Scattering', kinds: ['finite', 'body'], uses: ['resolution'], steps: [8, 12, 18, 26, 38], defaults: { body: { resolution: 8 } }, sources: ['maystre-2014-integral-method'],
    summary: 'Unknowns sit only on the outlines, and the open surroundings are exact.', watch: 'All surroundings must be the same material.',
    solid: { steps: [5, 8, 11, 14], summary: 'Electric and magnetic currents on triangles that cover the surfaces. The open surroundings are exact, and metals are no harder than glass.', watch: 'All surroundings must be the same material, and shapes must not touch. At most 720 triangles.', sources: ['rao-1982-rwg', 'maystre-2014-integral-method'] } },
  { id: 'volume', name: 'Volume integral (coupled dipoles)', short: 'Volume', family: 'Scattering', kinds: ['finite', 'body'], uses: ['resolution'], steps: [8, 12, 16, 22, 30], defaults: { body: { resolution: 10 } }, sources: ['richmond-1965-dielectric-cylinder'],
    summary: 'Fills the object with small cells that radiate onto each other.', watch: 'Poor for metals in TM. All surroundings must be the same material.',
    solid: { steps: [6, 8, 11, 15], summary: 'Fills the object with small cubes that radiate onto each other. A fast Fourier transform with a smooth kernel adds up all pairs at once.', watch: 'Poor for metals. All surroundings must be the same material.', sources: ['vico-2016-truncated-kernels', 'yurkin-2006-dda-convergence'] } },
  { id: 'effective', name: 'Effective medium', short: 'Effective medium', family: 'Approximation', kinds: ['grating', 'crossed'], uses: ['slices'], steps: [], sources: [],
    summary: 'Replaces each slice with an average material.', watch: 'Only for periods far below the wavelength. It has no diffraction orders.' },
  { id: 'beam', name: 'Beam propagation', short: 'Beam', family: 'Approximation', kinds: ['grating', 'crossed', 'body'], uses: ['harmonics', 'slices'], steps: [], defaults: { crossed: { resolution: 12, slices: 24 }, body: { resolution: 12, slices: 24 } }, sources: ['feit-1978-graded-index-fibers', 'goodman-2017-fourier-optics'],
    summary: 'Follows a forward scalar wave with alternating phase and diffraction steps.', watch: 'No reflection and no polarization. Useful for weak index contrast.',
    solid: { uses: ['resolution'] } },
];
const both = new Map<string, Method>();
/** A method by its id. With the kind of a structure it describes the version that calculates it. */
export function getMethod(id: string, kind?: Kind): Method | undefined {
  const m = METHODS.find(v => v.id === id); if (!m?.solid || !kind || !isSolid(kind)) return m; const own = both.get(id) ?? { ...m, ...m.solid } as Method; both.set(id, own); return own;
}
export const methodsFor = (kind: Kind) => METHODS.filter(m => m.kinds.includes(kind)).map(m => getMethod(m.id, kind)!);
export const FAMILIES = ['Fourier', 'Mesh and grid', 'Scattering', 'Approximation'] as const;
/** Largest value of a setting. */
export const most = (m: Method, kind: Kind, key: SettingKey) => key === 'harmonics' && isSolid(kind) ? METHODS.find(v => v.id === m.id)?.solid?.most ?? 9 : SETTINGS[key].max;
export function settingsFor(method: Method, kind: Kind, custom: Partial<Settings> = {}): Settings {
  const s = { ...DEFAULTS, ...method.defaults?.[kind], ...custom }; s.harmonics = Math.min(most(method, kind, 'harmonics'), s.harmonics); return s;
}
/** Reasons a method cannot take this structure, known before any calculation. */
export function blocker(method: Method, s: Structure): string | null {
  const shapes = s.layers.flatMap(l => l.shapes); const solid = isSolid(s.kind), vertical = shapes.every(q => q.profile === 'trapezoid' && q.width === q.topWidth && q.skew === 0);
  const same = [s.substrate, ...s.layers.map(l => l.material)].every(m => m === s.superstrate);
  if (method.id === 'adaptive' && !solid && !vertical) return 'Needs vertical walls.';
  if (isAlone(s.kind) && !shapes.length) return 'Add a shape first: a uniform stack does not scatter.';
  if (method.family === 'Scattering' && !same) return 'Needs the same material everywhere around the shapes.';
  if (method.id === 'multipole' && solid) return s.layers.every(l => l.shapes.every(q => isSphere(q, l.thickness))) ? null : 'Needs spheres: round shapes as wide and deep as they are high.';
  if (method.id === 'multipole' && !shapes.every(q => { const l = s.layers.find(v => v.shapes.includes(q))!; return q.profile === 'ellipse' && Math.abs(q.width - l.thickness) < 1e-6; })) return 'Needs circles: ellipses as wide as their layer is thick.';
  if (s.kind === 'crossed' && s.latticeAngle !== 90) { if (method.id === 'li') return 'Written for rectangular lattices. Use the normal-vector rule.'; if (['adaptive', 'eme', 'fem', 'fdfd', 'fdtd'].includes(method.id)) return 'Needs a rectangular lattice.'; }
  if (method.id === 'chandezon' && solid) { const l = s.layers.filter(v => v.thickness > 0); return l.length !== 1 || !l[0].shapes.length || l[0].material !== s.superstrate || l[0].shapes.some(q => q.material !== s.substrate || q.profile === 'ellipse' || q.height !== undefined || q.profile === 'trapezoid' && (q.topWidth >= q.width || q.topDepth >= q.depth)) ? 'Needs one layer whose shapes continue the substrate and get narrower towards the top.' : null; }
  if (method.id === 'chandezon') { const l = s.layers.filter(v => v.thickness > 0); if (l.length !== 1 || l[0].shapes.length !== 1 || l[0].material !== s.superstrate || l[0].shapes[0].material !== s.substrate) return 'Needs one layer whose single shape continues the substrate into the superstrate.';
    const q = l[0].shapes[0]; if (q.profile === 'ellipse' || Math.abs(q.width - s.period) > 1e-6 * s.period || (q.profile === 'trapezoid' && q.topWidth > 0)) return 'Needs a sine or triangle as wide as the period.'; }
  return null;
}
