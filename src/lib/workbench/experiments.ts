/** What the editor opens with on each experiment page. */
import { constant, air, layer, shape, type Doc, type Layer, type Material, type Selection, type Settings, type Structure } from './model';
import { COOLING_LAYERS, EXAMPLES, GROWING, barsOnOxide, coolingMirror, discAbsorber, fins, germaniumOnGold, holeFilm, holes, micropillar, reflector, roundHoles, runsOf, siliconSphere, vcsel, wingScale, wires, woodpile } from './published';
import { PAIRS } from './method-pairs';
import { TRAPS } from './traps';
import { METHOD_PAGES } from '../../data/method-pages';
import { TEMPLATES } from './templates';
import type { SweepRange } from './sweep';
import { IDEAL, type Measurement } from '../measurement/settings';
import type { Solid } from './solid';
import library from '../../data/optics-material-library.json';
import tables from '../rcwa-material-data.json';

/** How an editor starts: which workspace, panel and range come first. */
export type Opening = {
  space?: 'design' | 'compare' | 'materials'; tab?: 'agree' | 'answer' | 'fit' | 'orders' | 'converge' | 'bands' | 'published' | 'depth' | 'matrices' | 'coherence' | 'modes' | 'sunlight' | 'measure'; sweep?: SweepRange; quantity?: string; show?: 'structure' | 're' | 'abs' | 'diff' | '3d'; /** Starting point of the 3D view. */ solid?: Partial<Solid>; select?: Selection; view?: { zoom: number; x: number; z: number };
  look?: Partial<{ show: 'index' | 'epsilon' | 'causality' | 'driven'; axis: 'wavelength' | 'energy' | 'frequency' | 'angular'; log: boolean; drive: number; against: string; from: number; to: number; window: [number, number]; intervals: number; tails: number | null }>;
};
export type PageExample = Opening & { id: string; title: string; doc: Doc };
export type Setup = { examples: PageExample[] };

const n = (id: string, name: string, value: number, k = 0, color = 0): Material => constant(id, `${name}, n = ${Number(value.toFixed(3))}${k ? ` + ${k}i` : ''}`, value, k, color);
const glass = n('glass', 'Glass', 1.5), film = n('film', 'Film', 1.5, 0, 2);
/** Two quick exact methods and one on a mesh. */
const FLAT = ['li', 'eme', 'fem'], RULED = ['li', 'laurent', 'fem'], CROSSED = ['li', 'normal', 'laurent'];
const doc = (structure: Structure, runs: string[]): Doc => ({ version: 1, structure, runs: runsOf(runs), reference: runs[0] });
// A flat stack has no period of its own. A short one keeps empty diffraction orders out of the lists.
const flat = (name: string, layers: Layer[], materials: Material[], extra: Partial<Structure> = {}) => doc({ name, kind: 'grating', period: 200, periodY: 200, latticeAngle: 90, phi: 0, psi: 0, wavelength: 550, theta: 30, polarization: 'TE', superstrate: 'air', substrate: 'air', layers, materials: [air, ...materials], ...extra }, FLAT);
const waves = (from: number, to: number, step: number): SweepRange => ({ param: 'wavelength', from, to, step }), angles: SweepRange = { param: 'theta', from: 0, to: 88, step: 1 }, visible = waves(400, 900, 5);
const pairs = (count: number, a: [string, number], b: [string, number]) => Array.from({ length: count }, () => [layer(a[1], a[0]), layer(b[1], b[0])]).flat();
const first = (d: Doc): Selection => ({ type: 'layer', layer: d.structure.layers[0].id });
const quarter = (index: number, w = 550) => Number((w / 4 / index).toFixed(3));

const coating = n('film', 'Coating', Math.sqrt(1.5), 0, 2), high = n('high', 'High index', 2.3, 0, 4), low = n('low', 'Low index', 1.5, 0, 2);
const slab = () => flat('Free-standing film', [layer(250, 'film')], [film]), coated = () => flat('Antireflection coating', [layer(quarter(Math.sqrt(1.5)), 'film')], [coating, glass], { substrate: 'glass' }), same = () => flat('Film like its substrate', [layer(250, 'film')], [film, glass], { substrate: 'glass' });
const mirror = (name: string, h: Material, a: number, b: number) => flat(name, pairs(6, ['high', a], ['low', b]), [h, low, glass], { substrate: 'glass' });
const cavity = (name: string, above: number, below: number) => flat(name, [...pairs(above, ['high', quarter(2.3)], ['low', quarter(1.5)]), layer(275, 'air'), ...pairs(below, ['low', quarter(1.5)], ['high', quarter(2.3)])], [high, low], { theta: 20 });

/** A layer of one material on glass, with that material open in the materials workspace. */
const sample = (name: string, m: Material, thickness = 100, extra: Partial<Structure> = {}) => flat(name, [layer(thickness, m.id)], [m, glass], { substrate: 'glass', theta: 0, ...extra });
const model = (id: string, name: string, terms: { strength: number; omega0: number; gamma: number }[], epsilonInfinity = 1): Material => ({ id, name, color: '#8d6f8a', model: { kind: 'oscillator', epsilonInfinity, terms } });
const bound = { strength: 9, omega0: 3, gamma: 0.3 }, free = { strength: 9, omega0: 0, gamma: 0.3 };
type Entry = { id: string; name: string; model: Material['model']; validity: { wavelengthMinNm: number; wavelengthMaxNm: number } };
const measured = (id: string, color: string): Material => { const m = (library as unknown as Entry[]).find(v => v.id === id)!; return { id: 'sample', name: m.name.replace(' · ', ', '), color, model: m.model, library: m.id, range: [m.validity.wavelengthMinNm, m.validity.wavelengthMaxNm] }; };
const open = (material = 'sample'): Pick<Opening, 'space' | 'select'> => ({ space: 'materials', select: { type: 'material', material } });

