/** The one structure that every solver, view and file in the workbench reads. Lengths are in nm, angles in degrees. */
import { readMeasurement, type Measurement } from '../measurement/settings';
export type Kind = 'grating' | 'finite' | 'crossed' | 'body';
/** Shapes have an outline in x and y, so the structure is modelled in three dimensions. */
export const isSolid = (k: Kind) => k === 'crossed' || k === 'body';
/** Objects that stand alone. They scatter light in all directions instead of sending it into orders. */
export const isAlone = (k: Kind) => k === 'finite' || k === 'body';
/** Unit of a cross section: objects without end along y have one per length. */
export const crossUnit = (k: Kind) => k === 'body' ? 'nm²' : 'nm';
export type Profile = 'trapezoid' | 'ellipse' | 'sine';
export type Plan = 'rectangle' | 'ellipse' | 'diamond' | 'hexagon' | 'triangle';
export type MaterialModel =
  | { kind: 'constant'; n: number; k: number }
  | { kind: 'oscillator'; epsilonInfinity: number; terms: { strength: number; omega0: number; gamma: number; /** Kept in the list but left out of the calculation. */ off?: true }[] }
  | { kind: 'sellmeier'; coefficients: number[] }
  | { kind: 'tabulated-nk'; samples: [number, number, number][] };
export type Material = { id: string; name: string; color: string; model: MaterialModel; /** Library entry the data came from. */ library?: string; /** Measured range in nm; a formula has no other limit. */ range?: [number, number] };
export type Shape = { id: string; material: string; profile: Profile; plan: Plan; x: number; y: number; width: number; topWidth: number; skew: number; depth: number; topDepth: number;
  /** Rotation about the vertical axis in degrees, from x towards y. */ turn?: number; /** Own height, and the distance of the lower end from the bottom of the layer. Without a height the shape fills its layer. */ height?: number; bottom?: number };
export type Layer = { id: string; thickness: number; material: string; shapes: Shape[] };
export type Settings = { harmonics: number; slices: number; resolution: number; pml: number; padding: number };
export type Structure = {
  name: string; kind: Kind; period: number; periodY: number; latticeAngle: number; superstrate: string; substrate: string; layers: Layer[]; materials: Material[];
  wavelength: number; theta: number; phi: number; psi: number; polarization: 'TE' | 'TM'; /** Circular light on a pattern in x and y; ψ is then ignored. */ circular?: boolean; /** Lights the pictures with a beam. Powers stay those of the plane wave in its middle. */ beam?: Beam;
};
/** Radius in vacuum wavelengths, and the number of plane waves that make up the beam. */
export type Beam = { radius: number; samples: number };
/** A method that takes part in the comparison. `slot` fixes its chart colour while it stays in the list. */
export type Run = { method: string; slot: number; settings: Partial<Settings> };
export type Doc = { version: 1; structure: Structure; runs: Run[]; reference: string; /** The instrument. Without it, everything that leaves is caught. */ measurement?: Measurement };
export type Selection = { type: 'source' | 'cell' | 'superstrate' | 'substrate' } | { type: 'layer'; layer: string } | { type: 'shape'; layer: string; shape: string } | { type: 'material'; material: string } | { type: 'method'; method: string };

export type Order = { m: number; n: number; r: number; t: number; angleR: number | null; angleT: number | null; /** Wave vector along the surface, in units of the vacuum one. */ k?: [number, number];
  /** Amplitudes [p real, p imaginary, s real, s imaginary] of the reflected and the transmitted wave. Their squares add up to `r` and `t`. */ er?: Four; et?: Four };
