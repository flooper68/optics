/** For every method a case that suits it, and the same case with one thing changed that does not. scripts/measure-pairs.ts stores the errors, and the method pages show them. */
import { air, constant, layer, shape, type Settings, type Structure } from './model';
import { EXAMPLES } from './published';

export type Pair = {
  method: string;
  /** The usual settings, then finer ones: shows whether more effort helps. */
  settings: [Partial<Settings>, Partial<Settings>]; labels: [string, string];
  works: Side; fails: Side;
  /** The one thing that differs. */
  change: string;
  /** A method that does solve the case that fails. */
  instead: { method: string; settings: Partial<Settings> };
  /** Which of the two settings the picture of the field shows; the first one unless given. */
  show?: 1;
  /** What to say about the second case when the answer is right after all. */
  verdict?: string;
};
/** What one calculation gave: its error and time, or why the method declined the structure. */
export type PairRun = { error: number; ms: number; warning: string | null; /** What the program says when it lowered the setting to save memory. The pairs avoid such settings. */ lowered: string | null } | { refused: string };
export type Side = { title: string; structure: Structure; reference: { method: string; settings: Partial<Settings> } };
const example = (id: string, extra: Partial<Structure> = {}): Structure => ({ ...structuredClone(EXAMPLES.find(e => e.id === id)!.structure), ...extra });
const glass = constant('glass', 'Glass, n = 1.5', 1.5), silver = constant('ag', 'Silver, 0.06 + 4.2i', 0.06, 4.2, 6);
const rows = (name: string, extra: Partial<Structure>): Structure => ({ name, kind: 'grating', period: 700, periodY: 700, latticeAngle: 90, phi: 0, psi: 0, wavelength: 633, theta: 0, polarization: 'TM', superstrate: 'air', substrate: 'glass', layers: [], materials: [air, glass], ...extra });
const alone = (name: string, extra: Partial<Structure>): Structure => ({ ...rows(name, {}), kind: 'finite', substrate: 'air', ...extra });
const wire = (material: string, d: number, extra = {}) => shape(material, d, { profile: 'ellipse', topWidth: 0, ...extra });
const fem = (resolution: number) => ({ method: 'fem', settings: { resolution } }), exact = { method: 'multipole', settings: {} };
const harmonics = (a: number, b: number, extra: Partial<Settings> = {}): Pick<Pair, 'settings' | 'labels'> => ({ settings: [{ harmonics: a, ...extra }, { harmonics: b, ...extra }], labels: [`${a} harmonics`, `${b} harmonics`] });
const cells = (a: number, b: number): Pick<Pair, 'settings' | 'labels'> => ({ settings: [{ resolution: a }, { resolution: b }], labels: [`${a} cells per wavelength`, `${b} cells per wavelength`] });
const guide = (n: number) => rows(`Ridges, n = ${n}`, { substrate: 'air', theta: 0, period: 2000, materials: [air, constant('r', `Ridge, n = ${n}`, n)], layers: [layer(1000, 'air', [shape('r', 1000)])] });
const discs = (material: 'ag' | 'disc') => rows(material === 'ag' ? 'Silver discs' : 'Glass discs', { kind: 'crossed', polarization: 'TE', period: 300, periodY: 300, wavelength: 900, materials: [air, glass, material === 'ag' ? constant('ag', 'Silver at 900 nm, 0.04 + 6.4i', 0.04, 6.4, 6) : constant('disc', 'Disc, n = 2', 2, 0, 4)], layers: [layer(50, 'air', [shape(material, 150, { plan: 'ellipse' })])] });
const rods = (material: 'ag' | 'glass') => rows(material === 'ag' ? 'Silver rods' : 'Glass rods', { period: 800, wavelength: 600, theta: 20, substrate: 'air', materials: [air, material === 'ag' ? silver : glass], layers: [layer(400, 'air', [wire(material, 600)])] });
const wide = (period: number) => rows('Glass bars', { polarization: 'TE', period, periodY: period, theta: 10, layers: [layer(400, 'air', [shape('glass', period / 2)])] });
const wave = (height: number) => example('sine', { polarization: 'TM', name: `Aluminium wave, ${height} nm high`, layers: [layer(height, 'air', [shape('al', 400, { profile: 'sine', topWidth: 0 })])] });