const grating = (name: string, ridge: Material, extra: Partial<Structure> = {}, height = 250, fill = 0.5) => { const period = extra.period ?? 700; return doc({ name, kind: 'grating', period, periodY: period, latticeAngle: 90, phi: 0, psi: 0, wavelength: 633, theta: 0, polarization: 'TE', superstrate: 'air', substrate: 'glass', layers: [layer(height, 'air', [shape(ridge.id, period * fill)])], materials: [air, ridge, glass], ...extra }, RULED); };
const pillars = (name: string, extra: Partial<Structure> = {}, plan: 'rectangle' | 'ellipse' = 'rectangle', x = 350, y = 350) => doc({ name, kind: 'crossed', period: 700, periodY: 700, latticeAngle: 90, phi: 0, psi: 90, wavelength: 633, theta: 0, polarization: 'TE', superstrate: 'air', substrate: 'glass', layers: [layer(220, 'air', [shape('pillar', x, { depth: y, topDepth: y, plan })])], materials: [air, n('pillar', 'Pillar', 2, 0, 4), glass], ...extra }, CROSSED);

/** A published device or a template, with its own methods and panel. */
/** For devices that are too large for a picture of the field: the structure alone, in space. */
const inSpace: Opening = { show: '3d', solid: { quantity: -1 } };
const ready = (id: string, title: string, change: (s: Structure) => Structure = s => s, extra: Opening = {}): PageExample => { const e = [...EXAMPLES, ...TEMPLATES].find(v => v.id === id)!; return { id, title, doc: { version: 1, structure: change(structuredClone(e.structure)), runs: runsOf(e.runs, e.settings), reference: e.reference }, ...e.opening, ...extra }; };
/** The same layers without an edge: every ring is replaced by what is in its middle. */
export const endless = (s: Structure, name: string): Structure => ({ ...s, name, kind: 'grating', period: 200, periodY: 200, layers: s.layers.map(l => ({ ...l, material: l.shapes[0]?.material ?? l.material, shapes: [] })) });
export const flatLaser = () => endless(vcsel(6000, 2), 'Endlessly wide laser'), device = (id: string, title: string, structure: Structure, runs: string[], extra: Opening): PageExample => ({ id, title, doc: doc(structure, runs), ...extra });
/** The light source of the laser under a plain surface, without mirrors. */
export const bareChip = (): Structure => { const s = flatLaser(); return { ...s, name: 'Bare chip', layers: [layer(3700, 'gaas'), layer(5, 'well')] }; };
const withoutHoles = (s: Structure): Structure => ({ ...s, name: 'Film without holes', layers: s.layers.map(l => ({ ...l, shapes: [] })) });

type Rows = { rows: [number, number, number][] };
/** A table of complex permittivity from the thesis, as n and k. */
function thesis(id: string, table: keyof typeof tables, name: string, color: string): Material {
  const samples = (tables[table] as unknown as Rows).rows.map(([w, re, im]): [number, number, number] => { const m = Math.hypot(re, im); return [w, Number(Math.sqrt((m + re) / 2).toPrecision(8)), Number(Math.sqrt(Math.max(0, m - re) / 2).toPrecision(8))]; });
  return { id, name, color, model: { kind: 'tabulated-nk', samples }, range: [samples[0][0], samples.at(-1)![0]] };
}
function relief(name: string, wavelength: number, spacer: number, coat = 0): Doc {
  const period = Number((1e6 / 740).toFixed(4)), ridge = () => [shape('polymer', period / 2)];
  const top = coat ? [layer(coat, 'air', [shape('coat', period / 2)]), layer(530 - coat, 'air', ridge()), layer(coat, 'coat', ridge())] : [layer(530, 'air', ridge())];
  return doc({ name, kind: 'grating', period, periodY: period, latticeAngle: 90, phi: 0, psi: 0, wavelength, theta: 6, polarization: 'TE', superstrate: 'air', substrate: 'air', layers: [...top, layer(spacer, 'polymer')], materials: [air, thesis('polymer', 'CCL_grid_substrate', 'Polymer foil', '#6f8f72'), ...(coat ? [thesis('coat', 'CCL_grid_coating', 'Coating', '#a07860')] : [])] }, ['li', 'laurent']);
}