export type Four = [number, number, number, number];
export type FieldInfo = { nx: number; nz: number; x0: number; x1: number; z0: number; z1: number };
export type Outcome = {
  orders: Order[]; reflected: number | null; transmitted: number | null; balance: number | null; absorbed: number | null;
  /** Transmitted power with the opposite handedness, for circular light on a pattern in x and y. */ flipped?: number | null;
  scattering: Scattering | null; unknowns: number; notes: string[]; field: FieldInfo | null;
};
export type Scattering = { scattering: number; absorption: number; extinction: number; up: [number, number][]; down: [number, number][]; /** Scattered power in nm² per steradian in all directions. */ sphere?: Sphere };
/** Rows run over the polar angle in degrees, from straight down (0) to straight up (180); each holds `around` directions, starting along x. */
export type Sphere = { polar: number[]; around: number; values: number[] };
export type Bands = { distance: number[]; ticks: [number, string][]; tm: number[][]; te: number[][]; unknowns: number };
/** A complex number as the core writes it. */
export type Complex = [number, number];
export type Matrix = [Complex, Complex, Complex, Complex];
/** Flat layers in detail. Amplitudes are tangential electric fields. */
export type Stack = {
  steps: { layer: number | null; interface: number | null; transfer: Matrix | null; scattering: Matrix }[]; product: Matrix | null; largest: number; direct: [Complex, Complex] | null; r: Complex; t: Complex; reflected: number; transmitted: number;
  /** Depth in nm, and |E|² relative to the incident wave. */ depth: [number, number][]; parts: { layer: number; top: number; bottom: number; absorbed: number; phase: number }[];
};
/** Bands of a repeated group: phase in units of π and loss of amplitude, both per repeat. */
export type Repeated = { period: number; phase: (number | null)[]; decay: (number | null)[]; gaps: { from: number; to: number; open: [boolean, boolean] }[]; lossy: boolean };
/** Every triple holds the coherent, the averaged and the incoherent value. */
type Triple = [number, number, number];
export type Coherence = { reflected: Triple; transmitted: Triple; /** Reflected and transmitted power of each pass of the incoherent sum. */ passes: [number, number][]; orders: { m: number; r: Triple; t: Triple }[]; thicknesses: number; notes: string[]; /** For p and s light together: both powers, and the real and imaginary part of the mean of rp rs*. */ polarized?: { m: number; r: [Four, Four, Four]; t: [Four, Four, Four] }[] };
export type Causality = { energy: number[]; real: number[]; loss: number[]; rebuilt: number[]; worst: [number, number]; change: number; background: number };
export type FieldRequest = { nx: number; nz: number; above: number; below: number; y: number; component: number; /** Depth of a horizontal cut; the rows then run along y. */ plan?: number };
export type Arrow = { m: number; n: number; up: boolean; power: number; direction: [number, number, number] };
/** Field quantities on a grid. The numbers follow separately, one grid after the other. */
export type VolumeInfo = { size: [number, number, number]; width: number; depth: number; from: number; to: number; peaks: number[]; undefined: number; incident: [number, number, number]; arrows: Arrow[]; solutions: number; notes: string[] };

