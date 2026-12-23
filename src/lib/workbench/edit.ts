/** Changes to a structure, shared by the drawing, the menus and the property panel. */
import { layer as makeLayer, outline, shape as makeShape, uid, wall, type Layer, type Selection, type Shape, type Structure } from './model';

export type Edited = { structure: Structure; selection: Selection };
export type ShapeTool = 'block' | 'ellipse' | 'sine';
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const tidy = (v: number) => Math.round(v * 100) / 100;
export const totalHeight = (s: Structure) => s.layers.reduce((a, l) => a + l.thickness, 0);
export function placed(s: Structure) { let z = 0; return s.layers.map((layer, index) => { const top = z; z += layer.thickness; return { layer, index, top }; }); }
export const updateLayer = (s: Structure, id: string, patch: Partial<Layer>): Structure => ({ ...s, layers: s.layers.map(l => l.id === id ? { ...l, ...patch } : l) });
export const updateShape = (s: Structure, id: string, patch: Partial<Shape>): Structure => ({ ...s, layers: s.layers.map(l => l.shapes.some(q => q.id === id) ? { ...l, shapes: l.shapes.map(q => q.id === id ? { ...q, ...patch } : q) } : l) });
export const findShape = (s: Structure, sel: Selection) => { if (sel.type !== 'shape') return null; const p = placed(s).find(v => v.layer.id === sel.layer), shape = p?.layer.shapes.find(q => q.id === sel.shape); return p && shape ? { ...p, shape } : null; };
export const materialUses = (s: Structure, id: string) => [s.superstrate, s.substrate, ...s.layers.flatMap(l => [l.material, ...l.shapes.map(q => q.material)])].filter(m => m === id).length;
/** Moves a position into the central period, where shapes are stored. */
const home = (s: Structure, x: number) => s.kind === 'finite' ? x : x - Math.round(x / s.period) * s.period;
/** The material a new shape gets: anything that stands out from what surrounds it. */
export const solidMaterial = (s: Structure, around: string, preferred?: string) => (preferred && preferred !== around && s.materials.some(m => m.id === preferred) ? preferred : s.layers.flatMap(l => l.shapes).map(q => q.material).find(m => m !== around) ?? s.materials.find(m => m.id !== around)?.id ?? around);

/** Inserts a layer before position `at` (0 is the top). */
export function insertLayer(s: Structure, at: number, thickness = 100): Edited {
  const l = makeLayer(thickness, s.layers[Math.min(at, s.layers.length - 1)]?.material ?? s.superstrate);
  return { structure: { ...s, layers: [...s.layers.slice(0, at), l, ...s.layers.slice(at)] }, selection: { type: 'layer', layer: l.id } };
}
/** Adds a layer below the selected one, or at the bottom. */
export const addLayer = (s: Structure, sel: Selection) => insertLayer(s, 'layer' in sel ? s.layers.findIndex(l => l.id === sel.layer) + 1 : s.layers.length);

export type Drawn = { tool: ShapeTool; x: number; width: number; /** Only for patterns drawn in the plan. */ y?: number; depth?: number; layer?: string; /** Without a layer: a new one on this side, this thick. */ side?: 'above' | 'below'; thickness?: number; material?: string };
export function drawShape(s: Structure, d: Drawn): Edited {
  const crossed = s.kind === 'crossed'; let t = s, l = s.layers.find(v => v.id === d.layer);
  if (!l) { const above = d.side === 'above'; l = makeLayer(Math.max(1, tidy(d.thickness ?? 200)), above ? s.superstrate : s.substrate); t = { ...s, layers: above ? [l, ...s.layers] : [...s.layers, l] }; }
  const width = Math.min(s.period, Math.max(1, tidy(d.width))), straight = crossed || d.tool === 'block', depth = Math.min(s.periodY, Math.max(1, tidy(d.depth ?? s.periodY * 0.4)));
  const q = makeShape(solidMaterial(s, l.material, d.material), width, { x: tidy(home(s, d.x)), y: tidy(d.y ?? 0), depth, topDepth: depth, plan: crossed && d.tool === 'ellipse' ? 'ellipse' : 'rectangle', profile: straight ? 'trapezoid' : d.tool as 'ellipse' | 'sine', topWidth: straight ? width : 0 });
  return { structure: updateLayer(t, l.id, { shapes: [...l.shapes, q] }), selection: { type: 'shape', layer: l.id, shape: q.id } };
}
/** Adds a shape without drawing it, in the first gap that has room. */
export function addShape(s: Structure, sel: Selection, tool: ShapeTool): Edited {
  const l = s.layers.find(v => 'layer' in sel && v.id === sel.layer) ?? s.layers.at(-1), width = Math.round(s.period * 0.3);
  const taken = (l?.shapes ?? []).map(q => extent(q)); const x = [0, -0.33, 0.33].map(k => Math.round(k * s.period)).find(c => taken.every(([a, b]) => c + width / 2 <= a || c - width / 2 >= b)) ?? 0;
  return drawShape(s, { tool, x, width, layer: l?.id, side: 'above' });
}
export function removeSelected(s: Structure, sel: Selection): Edited | null {
  if (sel.type === 'shape') { const l = s.layers.find(v => v.id === sel.layer); return l ? { structure: updateLayer(s, l.id, { shapes: l.shapes.filter(q => q.id !== sel.shape) }), selection: { type: 'layer', layer: l.id } } : null; }
  if (sel.type === 'layer') return { structure: { ...s, layers: s.layers.filter(l => l.id !== sel.layer) }, selection: { type: 'cell' } };
  if (sel.type === 'material' && !materialUses(s, sel.material)) return { structure: { ...s, materials: s.materials.filter(m => m.id !== sel.material) }, selection: { type: 'cell' } };
  return null;
}
export function duplicateSelected(s: Structure, sel: Selection): Edited | null {
  if (sel.type === 'layer') { const i = s.layers.findIndex(l => l.id === sel.layer), l = s.layers[i]; if (!l) return null; const c = { ...l, id: uid('layer'), shapes: l.shapes.map(q => ({ ...q, id: uid('shape') })) }; return { structure: { ...s, layers: [...s.layers.slice(0, i + 1), c, ...s.layers.slice(i + 1)] }, selection: { type: 'layer', layer: c.id } }; }
  const found = findShape(s, sel); if (!found) return null; const { layer: l, shape: q } = found, [a, b] = extent(q), step = Math.min(b - a, s.period / 2); const c = { ...q, id: uid('shape'), x: tidy(home(s, q.x + step)) };
  return { structure: updateLayer(s, l.id, { shapes: [...l.shapes, c] }), selection: { type: 'shape', layer: l.id, shape: c.id } };
}

