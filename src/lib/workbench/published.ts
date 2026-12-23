import { air, constant, layer, shape, uid, toScene, type Doc, type Run, type Settings, type Structure } from './model';

export type PublishedValue = { quantity: string; label: string; value: number; polarization?: 'TE' | 'TM'; note?: string };
export type Example = {
  id: string; title: string; detail: string; structure: Structure; runs: string[]; reference: string; /** Settings that differ from a method's defaults. */ settings?: Record<string, Partial<Settings>>;
  /** Printed results to compare with, and where they come from. */
  published?: { source: string; locator: string; values: PublishedValue[]; note?: string };
};
const base = { periodY: 800, latticeAngle: 90, theta: 0, phi: 0, psi: 0, polarization: 'TE' as const };
const root = (re: number, im: number) => { const m = Math.hypot(re, im); return [Math.sqrt((m + re) / 2), Math.sqrt((m - re) / 2)] as const; };
const metal = root(-44.9757, 2.9524), lossy = root(0.8125, 5.25), side = 1250 * Math.SQRT2;
const glass = constant('glass', 'Glass, n = 1.5', 1.5);

export const EXAMPLES: Example[] = [
  { id: 'rods', title: 'Dielectric rods', detail: 'Elliptic cylinders, close to a resonance in TE', runs: ['li', 'differential', 'fem', 'fdfd'], reference: 'fem',
    structure: { ...base, name: 'Dielectric rods', kind: 'grating', period: 800, wavelength: 600, theta: 20, superstrate: 'air', substrate: 'air', materials: [air, constant('rod', 'Rod, n = 1.4', 1.4)], layers: [layer(400, 'air', [shape('rod', 600, { profile: 'ellipse', topWidth: 0 })])] },
    published: { source: 'maystre-2014-integral-method', locator: 'table 4.6', values: [{ quantity: 't:0,0', label: 'Transmitted order 0', value: 0.2070, polarization: 'TE' }, { quantity: 't:0,0', label: 'Transmitted order 0', value: 0.8187, polarization: 'TM' }] } },
  { id: 'lamellar', title: 'Deep metal grating', detail: 'Square grooves as deep as the wavelength', runs: ['li', 'laurent', 'adaptive', 'fem'], reference: 'adaptive',
    structure: { ...base, name: 'Deep metal grating', kind: 'grating', polarization: 'TM', period: 1000, wavelength: 1000, theta: 30, superstrate: 'air', substrate: 'metal', materials: [air, constant('metal', 'Metal, ε = −44.98 + 2.95i', metal[0], metal[1], 6)], layers: [layer(1000, 'air', [shape('metal', 500)])] },
    published: { source: 'demesy-2013-fem-chapter', locator: 'table 5.1', values: [{ quantity: 'r:0,0', label: 'Reflected order 0', value: 0.8484781, polarization: 'TM' }, { quantity: 'r:-1,0', label: 'Reflected order −1', value: 0.7342789, polarization: 'TE', note: 'Printed as order 0. Every method here gives this value for order −1.' }] } },
  { id: 'sine', title: 'Aluminium sine surface', detail: 'Smooth relief, suited to coordinate transformation', runs: ['chandezon', 'li', 'fem', 'fdfd'], reference: 'chandezon', settings: { fem: { resolution: 14 } },
    structure: { ...base, name: 'Aluminium sine surface', kind: 'grating', period: 400, wavelength: 300, theta: 10, superstrate: 'air', substrate: 'al', materials: [air, constant('al', 'Aluminium, 4.2 + 21.5i', 4.2, 21.5, 6)], layers: [layer(100, 'air', [shape('al', 400, { profile: 'sine', topWidth: 0 })])] },
    published: { source: 'maystre-2014-integral-method', locator: 'table 4.4', values: [{ quantity: 'r:-1,0', label: 'Reflected order −1', value: 0.5204, polarization: 'TE' }, { quantity: 'R', label: 'Total reflection', value: 0.9655, polarization: 'TE' }, { quantity: 'r:-1,0', label: 'Reflected order −1', value: 0.4320, polarization: 'TM' }, { quantity: 'R', label: 'Total reflection', value: 0.9518, polarization: 'TM' }] } },
  { id: 'silver', title: 'Buried silver triangles', detail: '45° silver ridges under a dielectric', runs: ['fem', 'li', 'eme', 'fdfd'], reference: 'fem',
    structure: { ...base, name: 'Buried silver triangles', kind: 'grating', period: 900, wavelength: 600, superstrate: 'air', substrate: 'ag', materials: [air, constant('ag', 'Silver, 0.06 + 3.75i', 0.06, 3.75, 6), constant('d', 'Dielectric, n = 1.5', 1.5)], layers: [layer(350, 'd'), layer(450, 'd', [shape('ag', 900, { topWidth: 0 })])] },
    published: { source: 'maystre-2014-integral-method', locator: 'table 4.5', note: 'The source prints the silver index as 0.006 + 3.75i. That gives a total of 0.996, not 0.959. With 0.06 the TE values agree, so the example uses 0.06. In TM, order 0 is not reproduced: it differs by 0.02 to 0.03 and still changes slightly with the mesh.',
      values: [{ quantity: 'r:0,0', label: 'Reflected order 0', value: 0.5153, polarization: 'TE' }, { quantity: 'R', label: 'Total reflection', value: 0.9593, polarization: 'TE' }, { quantity: 'r:0,0', label: 'Reflected order 0', value: 0.6168, polarization: 'TM' }, { quantity: 'R', label: 'Total reflection', value: 0.9153, polarization: 'TM' }] } },
  { id: 'cylinder', title: 'Single absorbing cylinder', detail: 'One finite object with an exact solution', runs: ['multipole', 'boundary', 'fem', 'aperiodic', 'volume'], reference: 'multipole',
    structure: { ...base, name: 'Single absorbing cylinder', kind: 'finite', period: 900, wavelength: 632.8, superstrate: 'air', substrate: 'air', materials: [air, constant('c', 'Cylinder, 1.5 + 0.1i', 1.5, 0.1)], layers: [layer(300, 'air', [shape('c', 300, { profile: 'ellipse', topWidth: 0 })])] } },
  { id: 'checker', title: 'Dielectric checkerboard', detail: 'Rotated square posts, period 1.77 λ', runs: ['normal', 'li', 'laurent'], reference: 'normal',
    structure: { ...base, name: 'Dielectric checkerboard', kind: 'crossed', period: side, periodY: side, wavelength: 1000, psi: 45, superstrate: 'glass', substrate: 'air', materials: [air, glass], layers: [layer(1000, 'air', [shape('glass', side, { plan: 'diamond' })])] },
    published: { source: 'demesy-2013-fem-chapter', locator: 'table 5.4', note: 'The source uses the opposite sign for the polarization angle, so its (−1, −1) and (−1, +1) orders are swapped here.', values: [{ quantity: 't:0,0', label: 'Transmitted order (0, 0)', value: 0.17486 }, { quantity: 't:-1,0', label: 'Transmitted order (−1, 0)', value: 0.12860 }, { quantity: 't:-1,-1', label: 'Transmitted order (−1, −1)', value: 0.06196 }, { quantity: 't:-1,1', label: 'Transmitted order (−1, +1)', value: 0.04308 }, { quantity: 'R', label: 'Total reflection', value: 0.10040 }] } },
  { id: 'pyramid', title: 'Glass pyramids', detail: 'Tapered in both directions, conical incidence', runs: ['normal', 'li', 'fdtd'], reference: 'normal',
    structure: { ...base, name: 'Glass pyramids', kind: 'crossed', period: 1500, periodY: 1000, wavelength: 1533, theta: 30, phi: 45, superstrate: 'air', substrate: 'glass', materials: [air, glass], layers: [layer(250, 'air', [shape('glass', 1500, { topWidth: 0, depth: 1000, topDepth: 0 })])] },
    published: { source: 'demesy-2013-fem-chapter', locator: 'table 5.5, finite elements', values: [{ quantity: 'r:0,0', label: 'Reflected order (0, 0)', value: 0.01938 }, { quantity: 'r:-1,0', label: 'Reflected order (−1, 0)', value: 0.00251 }, { quantity: 't:0,0', label: 'Transmitted order (0, 0)', value: 0.96447 }, { quantity: 't:0,-1', label: 'Transmitted order (0, −1)', value: 0.00692 }, { quantity: 't:1,0', label: 'Transmitted order (+1, 0)', value: 0.00290 }] } },
  { id: 'holes', title: 'Holes in a lossy film', detail: 'Circular holes, absorbing layer on glass', runs: ['normal', 'li', 'laurent'], reference: 'normal',
    structure: { ...base, name: 'Holes in a lossy film', kind: 'crossed', period: 1000, periodY: 1000, wavelength: 500, superstrate: 'air', substrate: 'glass', materials: [air, glass, constant('film', 'Film, ε = 0.81 + 5.25i', lossy[0], lossy[1], 4)], layers: [layer(50, 'film', [shape('air', 500, { plan: 'ellipse' })])] },
    published: { source: 'demesy-2013-fem-chapter', locator: 'table 5.7', note: 'The source does not print the period, hole diameter or film thickness. 1000, 500 and 50 nm are assumed; the agreement supports them but does not prove them.', values: [{ quantity: 'r:0,0', label: 'Reflected order (0, 0)', value: 0.24415 }, { quantity: 'R', label: 'Total reflection', value: 0.26761 }, { quantity: 'T', label: 'Total transmission', value: 0.29110 }, { quantity: 'A', label: 'Loss', value: 0.44148 }] } },
  { id: 'crystal', title: 'Photonic crystal of rods', detail: 'Square lattice with a TM band gap (see Bands)', runs: ['normal', 'li'], reference: 'normal',
    structure: { ...base, name: 'Photonic crystal of rods', kind: 'crossed', period: 600, periodY: 600, wavelength: 1550, superstrate: 'air', substrate: 'air', materials: [air, constant('si', 'Rod, ε = 12', Math.sqrt(12), 0, 4)], layers: [layer(600, 'air', [shape('si', 240, { plan: 'ellipse' })])] } },
];
/** Printed band edges (a/λ) for the photonic-crystal example, from a 32 × 32 grid. */
export const PUBLISHED_GAP = { source: 'mpb-scheme-tutorial', lower: 0.282623311, upper: 0.419334799 };