let counter = 0;
export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}`;
/** Fill colours for the drawing. They only separate regions; names carry identity. */
export const MATERIAL_COLORS = ['#5b7f95', '#8a7a5c', '#6f8f72', '#8d6f8a', '#a07860', '#5f6f9c', '#7d8a94', '#94894a'];
export const DEFAULTS: Settings = { harmonics: 15, slices: 24, resolution: 24, pml: 0.8, padding: 0.5 };

export const constant = (id: string, name: string, n: number, k = 0, color = 0): Material => ({ id, name, color: color < 0 ? 'transparent' : MATERIAL_COLORS[color % MATERIAL_COLORS.length], model: { kind: 'constant', n, k } });
export const air = constant('air', 'Air', 1, 0, -1);
export const shape = (material: string, width: number, extra: Partial<Shape> = {}): Shape => ({ id: uid('shape'), material, profile: 'trapezoid', plan: 'rectangle', x: 0, y: 0, width, topWidth: width, skew: 0, depth: extra.depth ?? width, topDepth: extra.topDepth ?? extra.depth ?? width, ...extra });
export const layer = (thickness: number, material: string, shapes: Shape[] = []): Layer => ({ id: uid('layer'), thickness, material, shapes });

/** A material as the core reads it: only the oscillators that are switched on. */
export const active = (m: MaterialModel): MaterialModel => m.kind === 'oscillator' && m.terms.some(t => t.off) ? { ...m, terms: m.terms.filter(t => !t.off) } : m;
/** The JSON the solver core reads. Drawing data and names stay out, so it also serves as a cache key. */
export function toScene(s: Structure) {
  const used = new Set([s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])]);
  const solid = isSolid(s.kind), period = s.kind === 'crossed';
  return {
    kind: s.kind, period: s.period, periodY: solid ? s.periodY : 0, latticeAngle: period ? s.latticeAngle : 90, superstrate: s.superstrate, substrate: s.substrate,
    layers: s.layers.map(l => ({ thickness: l.thickness, material: l.material, shapes: l.shapes.map(q => ({
      material: q.material, profile: q.profile, x: q.x, width: q.width, topWidth: q.profile === 'trapezoid' ? q.topWidth : 0, skew: q.profile === 'trapezoid' ? q.skew : 0,
      ...(solid ? { y: q.y, depth: q.depth, topDepth: q.profile === 'trapezoid' ? q.topDepth : 0, plan: q.plan, ...(q.turn ? { turn: q.turn } : {}), ...(q.height !== undefined ? { height: q.height, bottom: q.bottom ?? 0 } : {}) } : {}),
    })) })),
    materials: Object.fromEntries([...used].sort().map(id => [id, s.materials.filter(m => m.id === id).map(m => active(m.model))[0] ?? null])),
    wavelength: s.wavelength, theta: s.theta, phi: solid ? s.phi : 0, psi: solid ? s.psi : 0, polarization: solid ? 'TE' : s.polarization, ...(solid && s.circular ? { circular: true } : {}),
  };
}
export type Scene = ReturnType<typeof toScene>;

/** Only flat layers: nothing is diffracted. */
export const isFlat = (s: Structure) => s.kind === 'grating' && s.layers.every(l => !l.shapes.length);
/** Photon energy in eV times the wavelength in nm. */
export const EV_NM = 1239.841984;

/** Problems worth stopping for, in the user's terms. The core repeats the checks that protect it. */
export function problems(s: Structure): string[] {
  const out: string[] = []; const name = (i: number) => `Layer ${i + 1}`;
  if (!(s.period > 0)) out.push(isAlone(s.kind) ? 'The window width must be positive.' : 'The period must be positive.');
  if (isSolid(s.kind) && !(s.periodY > 0)) out.push(s.kind === 'body' ? 'The window depth must be positive.' : 'The period along y must be positive.');
  if (s.kind === 'crossed' && !(s.latticeAngle >= 30 && s.latticeAngle <= 150)) out.push('The lattice angle must be between 30° and 150°.');
  if (!(s.wavelength > 0)) out.push('The wavelength must be positive.');
  if (!(Math.abs(s.theta) < 89.9)) out.push('The angle of incidence must stay below 89.9°.');
  const ids = new Set(s.materials.map(m => m.id));
  if (!ids.has(s.superstrate) || !ids.has(s.substrate)) out.push('Choose a material for the superstrate and the substrate.');
  const used = new Set([s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])]);
  for (const m of s.materials) if (m.range && used.has(m.id) && (s.wavelength < m.range[0] || s.wavelength > m.range[1])) out.push(`${m.name} was measured from ${Math.round(m.range[0])} to ${Math.round(m.range[1])} nm, so it has no value at ${s.wavelength} nm.`);
  s.layers.forEach((l, i) => {
    if (!(l.thickness >= 0)) out.push(`${name(i)}: the thickness cannot be negative.`);
    if (!ids.has(l.material)) out.push(`${name(i)}: choose a material.`);
    for (const q of l.shapes) {
      if (!ids.has(q.material)) out.push(`${name(i)}: a shape has no material.`);
      if (!(q.width >= 0 && q.topWidth >= 0 && q.depth >= 0 && q.topDepth >= 0)) out.push(`${name(i)}: shape widths cannot be negative.`);
      if (Math.max(q.width, q.profile === 'trapezoid' ? q.topWidth : 0) > s.period * (1 + 1e-9)) out.push(`${name(i)}: a shape is wider than the ${isAlone(s.kind) ? 'window' : 'period'}.`);
      if (isSolid(s.kind) && Math.max(q.depth, q.profile === 'trapezoid' ? q.topDepth : 0) > s.periodY * (1 + 1e-9)) out.push(`${name(i)}: a shape is deeper than the ${s.kind === 'body' ? 'window' : 'period along y'}.`);
      if (q.height !== undefined && isSolid(s.kind)) { if (!(q.height > 0)) out.push(`${name(i)}: the height of a shape must be positive.`); else if ((q.bottom ?? 0) < -1e-6 || (q.bottom ?? 0) + q.height > l.thickness * (1 + 1e-9) + 1e-6) out.push(`${name(i)}: a shape reaches out of the layer. Make the layer thicker, or move the shape.`); }
    }
  });
  return [...new Set(out)];
}

/** Upper and lower end of a shape, measured from the top of its layer. */
export const ends = (q: Shape, thickness: number): [number, number] => q.height === undefined ? [0, thickness] : [thickness - (q.bottom ?? 0) - q.height, thickness - (q.bottom ?? 0)];
/** Width at the relative depth s (0 = top) for the given widths at the top and the bottom, matching the solver core. */
export const widthAt = (q: Shape, s: number, top: number, bottom: number) => q.profile === 'trapezoid' ? top + (bottom - top) * s : q.profile === 'ellipse' ? bottom * Math.sqrt(Math.max(0, 1 - (2 * s - 1) ** 2)) : bottom * Math.acos(Math.min(1, Math.max(-1, 1 - 2 * s))) / Math.PI;
/** Left and right wall of a shape at relative depth s. */
export function wall(q: Shape, s: number): [number, number] | null {
  const w = widthAt(q, s, q.topWidth, q.width); if (w <= 0 && s > 0 && s < 1) return null; const cx = q.x + (q.profile === 'trapezoid' ? q.skew * (1 - s) : 0); return [cx - w / 2, cx + w / 2];
}
/** Closed outline in (x, depth) for drawing. */
export function outline(q: Shape, thickness: number): [number, number][] {
  const steps = q.profile === 'trapezoid' ? 1 : 48, [a, b] = ends(q, thickness); const left: [number, number][] = [], right: [number, number][] = [];
  for (let i = 0; i <= steps; i++) { const s = steps === 1 ? i : (1 - Math.cos(Math.PI * i / steps)) / 2; const w = wall(q, s); if (w) { left.push([w[0], a + s * (b - a)]); right.push([w[1], a + s * (b - a)]); } }
  return [...left, ...right.reverse()];
}

// Quantities that methods are compared on.
export type Quantity = { id: string; label: string };
export const orderId = (m: number, n: number) => `${m},${n}`;
export const signed = (v: number) => (v < 0 ? `−${-v}` : v > 0 ? `+${v}` : '0');
const orderName = (o: { m: number; n: number }, crossed: boolean) => (crossed ? `(${signed(o.m)}, ${signed(o.n)})` : signed(o.m));
export function pick(o: Outcome, id: string): number | null {
  if (id === 'R') return o.reflected; if (id === 'T') return o.transmitted; if (id === 'A') return o.balance; if (id === 'H') return o.flipped ?? null;
  if (id === 'sca' || id === 'abs' || id === 'ext') return o.scattering ? o.scattering[id === 'sca' ? 'scattering' : id === 'abs' ? 'absorption' : 'extinction'] : null;
  const [side, key] = id.split(':'); const order = o.orders.find(q => orderId(q.m, q.n) === key); return order ? (side === 'r' ? (order.angleR === null ? null : order.r) : order.t) : null;
}
export function quantities(kind: Kind, outcomes: Outcome[]): Quantity[] {
  if (isAlone(kind)) return [{ id: 'sca', label: 'Scattering cross section' }, { id: 'abs', label: 'Absorption cross section' }, { id: 'ext', label: 'Extinction cross section' }];
  const orders = new Map<string, Order>(); for (const o of outcomes) for (const q of o.orders) { const k = orderId(q.m, q.n), old = orders.get(k); orders.set(k, old ? { ...old, angleR: old.angleR ?? q.angleR, angleT: old.angleT ?? q.angleT } : q); }
  const list = [...orders.values()].sort((a, b) => a.n - b.n || a.m - b.m); const x = kind === 'crossed';
  return [{ id: 'R', label: 'Total reflection' }, { id: 'T', label: 'Total transmission' }, { id: 'A', label: '1 − R − T' }, ...(outcomes.some(o => typeof o.flipped === 'number') ? [{ id: 'H', label: 'Transmitted, handedness changed' }] : []), ...list.filter(o => o.angleR !== null).map(o => ({ id: `r:${orderId(o.m, o.n)}`, label: `Reflected order ${orderName(o, x)}` })), ...list.filter(o => o.angleT !== null || o.t > 1e-9).map(o => ({ id: `t:${orderId(o.m, o.n)}`, label: `Transmitted order ${orderName(o, x)}` }))];
}
/** The core marks results whose substrate absorbs. */
export const absorbs = (o: Outcome) => o.notes.some(n => n.startsWith('The substrate absorbs'));
/** Largest difference over every quantity both results report: absolute for power fractions, relative for cross sections. */
export function deviation(a: Outcome, b: Outcome, kind: Kind): number | null {
  if (isAlone(kind)) { const [u, v] = [a, b].map(o => o.scattering), all = v && Math.abs(v.extinction); if (!u || !v || !all) return null;
    // A share below 1 % of the whole is noise for most methods, so it is measured against that 1 %.
    return Math.max(...(['scattering', 'absorption', 'extinction'] as const).map(k => Math.abs(u[k] - v[k]) / Math.max(Math.abs(v[k]), 0.01 * all))); }
  // Below an absorbing substrate's surface the transmitted power depends on the depth where it is taken, so only reflection is comparable.
  const lossy = absorbs(a) || absorbs(b);
  let worst: number | null = null; for (const q of quantities(kind, [a, b])) { if (lossy && !/^(R$|r:)/.test(q.id)) continue; const u = pick(a, q.id), v = pick(b, q.id); if (u !== null && v !== null) worst = Math.max(worst ?? 0, Math.abs(u - v)); } return worst;
}

/** Whether a material from a file has every number its kind needs. */
function whole(m: MaterialModel | undefined): boolean {
  const num = (...v: unknown[]) => v.every(x => typeof x === 'number' && Number.isFinite(x));
  switch (m?.kind) {
    case 'constant': return num(m.n, m.k);
    case 'oscillator': return num(m.epsilonInfinity) && Array.isArray(m.terms) && m.terms.every(t => num(t?.strength, t?.omega0, t?.gamma));
    case 'sellmeier': return Array.isArray(m.coefficients) && num(...m.coefficients);
    case 'tabulated-nk': return Array.isArray(m.samples) && m.samples.length > 0 && m.samples.every(v => Array.isArray(v) && v.length === 3 && num(...v));
    default: return false;
  }
}
/** Accepts a file written by `JSON.stringify(doc)` and rejects anything else with a reason. */
export function parseDoc(text: string): Doc {
  let d: Doc; try { d = JSON.parse(text); } catch { throw new Error('This is not a JSON file.'); }
  const s = d?.structure; const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (d?.version !== 1 || !s || !Array.isArray(s.layers) || !Array.isArray(s.materials) || !Array.isArray(d.runs)) throw new Error('This file is not a workbench structure.');
  if (!['grating', 'finite', 'crossed', 'body'].includes(s.kind) || ![s.period, s.periodY, s.latticeAngle, s.wavelength, s.theta, s.phi, s.psi].every(num)) throw new Error('The file is missing geometry or light-source values.');
  if (s.beam && !(num(s.beam.radius) && s.beam.radius >= 0.5 && s.beam.radius <= 20 && num(s.beam.samples) && s.beam.samples >= 11 && s.beam.samples <= 401)) throw new Error('The beam in the file is not usable.');
  if (s.layers.length > 300) throw new Error('At most 300 layers are supported.');
  if (typeof s.superstrate !== 'string' || typeof s.substrate !== 'string' || (s.polarization !== undefined && s.polarization !== 'TE' && s.polarization !== 'TM')) throw new Error('The file is missing the outer materials, or its polarization is unknown.');
  for (const l of s.layers) if (!num(l?.thickness) || typeof l.id !== 'string' || typeof l.material !== 'string' || !Array.isArray(l.shapes) || l.shapes.some(q => !q || typeof q.material !== 'string' || ![q.x, q.y, q.width, q.topWidth, q.skew, q.depth, q.topDepth].every(num) || typeof q.id !== 'string' || [q.turn, q.height, q.bottom].some(v => v !== undefined && !num(v)) || !['trapezoid', 'ellipse', 'sine'].includes(q.profile) || !['rectangle', 'ellipse', 'diamond', 'hexagon', 'triangle'].includes(q.plan))) throw new Error('A layer in the file is incomplete.');
  for (const m of s.materials) if (typeof m?.id !== 'string' || typeof m.name !== 'string' || !whole(m.model) || (m.range && !(Array.isArray(m.range) && m.range.length === 2 && m.range.every(num)))) throw new Error('A material in the file is incomplete.');
  return { version: 1, structure: { ...s, name: typeof s.name === 'string' ? s.name : 'Structure from a file', polarization: s.polarization ?? 'TE' }, runs: d.runs.filter(r => typeof r?.method === 'string' && num(r.slot)).map(r => ({ method: r.method, slot: r.slot, settings: r.settings ?? {} })), reference: String(d.reference ?? ''), ...(d.measurement ? { measurement: readMeasurement(d.measurement) } : {}) };
}
/** Table text (λ, n, k per line; k optional) to samples. */
export function parseTable(text: string, unit: 'nm' | 'um' = 'nm'): [number, number, number][] {
  const rows = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^[#;%a-zA-Zλ]/.test(l)).map((l, i) => {
    const v = l.split(/[\s,;]+/).filter(Boolean).map(Number); if (v.length < 2 || v.length > 3 || v.some(q => !Number.isFinite(q))) throw new Error(`Row ${i + 1} needs two or three numbers: wavelength, n, and k if known.`);
    return [v[0] * (unit === 'um' ? 1000 : 1), v[1], v[2] ?? 0] as [number, number, number];
  });
  if (!rows.length) throw new Error('Paste at least one row.'); rows.sort((a, b) => a[0] - b[0]);
  if (rows.some((r, i) => r[0] <= 0 || (i > 0 && r[0] === rows[i - 1][0]))) throw new Error('Wavelengths must be positive and different from each other.');
  if (rows.some(r => r[2] < 0)) throw new Error('Negative k means gain, which these solvers do not support.'); return rows;
}