/** `count` copies of `size` layers, starting at layer `first`. */
export type Group = { first: number; size: number; count: number };
const print = (l: Layer) => JSON.stringify([l.thickness, l.material, l.shapes.map(q => ({ ...q, id: 0 }))]);
/** Groups of two or more layers that repeat at least once, the smallest cell first. */
function groups(s: Structure): Group[] {
  const p = s.layers.map(print), out: Group[] = [];
  for (let size = 2; size <= p.length / 2; size++) for (let first = 0; first + 2 * size <= p.length;) { let end = first; while (end + size < p.length && p[end] === p[end + size]) end++; const count = Math.floor((end - first + size) / size); if (count > 1 && new Set(p.slice(first, first + size)).size > 1) { out.push({ first, size, count }); first += size * count; } else first = Math.max(first + 1, end - size + 1); }
  return out;
}
export const repeatAt = (s: Structure, layer: number): Group | null => groups(s).find(g => layer >= g.first && layer < g.first + g.size * g.count) ?? null;
export const mainRepeat = (s: Structure): Group | null => groups(s).reduce<Group | null>((a, b) => !a || b.size * b.count > a.size * a.count ? b : a, null);
const copyLayer = (l: Layer): Layer => ({ ...l, id: uid('layer'), shapes: l.shapes.map(q => ({ ...q, id: uid('shape') })) });
/** Sets how often a group repeats. Copies are added and removed at its lower end. */
export function setRepeat(s: Structure, g: Group, count: number): Structure {
  const end = g.first + g.size * g.count, cell = s.layers.slice(g.first, g.first + g.size), kept = s.layers.slice(g.first, g.first + g.size * Math.min(count, g.count));
  return { ...s, layers: [...s.layers.slice(0, g.first), ...kept, ...Array.from({ length: Math.max(0, count - g.count) }, () => cell.map(copyLayer)).flat(), ...s.layers.slice(end)] };
}
/** Changes a layer and its copies in the group. */
export const updateCopies = (s: Structure, g: Group, layer: number, patch: Partial<Layer>): Structure => ({ ...s, layers: s.layers.map((l, i) => i >= g.first && i < g.first + g.size * g.count && (i - layer) % g.size === 0 ? { ...l, ...patch } : l) });