export const EXPERIMENTS: Record<string, () => Setup> = {
  interface: () => {
    const plain = (name: string, extra: Partial<Structure>) => flat(name, [], [glass], { substrate: 'glass', ...extra }), light = { type: 'source' } as const;
    return { examples: [
      { id: 'air-glass', title: 'Air to glass, 45°', doc: plain('Air to glass', { theta: 45 }), sweep: angles, select: light },
      { id: 'brewster', title: 'Brewster angle', doc: plain('Brewster angle', { theta: Number((Math.atan(1.5) * 180 / Math.PI).toFixed(3)), polarization: 'TM' }), sweep: angles, select: light },
      { id: 'total', title: 'Total internal reflection', doc: plain('Total internal reflection', { theta: 60, superstrate: 'glass', substrate: 'air' }), sweep: angles, tab: 'matrices', select: light },
    ] };
  },
  'thin-film': () => ({ examples: [
    { id: 'slab', title: 'Free-standing film', doc: slab(), sweep: visible, tab: 'depth' },
    { id: 'coating', title: 'Antireflection coating', doc: coated(), sweep: visible, tab: 'agree' },
    { id: 'same', title: 'Film like its substrate', doc: same(), sweep: visible, tab: 'agree' },
  ] }),
  'matrix-methods': () => { const thick = flat('Thick absorbing film', [layer(20000, 'film')], [n('film', 'Metal-like film', 0.3, 6, 6), glass], { substrate: 'glass', period: 2000 }); return { examples: [
    { id: 'same', title: 'Film like its substrate', doc: same(), sweep: visible, tab: 'matrices' },
    { id: 'coating', title: 'Antireflection coating', doc: coated(), sweep: visible, tab: 'matrices' },
    { id: 'thick', title: 'Thick absorbing film', doc: { ...thick, runs: runsOf(['li', 'eme']) }, sweep: visible, tab: 'matrices' },
  ] }; },
  'layer-stack': () => { const gold = { ...measured('Au-Johnson', '#B08D3E'), id: 'gold' }, stack = (name: string, layers: Layer[]) => flat(name, layers, [film, gold, { ...measured('TiO2-Zhukovsky', '#8A7A5C'), id: 'tio2' }]), a = stack('One film', [layer(250, 'film')]), b = stack('Film on gold', [layer(250, 'film'), layer(20, 'gold')]), c = stack('Gold on film', [layer(20, 'gold'), layer(250, 'film')]); return { examples: [
    { id: 'one', title: 'One film', doc: a, sweep: visible, tab: 'agree', select: first(a) },
    { id: 'gold-below', title: 'Gold below the film', doc: b, sweep: visible, tab: 'depth', quantity: 'A' },
    { id: 'gold-above', title: 'Gold above the film', doc: c, sweep: visible, tab: 'depth', quantity: 'A' },
  ] }; },
  'bragg-mirrors': () => { const a = mirror('High-contrast mirror', high, quarter(2.3), quarter(1.5)), b = mirror('Low-contrast mirror', n('high', 'High index', 1.7, 0, 4), quarter(1.7), quarter(1.5)), c = mirror('Detuned pair', high, 60, 130), d = flat('Mirror with the low index first', pairs(6, ['low', quarter(1.5)], ['high', quarter(2.3)]), [high, low, glass], { substrate: 'glass' }); return { examples: [
    { id: 'high', title: 'High contrast', doc: a, sweep: visible, tab: 'bands', select: first(a) }, { id: 'low', title: 'Low contrast', doc: b, sweep: visible, tab: 'bands', select: first(b) }, { id: 'detuned', title: 'Detuned pair', doc: c, sweep: visible, tab: 'bands', select: first(c) },
    { id: 'reversed', title: 'Low index first', doc: d, sweep: visible, tab: 'bands', select: first(d) },
  ] }; },
  cavities: () => { const fine = waves(525, 575, 0.25); return { examples: [
    { id: 'defect', title: 'Cavity between two mirrors', doc: cavity('Bragg cavity', 5, 5), sweep: fine, tab: 'depth', quantity: 'T', show: 'abs' },
    { id: 'slab', title: 'Bare slab', doc: flat('Bare slab', [layer(Number((550 / 3).toFixed(3)), 'film')], [film], { theta: 20 }), sweep: visible, tab: 'depth', quantity: 'T', show: 'abs' },
    { id: 'uneven', title: 'Unequal mirrors', doc: cavity('Cavity with unequal mirrors', 5, 3), sweep: fine, tab: 'depth', quantity: 'T', show: 'abs' },
  ] }; },
  'material-models': () => ({ examples: [
    { id: 'bound', title: 'Bound electrons (Lorentz)', doc: sample('Lorentz film', model('sample', 'Bound electrons', [bound])), ...open(), look: { show: 'epsilon', axis: 'energy' } },
    { id: 'free', title: 'Free electrons (Drude)', doc: sample('Drude film', model('sample', 'Free electrons', [free])), ...open(), look: { show: 'epsilon', axis: 'energy' } },
  ] }),
  'material-builder': () => { const own = (id: string, title: string, terms: (typeof bound)[], background = 1, look: Opening['look'] = {}): PageExample => ({ id, title, doc: sample('Film of the model', model('sample', 'My material', terms, background), 250, { theta: 30 }), ...open(), look: { show: 'epsilon', axis: 'energy', ...look }, sweep: visible }); return { examples: [
    own('one', 'One resonance', [bound]), own('two', 'Resonance and free electrons', [bound, { strength: 2, omega0: 0, gamma: 0.1 }]),
    own('silica', 'A stand-in for silica', [{ strength: 0.572, omega0: 3.949, gamma: 0.00658 }], 2.07, { show: 'index', axis: 'wavelength', against: 'SiO2-Malitson', from: 350, to: 1700 }),
  ] }; },
  'material-library': () => ({ examples: ([['SiO2-Malitson', 'Fused silica', '#8A7A5C'], ['Si-Green-2008', 'Silicon', '#7D8A94'], ['Au-Johnson', 'Gold', '#B08D3E'], ['Ag-Johnson', 'Silver', '#9AA3AB'], ['Al-Rakic', 'Aluminium', '#9AA3AB'], ['TiO2-Zhukovsky', 'Titanium dioxide', '#6F8F72']] as const).map(([id, title, color]) => ({ id, title, doc: sample(`${title} film`, measured(id, color)), ...open(), look: { show: 'index' as const, axis: 'wavelength' as const } })) }),
  'kramers-kronig': () => { const at = (id: string, title: string, look: Opening['look']): PageExample => ({ id, title, doc: sample('Lorentz film', model('sample', 'Known oscillator', [bound])), ...open(), look: { show: 'causality', intervals: 512, tails: null, ...look } }); return { examples: [
    at('wide', 'Wide window', { window: [0.1, 8] }), at('narrow', 'Window around the resonance', { window: [2, 4] }), at('tails', 'Narrow window with tails', { window: [2, 4], tails: 1 }), at('coarse', 'Too few intervals', { window: [0.1, 8], intervals: 64 }),
    { id: 'gold', title: 'Measured gold', doc: sample('Gold film', measured('Au-Johnson', '#B08D3E')), ...open(), look: { show: 'causality', intervals: 2048, tails: null } },
  ] }; },
  rcwa: () => { const ridge = n('ridge', 'Ridge', 2, 0, 4), many = grating('Several orders', ridge, { period: 1400, wavelength: 550 }, 400, 0.35), film18 = n('ridge', 'Ridge', 1.8, 0, 4), uniform = grating('Grating that is a film', film18, {}, 200); uniform.structure.layers[0].material = 'ridge'; const gold = { ...measured('Au-Johnson', '#B08D3E'), id: 'ridge' }; return { examples: [
    { id: 'dielectric', title: 'Dielectric grating', doc: grating('Dielectric grating', ridge), sweep: waves(500, 900, 5), tab: 'orders' },
    { id: 'orders', title: 'Several orders', doc: many, sweep: waves(450, 650, 2.5), tab: 'orders' },
    { id: 'gold', title: 'Gold ridges in TM', doc: grating('Gold ridges', gold, { polarization: 'TM' }, 100), sweep: waves(500, 900, 5), tab: 'converge' },
    { id: 'uniform', title: 'Ridge like its gap', doc: uniform, sweep: waves(500, 900, 5), tab: 'agree' },
  ] }; },
  'rcwa-2d': () => ({ examples: [
    { id: 'pillars', title: 'Square pillars', doc: pillars('Square pillars'), tab: 'orders', sweep: waves(600, 760, 10) },
    { id: 'discs', title: 'Round pillars', doc: pillars('Round pillars', {}, 'ellipse', 400, 400), tab: 'orders', sweep: waves(600, 760, 10) },
    { id: 'array', title: 'Rectangular array, tilted light', doc: pillars('Rectangular array', { period: 850, periodY: 580, theta: 20, phi: 35, psi: 0 }, 'rectangle', 297.5, 377), tab: 'orders', sweep: waves(600, 760, 10) },
    { id: 'film', title: 'Pillars that touch', doc: pillars('Pillars that touch', {}, 'rectangle', 700, 700), tab: 'agree', sweep: waves(600, 760, 10) },
  ] }),
  'rcwa-incoherent': () => { const near = waves(620, 646, 0.2), top = { show: 'abs' as const, view: { zoom: 16, x: 0, z: -25100 } }; return { examples: [
    { id: 'foil', title: 'Relief on a 50 µm foil', doc: relief('Relief on a foil', 633, 50000), sweep: near, tab: 'coherence', ...top }, { id: 'coated', title: 'Coated relief', doc: relief('Coated relief on a foil', 633, 50000, 20), sweep: near, tab: 'coherence', ...top }, { id: 'thin', title: 'Relief on a 2 µm film', doc: relief('Relief on a film', 633, 2000), sweep: waves(560, 700, 1), tab: 'coherence' },
  ] }; },
  vcsel: () => { const modes: Opening = { tab: 'modes' }; return { examples: [
    ready('vcsel', 'Round laser, 6 µm', undefined, inSpace), device('narrow', 'Round laser, 3 µm', { ...vcsel(3000, 2), name: 'Narrow surface-emitting laser', wavelength: 980 }, ['fem'], { ...modes, ...inSpace }), device('flat', 'Endlessly wide', flatLaser(), ['li', 'eme'], { ...modes, show: 'abs' }), ready('t-pillar', 'Micropillar', undefined, inSpace),
  ] }; },
  dipoles: () => ({ examples: [
    device('laser', 'Laser with both mirrors', { ...flatLaser(), wavelength: 980.98 }, ['li', 'eme'], { tab: 'modes', sweep: waves(940, 1020, 0.5), quantity: 'R' }), device('bare', 'Bare chip', bareChip(), ['li', 'eme'], { tab: 'depth', sweep: waves(940, 1020, 0.5), quantity: 'R' }),
  ] }),
  'grating-mirror': () => ({ examples: [
    ready('mirror-tm', 'TM mirror with a gap', s => ({ ...s, layers: [{ ...s.layers[0], thickness: 750 }, ...s.layers.slice(1)] })), ready('mirror-te', 'TE mirror with a gap', s => ({ ...s, layers: [{ ...s.layers[0], thickness: 1300 }, ...s.layers.slice(1)] })), { ...ready('mirror-tm', 'TM mirror without a gap', s => ({ ...s, name: 'Grating mirror without a gap', layers: s.layers.slice(1) })), id: 'contact' },
  ] }),
  'crystal-slab': () => ({ examples: [ready('slab', 'At the resonance'), { ...ready('slab', 'Without holes', withoutHoles), id: 'plain' }, ready('t-slab', 'Hexagonal silicon film')] }),
  'solar-cell': () => { const cell = wires(350, 0.22, 2330), solid = (thickness: number, name: string): Structure => ({ ...cell, name, layers: [layer(thickness, 'inp')] }), sun: Opening = { tab: 'sunlight', sweep: waves(310, 920, 10), quantity: 'A' }; return { examples: [
    ready('wires', 'Nanowires'), device('film', 'Solid film of the same height', solid(2330, 'Solid film'), ['normal', 'li'], sun), device('thin', 'Solid film with the same material', solid(513, 'Thin film'), ['normal', 'li'], sun), ready('t-texture', 'Silicon with pyramids'),
  ] }; },
  'omnidirectional-mirror': () => { const wide = waves(6000, 20000, 100), light = { type: 'source' } as const, quarterOf = (index: number) => Number((12400 / 4 / index).toFixed(1)), weak: Structure = { ...reflector(), name: 'Mirror of weak contrast', substrate: 'air', materials: [air, n('h', 'High index', 2.2, 0, 4), n('l', 'Low index', 1.7, 0, 2)], layers: pairs(20, ['h', quarterOf(2.2)], ['l', quarterOf(1.7)]) }; return { examples: [
    ready('reflector', 'Light from straight above', s => s, { sweep: wide, quantity: 'R' }), { ...ready('reflector', 'Light at 80°, TM', () => ({ ...reflector(80, 'TM'), name: 'Mirror at 80°' }), { sweep: wide, quantity: 'R', select: light }), id: 'grazing' },
    { ...ready('reflector', 'All angles at 12.4 µm', () => ({ ...reflector(45, 'TM'), name: 'Mirror at 12.4 µm' }), { sweep: angles, quantity: 'R', select: light }), id: 'angles' }, device('weak', 'Weak contrast, 40 layers', weak, ['li', 'eme', 'fem'], { sweep: angles, quantity: 'R', tab: 'bands' }),
  ] }; },
  'cooling-mirror': () => { const heat: Opening = { sweep: waves(2600, 25000, 112), quantity: 'R' }, sun: Opening = { sweep: waves(300, 2500, 11), quantity: 'R' }, as = (id: string, title: string, structure: Structure, name: string, extra: Opening) => ({ ...ready('cooling', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('cooling', 'Heat, 9.5 µm', s => s, heat), as('sun', 'Sunlight, 550 nm', coolingMirror(COOLING_LAYERS, 550), 'Mirror in sunlight', sun), as('angles', 'All angles at 9.5 µm', coolingMirror(COOLING_LAYERS, 9500, 45), 'Mirror at 45°', { sweep: angles, quantity: 'R' }),
    as('silver', 'Silver alone', coolingMirror([]), 'Silver without layers', heat), as('glass', 'Silver under 1 µm of silica', coolingMirror([['silica', 1045]]), 'Silver under silica', heat),
  ] }; },
  'broadband-grating': () => ({ examples: [
    ready('broad', 'Bars on 0.5 µm of oxide'), ready('broader', 'Bars on 0.83 µm of oxide'), device('bare', 'Bars on silicon, no oxide', { ...barsOnOxide(0), name: 'Silicon bars without oxide' }, ['li', 'adaptive', 'fem'], { sweep: waves(1200, 2000, 5) }), device('turned', 'The other polarization', { ...barsOnOxide(500, 'TE'), name: 'Silicon bars in TE' }, ['li', 'adaptive', 'fem'], { sweep: waves(1200, 2000, 5) }),
  ] }),
  'trapped-light': () => { const near = (id: string, title: string, angle: number, at: number, sweep: SweepRange, name: string) => ({ ...ready('trapped', title, () => ({ ...holeFilm(angle, at), name }), { sweep }), id }); return { examples: [
    ready('trapped', '10°: the light leaks'), near('almost', '37°: the light is trapped', 37, 741, waves(736, 746, 0.1), 'Film at the angle of the trapped light'), near('steep', '50°: it leaks again', 50, 791.12, waves(790, 792.2, 0.02), 'Film at 50°'), device('plain', '10° without holes', { ...holeFilm(10, 615.2), name: 'Film without holes', layers: [layer(180, 'sin')] }, ['normal', 'li'], { sweep: waves(610, 620, 0.1) }),
  ] }; },
  'magnetic-sphere': () => { const at = (id: string, title: string, wavelength: number, name: string) => ({ ...ready('sphere', title, () => ({ ...siliconSphere(wavelength), name })), id }); return { examples: [
    ready('sphere', 'Magnetic, 1663 nm'), at('electric', 'Electric, 1274 nm', 1274, 'Silicon sphere, electric peak'), at('four', 'Four poles, 1152 nm', 1152, 'Silicon sphere, narrow peak'), { ...ready('sphere', 'Glass instead of silicon', () => ({ ...siliconSphere(1663, 1.5), name: 'Glass sphere of the same size', materials: [air, n('si', 'Glass', 1.5)] })), id: 'glass' },
  ] }; },
  'butterfly-wing': () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('butterfly', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('butterfly', 'Blue light, field along the ridges'), at('across', 'Field across the ridges', wingScale(undefined, 445, 'TM'), 'Scale in light across the ridges'), at('orders', 'Where the blue goes', wingScale(undefined, 488), 'Scale at 488 nm', { tab: 'orders' }),
    at('wet', 'Wet with alcohol', wingScale(undefined, 488, 'TE', 1.38), 'Scale in alcohol'), at('growing', 'Lamellae that grow', wingScale(GROWING), 'Scale with a pointed top'), at('red', 'Red light passes', wingScale(undefined, 650), 'Scale in red light'),
  ] }; },
  'germanium-coating': () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('germanium', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('germanium', '15 nm of germanium'), at('ten', '10 nm', germaniumOnGold(10, 562), '10 nm of germanium on gold'), at('seven', '7 nm', germaniumOnGold(7, 524), '7 nm of germanium on gold'), at('thick', '25 nm', germaniumOnGold(25, 850), '25 nm of germanium on gold'), at('bare', 'Gold alone', germaniumOnGold(0), 'Gold without a film'),
    at('angles', 'All angles at 670 nm', germaniumOnGold(15, 670, 45), '15 nm of germanium at 45°', { sweep: angles, quantity: 'R' }),
  ] }; },
  'micropillar-cavity': () => { const at = (id: string, title: string, structure: Structure, name: string) => ({ ...ready('pillar', title, () => ({ ...structure, name }), inSpace), id }); return { examples: [
    ready('pillar', '1 µm wide, 15 pairs above', undefined, inSpace), at('nine', '0.9 µm wide, 9 pairs above', micropillar(900, 9, 980.3), 'Micropillar for single photons'), at('wide', '1.5 µm wide', micropillar(1500, 15, 998.73), 'Wide micropillar'), { ...ready('t-pillar', 'Pillar on a flat mirror', undefined, inSpace) },
  ] }; },
  'perfect-absorber': () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('absorber', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('absorber', 'Discs of 320 nm'), at('small', 'Smaller discs, 280 nm', discAbsorber(280, 1350), 'Discs of 280 nm'), at('gap', 'Discs far from the mirror', discAbsorber(320, 1500, 150), 'Discs 150 nm above the mirror'), device('none', 'No discs', { ...discAbsorber(0), name: 'Gold mirror without discs' }, ['li', 'eme', 'fem'], { sweep: waves(1200, 1800, 20), quantity: 'R' }),
    at('angles', 'Light at 40°', discAbsorber(320, 1500, 30, 40), 'Discs in light at 40°'),
  ] }; },
  'guided-resonance': () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('guided', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('guided', 'Light straight on'), at('small', 'Holes half as wide', roundHoles(0.1, 0.3545), 'Silicon film with small holes', { sweep: waves(1686, 1698, 0.1) }), at('tilted', 'Tilted: first line', roundHoles(0.2, 0.3101, 0.2), 'Film in light at 40°', { sweep: waves(1920, 1950, 0.5) }),
    at('second', 'Tilted: second line', roundHoles(0.2, 0.3631, 0.2), 'Film in light at 33°', { sweep: waves(1646, 1658, 0.1) }), at('hidden', 'Almost straight: the hidden line', roundHoles(0.2, 0.34938, 0.02), 'Film in light at 3°', { sweep: waves(1715.5, 1719, 0.02) }), at('plain', 'No holes', roundHoles(0), 'Film without holes'),
  ] }; },
  'tiny-holes': () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('silver-holes', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('silver-holes', 'Second peak, 816 nm'), at('first', 'First peak, 790 nm', holes(280, 320, 790), 'Holes at the first peak'), at('narrow', 'Holes of 240 nm', holes(240, 320, 792), 'Holes of 240 nm in silver'),
    at('thick', 'Film of 500 nm', holes(280, 500, 803), 'Holes in a thick film'), at('spacing', 'Holes 700 nm apart', holes(280, 320, 782, 700), 'Holes 700 nm apart', { sweep: waves(736, 796, 2) }),
  ] }; },
  'flat-lens': () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('fins', title, () => ({ ...structure, name }), extra), id }), row = at('row', 'Four fins, a piece of the lens', fins('green', [0, 45, 90, 135]), 'Four turned fins', { tab: 'orders', quantity: 't:-1,0' }); return { examples: [
    ready('fins', 'Fin for green light'), { ...row, doc: { ...row.doc, runs: runsOf(['normal', 'fem'], { normal: { harmonics: 6 }, fem: { resolution: 8 } }) } }, at('violet', 'Fin for violet light', fins('violet'), 'Fins for 405 nm'), at('red', 'Fin for red light', fins('red'), 'Fins for 660 nm'), at('square', 'Square post instead', fins('green', [0], 154, 154), 'Square posts'),
  ] }; },
  woodpile: () => { const at = (id: string, title: string, structure: Structure, name: string, extra: Opening = {}) => ({ ...ready('rods3d', title, () => ({ ...structure, name }), extra), id }); return { examples: [
    ready('rods3d', 'Five layers, 11 µm'), at('two', 'Two layers', woodpile(2), 'Two layers of rods'), at('eight', 'Eight layers', woodpile(8), 'Eight layers of rods'), at('tilted', 'Light at 60°', woodpile(5, 11000, { theta: 60 }), 'Rods in light at 60°'), at('unshifted', 'Eight layers, no shift', woodpile(8, 11000, { shift: false }), 'Rods without the shift'), at('weak', 'Rods with n = 2', woodpile(8, 11000, { index: 2 }), 'Rods of low index'),
  ] }; },
  power: () => { const seen = (d: Doc, m: Partial<Measurement>): Doc => ({ ...d, measurement: { ...IDEAL, ...m } }), ruled = grating('Grating without losses', n('ridge', 'Ridge', 2, 0, 4), { period: 900 }, 300), light = { tab: 'measure', select: { type: 'source' } } as const; return { examples: [
    { id: 'missing', title: 'Orders that miss the lens', doc: seen(ruled, { side: 'transmitted', na: 0.4 }), sweep: waves(500, 900, 5), ...light },
    { id: 'dark', title: 'Dark field', doc: seen({ ...ruled, structure: { ...ruled.structure, name: 'Grating in a dark field' } }, { side: 'reflected', na: 0.9, dark: true }), sweep: waves(500, 900, 5), ...light },
    { id: 'band', title: 'Narrow line, wide spectrometer', doc: seen({ ...cavity('Cavity in a wide spectrometer', 6, 6), structure: { ...cavity('Cavity in a wide spectrometer', 6, 6).structure, theta: 0 } }, { side: 'transmitted', width: 1 }), sweep: waves(545, 555, 0.05), ...light },
    { id: 'noise', title: 'Weak light', doc: seen({ ...ruled, structure: { ...ruled.structure, name: 'Grating in weak light' } }, { side: 'transmitted', order: [1, 0], noise: true, electrons: 500, read: 5 }), sweep: waves(500, 900, 5), ...light },
  ] }; },
  ellipsometry: () => { const silicon = { ...measured('Si-Green-2008', '#5F6E7B'), id: 'silicon' }, oxide = { ...measured('SiO2-Malitson', '#A9C7D6'), id: 'oxide' }, on = (name: string, thick: number, m: Partial<Measurement> = {}, extra: Partial<Structure> = {}): Doc => ({ ...flat(name, thick ? [layer(thick, 'oxide')] : [], thick ? [silicon, oxide] : [silicon], { substrate: 'silicon', theta: 70, wavelength: 632.8, polarization: 'TM', ...extra }), runs: runsOf(['li', 'fem']), measurement: { ...IDEAL, view: 'angles', ...m } });
    // Bars at 45° to the plane of incidence turn p light into s light.
    const bars = pillars('Bars across the light', { period: 300, periodY: 300, theta: 60, phi: 45, psi: 0, wavelength: 700 }, 'rectangle', 120, 300); return { examples: [
      { id: 'oxide', title: 'Oxide on silicon', doc: on('Oxide on silicon', 100), sweep: waves(400, 800, 5), tab: 'measure' }, { id: 'bare', title: 'Bare silicon', doc: on('Bare silicon', 0), sweep: { param: 'theta', from: 40, to: 88, step: 1 }, tab: 'measure', select: { type: 'source' } },
      { id: 'thin', title: 'Two nanometres of oxide', doc: on('Two nanometres of oxide', 2), sweep: waves(400, 800, 5), tab: 'measure' }, { id: 'thick', title: 'Thick film in a wide band', doc: on('Thick oxide on silicon', 8000, { width: 5 }), sweep: waves(600, 660, 0.5), tab: 'measure' },
      { id: 'bars', title: 'Bars that turn the light', doc: { ...bars, measurement: { ...IDEAL, view: 'polarization', input: 'p' } }, sweep: { param: 'phi', from: 0, to: 90, step: 5 }, tab: 'measure' },
    ] }; },
  polarimetry: () => { const bars = pillars('Bars in a polarimeter', { period: 300, periodY: 300, theta: 60, phi: 45, psi: 0, wavelength: 700 }, 'rectangle', 120, 300), on = (id: string, title: string, name: string, meter: Partial<Measurement['meter']>, m: Partial<Measurement> = {}) => ({ id, title, doc: { ...bars, structure: { ...bars.structure, name }, measurement: { ...IDEAL, view: 'polarization', input: 'p', ...m, meter: { ...IDEAL.meter, on: true, ...meter } } } as Doc, sweep: { param: 'phi', from: 0, to: 90, step: 5 }, tab: 'measure' } as const); return { examples: [
    on('right', 'A good instrument', 'Bars in a polarimeter', {}), on('turned', 'Plates off by 1°', 'Bars, plates off by one degree', { tilt: 1 }), on('delay', 'Plate with a wrong delay', 'Bars, plate with a wrong delay', { delay: -5 }), on('noise', 'Weak light', 'Bars in weak light', {}, { noise: true, electrons: 20000 }), on('blind', 'Without a plate', 'Bars, polarizer only', { plan: 'blind' }),
  ] }; },
  averaging: () => { const on = (id: string, title: string, d: Doc, at: number, thick: Partial<Measurement['thick'] & object> = {}, m: Partial<Measurement> = {}) => ({ id, title, doc: { ...d, runs: d.runs.filter(r => !['fem', 'eme'].includes(r.method)), measurement: { ...IDEAL, view: 'polarization', ...m, thick: { layer: d.structure.layers[at].id, lost: true, spread: 200, ...thick } } } as Doc, tab: 'measure', select: { type: 'source' } } as const), plate = (name: string, theta: number) => flat(name, [layer(100000, 'glass')], [glass], { theta, wavelength: 600 }), ruled = grating('Grating on a thick plate', n('ridge', 'Ridge', 2, 0, 4), { period: 900, theta: 20, wavelength: 600, substrate: 'air' }, 300); ruled.structure.layers.push(layer(100000, 'glass')); return { examples: [
    on('plate', 'Glass plate at 70°', plate('Glass plate at 70°', 70), 0), on('few', 'Plate that is almost even', plate('Glass plate, almost even', 70), 0, { lost: false, spread: 20 }), on('brewster', 'Brewster’s angle', plate('Glass plate at Brewster’s angle', 56.31), 0), on('ruled', 'Grating on a thick plate', ruled, 1, {}, { side: 'transmitted', order: [-1, 0] }),
  ] }; },
  camera: () => { const lines = (name: string, period = 1500) => grating(name, n('ridge', 'Ridge', 2, 0, 4), { period, wavelength: 600 }, 300), on = (id: string, title: string, d: Doc, m: Partial<Measurement> = {}, camera: Partial<Measurement['camera']> = {}) => ({ id, title, doc: { ...d, measurement: { ...IDEAL, view: 'camera', side: 'reflected', na: 0.9, ...m, camera: { ...IDEAL.camera, ...camera } } } as Doc, tab: 'measure', select: { type: 'source' } } as const), dots = (name: string) => pillars(name, { period: 1200, periodY: 1200, wavelength: 600 }, 'ellipse', 500, 500); return { examples: [
    on('lines', 'Lines 1.5 µm apart', lines('Lines under a microscope')), on('small', 'Lens too small', lines('Lines, lens too small'), { na: 0.35 }), on('dark', 'Dark field', lines('Lines in a dark field'), { na: 0.5, dark: true }), on('coarse', 'Pixels too far apart', lines('Lines, pixels too far apart'), { na: 0.5 }, { magnification: 5, pixel: 6 }), on('noise', 'Weak light', lines('Lines in weak light'), { noise: true, electrons: 1000 }), on('dots', 'Dots in x and y', dots('Dots under a microscope')),
  ] }; },
  scatterometry: () => { const silicon = { ...measured('Si-Green-2008', '#5F6E7B'), id: 'silicon' }, lines = (name: string, width: number, height: number): Doc => ({ ...grating(name, silicon, { period: 100, periodY: 100, theta: 65, polarization: 'TM', wavelength: 500, substrate: 'silicon', materials: [air, silicon] }, height, width / 100), measurement: { ...IDEAL, view: 'angles' } });
    const a = lines('Silicon lines, 40 nm wide', 40, 60), id = a.structure.layers[0].shapes[0].id, tall = lines('Silicon lines, 80 nm tall', 40, 80); return { examples: [
      { id: 'width', title: 'Width of the lines', doc: a, sweep: { param: `w:${id}`, from: 30, to: 50, step: 1 }, tab: 'measure' }, { id: 'spectrum', title: 'Over the spectrum', doc: { ...a, structure: { ...a.structure, name: 'Silicon lines over the spectrum' } }, sweep: waves(300, 800, 10), tab: 'measure' },
      { id: 'height', title: 'Height of the lines', doc: tall, sweep: { param: `t:${tall.structure.layers[0].id}`, from: 40, to: 100, step: 2 }, tab: 'measure' },
    ] }; },
  // The mirror sends nearly all light back, and its momentary field happens to be zero.
  templates: () => ({ examples: TEMPLATES.map(t => ready(t.id, t.title, undefined, t.id === 't-bragg' ? { show: 'abs' } : {})) }),
};
// One setup per method page: the case that suits the method and the one that does not, each beside a method that solves both.
for (const p of PAIRS) {
  const at = (side: 'works' | 'fails', title: string): PageExample => { const s = structuredClone(p[side].structure), n = p.settings[side === 'fails' ? p.show ?? 0 : 0]; return { id: side, title, doc: { version: 1, structure: s, runs: runsOf([p.method, p.instead.method], { [p.method]: n, [p.instead.method]: p.instead.settings }), reference: p.instead.method }, tab: 'agree', show: 'abs' }; };
  EXPERIMENTS[`method-${METHOD_PAGES.find(m => m.id === p.method)!.slug}`] = () => ({ examples: [at('works', p.works.title), at('fails', p.fails.title)] });
}
/** The four calculations of /methods/precision/ that look finished and are wrong, each beside a method that shows the error, and one structure for the automatic answer. */
EXPERIMENTS.precision = () => {
  const beside: Record<string, [string, Partial<Settings>]> = { staircase: ['differential', { harmonics: 8, slices: 24 }], energy: ['adaptive', { harmonics: 15 }], twins: ['differential', { harmonics: 8, slices: 24 }], deep: ['fem', { resolution: 10 }] }, start: Record<string, number> = { staircase: 16, energy: 8, twins: 16, deep: 28 };
  return { examples: [...TRAPS.map((t): PageExample => { const [id, settings] = beside[t.id], twin = typeof t.sign === 'object' ? [t.sign.method] : [], own = { ...t.fixed, harmonics: start[t.id] }; return { id: t.id, title: t.title, doc: { version: 1, structure: structuredClone(t.structure), runs: runsOf([t.method, ...twin, id], { [t.method]: own, ...Object.fromEntries(twin.map(m => [m, own])), [id]: settings }), reference: id }, tab: 'agree', show: 'abs' }; }),
    { id: 'answer', title: 'Let the program decide', doc: { version: 1, structure: structuredClone(TRAPS[0].structure), runs: runsOf(['li', 'fem']), reference: 'fem' }, tab: 'answer' }] };
};