export const runsOf = (ids: string[], settings: Example['settings'] = {}): Run[] => ids.map((method, slot) => ({ method, slot, settings: { ...settings[method] } }));
export function exampleDoc(id: string): Doc { const e = EXAMPLES.find(v => v.id === id) ?? EXAMPLES[0]; return { version: 1, structure: structuredClone(e.structure), runs: runsOf(e.runs, e.settings), reference: e.reference }; }
export function blankDoc(kind: Structure['kind']): Doc {
  const sub = { ...glass, id: uid('material') }; const crossed = kind === 'crossed', finite = kind === 'finite';
  return { version: 1, runs: runsOf(finite ? ['fem', 'fdfd'] : crossed ? ['normal', 'li'] : ['li', 'fem', 'fdfd']), reference: finite ? 'fem' : crossed ? 'normal' : 'li',
    structure: { ...base, name: finite ? 'New object' : crossed ? 'New 2D-periodic structure' : 'New grating', kind, period: finite ? 1200 : 700, periodY: 700, wavelength: 600, superstrate: 'air', substrate: sub.id, materials: [air, sub], layers: [layer(300, 'air', [shape(sub.id, 350)])] } };
}
const key = (s: Structure) => JSON.stringify({ ...toScene(s), polarization: 0, materials: 0, layers: s.layers.map(l => [l.thickness, l.shapes.map(q => [q.profile, q.plan, q.x, q.y, q.width, q.topWidth, q.skew, q.depth, q.topDepth])]), superstrate: 0, substrate: 0, indices: [s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])].map(id => s.materials.find(m => m.id === id)?.model) });
/** The example this structure still equals (polarization may differ), so printed values are only shown where they apply. */
export const matchExample = (s: Structure) => EXAMPLES.find(e => e.structure.kind === s.kind && key(e.structure) === key(s)) ?? null;
export const publishedFor = (e: Example | null, s: Structure) => e?.published?.values.filter(v => !v.polarization || s.kind === 'crossed' || v.polarization === s.polarization) ?? [];