/** Leftmost and rightmost point of a shape. */
export function extent(q: Shape, crossed = false): [number, number] {
  if (!crossed && q.profile !== 'trapezoid') return [q.x - q.width / 2, q.x + q.width / 2];
  return [Math.min(q.x - q.width / 2, q.x + q.skew - q.topWidth / 2), Math.max(q.x + q.width / 2, q.x + q.skew + q.topWidth / 2)];
}
/** Handles around a shape, as positions in the layer. Corners of straight shapes sit on the walls, so they can set a slope. */
export function handles(q: Shape, thickness: number, crossed = false): { id: Handle; x: number; z: number }[] {
  const [a, b] = extent(q, crossed), straight = crossed || q.profile === 'trapezoid'; const top = straight ? [q.x + q.skew - q.topWidth / 2, q.x + q.skew + q.topWidth / 2] : [a, b], bottom = straight ? [q.x - q.width / 2, q.x + q.width / 2] : [a, b], mid = straight ? wall(q, 0.5, crossed) ?? [a, b] : [a, b];
  return [{ id: 'nw', x: top[0], z: 0 }, { id: 'n', x: (top[0] + top[1]) / 2, z: 0 }, { id: 'ne', x: top[1], z: 0 }, { id: 'e', x: mid[1], z: thickness / 2 }, { id: 'se', x: bottom[1], z: thickness }, { id: 's', x: (bottom[0] + bottom[1]) / 2, z: thickness }, { id: 'sw', x: bottom[0], z: thickness }, { id: 'w', x: mid[0], z: thickness / 2 }];
}
/** Where a dragged handle leads. `x` and `z` are the pointer in the layer as it was when the drag began. */
export function resize(s: Structure, from: { layer: Layer; shape: Shape }, handle: Handle, x: number, z: number, snap: (v: number) => number): Structure {
  const { layer: l, shape: q } = from, crossed = s.kind === 'crossed', straight = crossed || q.profile === 'trapezoid'; const inside = (v: number) => tidy(Math.min(s.period, Math.max(0, v)));
  if (straight && handle.length === 2) return updateShape(s, q.id, handle[0] === 'n' ? { topWidth: inside(2 * Math.abs(snap(x) - q.x - q.skew)) } : { width: Math.max(1, inside(2 * Math.abs(snap(x) - q.x))) });
  let next = s; const side = handle.at(-1);
  if (side === 'e' || side === 'w') {
    const [a, b] = extent(q, crossed), fixed = side === 'e' ? a : b, at = handles(q, l.thickness, crossed).find(h => h.id === side)!.x, sign = side === 'e' ? 1 : -1;
    const widest = Math.max(q.width, straight ? q.topWidth : 0), k = Math.min(s.period / widest, Math.max(1, sign * (snap(x) - fixed)) / Math.max(1e-9, sign * (at - fixed)));
    next = updateShape(next, q.id, { width: tidy(q.width * k), topWidth: tidy(q.topWidth * k), skew: tidy(q.skew * k), x: tidy(fixed + (q.x - fixed) * k) });
  }
  if (handle[0] === 's') next = updateLayer(next, l.id, { thickness: Math.max(1, tidy(snap(z))) });
  if (handle[0] === 'n') next = updateLayer(next, l.id, { thickness: Math.max(1, tidy(snap(l.thickness - z))) });
  return next;
}

/** Outlines of a shape in the x–z plane at height y, including rows of the lattice that reach into that plane. */
export function sections(s: Structure, q: Shape, thickness: number, y = 0): [number, number][][] {
  if (s.kind !== 'crossed') return [outline(q, thickness)];
  const a = s.latticeAngle * Math.PI / 180, vx = s.periodY * Math.cos(a), vy = s.periodY * Math.sin(a);
  return [0, -1, 1].flatMap(j => {
    const v = Math.abs(y - q.y - j * vy), half = (depth: number, width: number) => { const f = depth ? 2 * v / depth : 2; return f >= 1 ? 0 : width / 2 * (q.plan === 'ellipse' ? Math.sqrt(1 - f * f) : q.plan === 'diamond' ? 1 - f : 1); };
    const b = half(q.depth, q.width), t = half(q.topDepth, q.topWidth), x = q.x + j * vx; return b + t <= 0 ? [] : [[[x + q.skew - t, 0], [x - b, thickness], [x + b, thickness], [x + q.skew + t, 0]] as [number, number][]];
  });
}

const NAMES = { trapezoid: 'Block', ellipse: 'Ellipse', sine: 'Sine' }, PLANS = { rectangle: 'Block', ellipse: 'Ellipse', diamond: 'Diamond' };
export const shapeKind = (s: Structure, q: Shape) => s.kind === 'crossed' ? PLANS[q.plan] : NAMES[q.profile];
/** Shapes are numbered per kind, from the top layer down. */
export function shapeName(s: Structure, id: string): string {
  const all = s.layers.flatMap(l => l.shapes), q = all.find(v => v.id === id); if (!q) return 'Shape'; const kind = shapeKind(s, q); return `${kind} ${all.filter(v => shapeKind(s, v) === kind).indexOf(q) + 1}`;
}
export function selectionName(s: Structure, sel: Selection): string {
  if (sel.type === 'shape') return shapeName(s, sel.shape); if (sel.type === 'layer') return `Layer ${s.layers.findIndex(l => l.id === sel.layer) + 1}`;
  if (sel.type === 'material') return s.materials.find(m => m.id === sel.material)?.name ?? 'Material'; if (sel.type === 'method') return 'Method';
  return { source: 'Light', cell: s.kind === 'finite' ? 'Window' : 'Unit cell', superstrate: 'Superstrate', substrate: 'Substrate' }[sel.type];
}
/** Gives the selected part, or the part last worked on, another material. */
export function assignMaterial(s: Structure, sel: Selection, material: string): Structure {
  if (sel.type === 'shape') return updateShape(s, sel.shape, { material }); if (sel.type === 'layer') return updateLayer(s, sel.layer, { material }); if (sel.type === 'superstrate' || sel.type === 'substrate') return { ...s, [sel.type]: material }; return s;
}