/** The glass rods with upright walls instead: same glass, width, height and period. */
const upright = () => { const s = example('rods', { name: 'Glass bars' }), q = s.layers[0].shapes[0]; Object.assign(q, { profile: 'trapezoid', topWidth: q.width }); return s; };
const one = (material: 'glass' | 'ag') => alone(material === 'ag' ? 'Silver wire' : 'Glass wire', { materials: [air, material === 'ag' ? silver : glass], layers: [layer(300, 'air', [wire(material, 300)])] });
const metalWire = (round: boolean) => alone(round ? 'Round silver wire' : 'Square silver wire', { materials: [air, silver], layers: [layer(200, 'air', [round ? wire('ag', 200) : shape('ag', 200)])] });
const posts = (height: number, top: number) => rows(top ? 'Aluminium bars' : 'Aluminium ridges', { period: 800, wavelength: 600, theta: 20, substrate: 'air', materials: [air, constant('al', 'Aluminium, 1.2 + 7i', 1.2, 7, 6)], layers: [layer(height, 'air', [shape('al', 400, { topWidth: top })])] });

export const PAIRS: Pair[] = [
  { method: 'li', ...harmonics(8, 30, { slices: 4 }), change: 'the shape of the walls', instead: { method: 'differential', settings: { harmonics: 8, slices: 24 } },
    works: { title: 'Glass bars with upright walls', structure: upright(), reference: fem(40) }, fails: { title: 'Glass rods with round walls', structure: example('rods'), reference: fem(40) } },
  { method: 'laurent', ...harmonics(15, 40), change: 'the direction of the electric field', instead: { method: 'li', settings: { harmonics: 15 } },
    works: { title: 'Metal grating, field along the walls', structure: example('lamellar', { polarization: 'TE' }), reference: { method: 'adaptive', settings: { harmonics: 60 } } }, fails: { title: 'Metal grating, field across the walls', structure: example('lamellar'), reference: { method: 'adaptive', settings: { harmonics: 60 } } } },
  { method: 'normal', ...harmonics(4, 8), change: 'the material of the discs', instead: { method: 'fem', settings: { resolution: 10 } },
    works: { title: 'Glass discs, n = 2', structure: discs('disc'), reference: fem(16) }, fails: { title: 'Silver discs', structure: discs('ag'), reference: fem(16) } },
  { method: 'adaptive', ...harmonics(8, 20), change: 'the slope of the walls', instead: { method: 'fem', settings: { resolution: 18 } },
    works: { title: 'Aluminium bars with upright walls', structure: posts(200, 400), reference: fem(38) }, fails: { title: 'Aluminium ridges with sloped walls', structure: posts(200, 0), reference: fem(38) } },
  { method: 'differential', ...harmonics(8, 16, { slices: 60 }), change: 'the material of the rods', instead: { method: 'fem', settings: { resolution: 14 } },
    works: { title: 'Glass rods', structure: rods('glass'), reference: fem(24) }, fails: { title: 'Silver rods', structure: rods('ag'), reference: fem(24) } },
  { method: 'exponential', ...harmonics(8, 30, { slices: 4 }), change: 'the shape of the walls', instead: { method: 'differential', settings: { harmonics: 8, slices: 24 } },
    works: { title: 'Glass bars with upright walls', structure: upright(), reference: fem(40) }, fails: { title: 'Glass rods with round walls', structure: example('rods'), reference: fem(40) } },
  { method: 'chandezon', ...harmonics(20, 40), show: 1, change: 'the height of the waves', instead: { method: 'fem', settings: { resolution: 10 } },
    works: { title: 'Aluminium waves, 100 nm high', structure: wave(100), reference: fem(18) }, fails: { title: 'Aluminium waves, 800 nm high', structure: wave(800), reference: fem(16) } },
  { method: 'aperiodic', ...harmonics(20, 60), change: 'the material', instead: { method: 'boundary', settings: { resolution: 18 } },
    works: { title: 'Glass wire', structure: one('glass'), reference: exact }, fails: { title: 'Silver wire', structure: one('ag'), reference: exact } },
  { method: 'fem', ...cells(8, 12), verdict: 'Right, but slow', change: 'the period', instead: { method: 'li', settings: { harmonics: 45 } },
    works: { title: 'Glass bars, period 1 µm', structure: wide(1000), reference: { method: 'li', settings: { harmonics: 60 } } }, fails: { title: 'Glass bars, period 20 µm', structure: wide(20000), reference: { method: 'li', settings: { harmonics: 110 } } } },
  { method: 'fdfd', ...cells(14, 28), change: 'the material', instead: { method: 'boundary', settings: { resolution: 18 } },
    works: { title: 'Glass wire', structure: one('glass'), reference: exact }, fails: { title: 'Silver wire', structure: one('ag'), reference: exact } },
  { method: 'fdtd', ...cells(13, 20), change: 'the material', instead: { method: 'fem', settings: { resolution: 14 } },
    works: { title: 'Glass bars', structure: rows('Glass bars', { layers: [layer(250, 'air', [shape('glass', 350)])] }), reference: fem(40) }, fails: { title: 'Silver bars', structure: rows('Silver bars', { materials: [air, glass, silver], layers: [layer(250, 'air', [shape('ag', 350)])] }), reference: fem(34) } },
  { method: 'eme', ...cells(20, 40), change: 'the direction of the electric field', instead: { method: 'adaptive', settings: { harmonics: 15 } },
    works: { title: 'Metal grating, field across the walls', structure: example('lamellar'), reference: { method: 'adaptive', settings: { harmonics: 60 } } }, fails: { title: 'Metal grating, field along the walls', structure: example('lamellar', { polarization: 'TE' }), reference: { method: 'adaptive', settings: { harmonics: 60 } } } },
  { method: 'multipole', settings: [{}, {}], labels: ['As it runs', 'As it runs'], change: 'the outline of the wire', instead: { method: 'boundary', settings: { resolution: 30 } },
    works: { title: 'Round silver wire', structure: metalWire(true), reference: { method: 'boundary', settings: { resolution: 110 } } }, fails: { title: 'Square silver wire', structure: metalWire(false), reference: fem(30) } },
  { method: 'boundary', ...cells(12, 30), change: 'the outline of the wire', instead: { method: 'fem', settings: { resolution: 18 } },
    works: { title: 'Round silver wire', structure: metalWire(true), reference: exact }, fails: { title: 'Square silver wire', structure: metalWire(false), reference: fem(30) } },
  { method: 'volume', ...cells(12, 16), change: 'the material', instead: { method: 'boundary', settings: { resolution: 18 } },
    works: { title: 'Glass wire', structure: one('glass'), reference: exact }, fails: { title: 'Silver wire', structure: one('ag'), reference: exact } },
  { method: 'effective', settings: [{}, {}], labels: ['As it runs', 'As it runs'], change: 'the period', instead: { method: 'li', settings: { harmonics: 12 } },
    works: { title: 'Glass ridges, period 100 nm', structure: rows('Fine glass ridges', { period: 100, layers: [layer(250, 'air', [shape('glass', 50)])] }), reference: { method: 'li', settings: { harmonics: 30 } } }, fails: { title: 'Glass ridges, period 700 nm', structure: rows('Coarse glass ridges', { layers: [layer(250, 'air', [shape('glass', 350)])] }), reference: { method: 'li', settings: { harmonics: 40 } } } },
  { method: 'beam', ...harmonics(10, 40), change: 'the index of the ridges', instead: { method: 'li', settings: { harmonics: 12 } },
    works: { title: 'Ridges with n = 1.05', structure: guide(1.05), reference: { method: 'li', settings: { harmonics: 40 } } }, fails: { title: 'Ridges with n = 1.5', structure: guide(1.5), reference: { method: 'li', settings: { harmonics: 40 } } } },
];
