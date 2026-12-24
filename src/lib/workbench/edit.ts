/** Changes to a structure, shared by the drawing, the menus and the property panel. */
import { ends, isAlone, isSolid, layer as makeLayer, outline, shape as makeShape, uid, wall, widthAt, type Layer, type Plan, type Profile, type Selection, type Shape, type Structure } from './model';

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
const home = (s: Structure, x: number) => isAlone(s.kind) ? x : x - Math.round(x / s.period) * s.period;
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
  const solid = isSolid(s.kind); let t = s, l = s.layers.find(v => v.id === d.layer);
  if (!l) { const above = d.side === 'above'; l = makeLayer(Math.max(1, tidy(d.thickness ?? 200)), above ? s.superstrate : s.substrate); t = { ...s, layers: above ? [l, ...s.layers] : [...s.layers, l] }; }
  const width = Math.min(s.period, Math.max(1, tidy(d.width))), straight = solid || d.tool === 'block', depth = Math.min(s.periodY, Math.max(1, tidy(d.depth ?? s.periodY * 0.4)));
  const q = makeShape(solidMaterial(s, l.material, d.material), width, { x: tidy(home(s, d.x)), y: tidy(d.y ?? 0), depth, topDepth: depth, plan: solid && d.tool === 'ellipse' ? 'ellipse' : 'rectangle', profile: straight ? 'trapezoid' : d.tool as 'ellipse' | 'sine', topWidth: straight ? width : 0 });
  return { structure: roomy(updateLayer(t, l.id, { shapes: [...l.shapes, q] })), selection: { type: 'shape', layer: l.id, shape: q.id } };
}
/** Adds a shape without drawing it, in the first gap that has room. */
export function addShape(s: Structure, sel: Selection, tool: ShapeTool): Edited {
  if (isSolid(s.kind)) return addForm(s, sel, tool === 'ellipse' ? 'cylinder' : 'box');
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
  const found = findShape(s, sel); if (!found) return null; const { layer: l, shape: q } = found, [a, b] = extent(q), step = Math.min(b - a, s.period / 2); const c = { ...q, id: uid('shape'), x: tidy(home(s, q.x + step * (s.kind === 'body' ? 1.2 : 1))) };
  return { structure: roomy(updateLayer(s, l.id, { shapes: [...l.shapes, c] })), selection: { type: 'shape', layer: l.id, shape: c.id } };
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

const CORNERS: Record<Exclude<Plan, 'ellipse'>, [number, number][]> = { rectangle: [[1, 1], [-1, 1], [-1, -1], [1, -1]], diamond: [[1, 0], [0, 1], [-1, 0], [0, -1]], hexagon: [[1, 0], [0.5, 1], [-0.5, 1], [-1, 0], [-0.5, -1], [0.5, -1]], triangle: [[-1, -1], [1, -1], [0, 1]] };
/** Corners of a plan inside the square from −1 to 1, counter-clockwise. A round one gets `n` of them. */
export const corners = (plan: Plan, n = 48): [number, number][] => plan === 'ellipse' ? Array.from({ length: n }, (_, i) => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n)]) : CORNERS[plan];
/** Turns a vector of the shape's own axes into x and y. */
export const turned = (q: { turn?: number }, u: number, v: number): [number, number] => { if (!q.turn) return [u, v]; const a = q.turn * Math.PI / 180; return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]; };
/** Outline of a solid from above at relative depth s, in x and y. */
export function planAt(q: Shape, s: number, n = 48): [number, number][] {
  const w = widthAt(q, s, q.topWidth, q.width) / 2, d = widthAt(q, s, q.topDepth, q.depth) / 2, cx = q.x + (q.profile === 'trapezoid' ? q.skew * (1 - s) : 0); return corners(q.plan, n).map(([u, v]) => { const [x, y] = turned(q, u * w, v * d); return [cx + x, q.y + y]; });
}
/** Largest relative depths of a solid's outline: its ends, or the middle or bottom of a curved one. */
const widest = (q: Shape) => q.profile === 'trapezoid' ? [0, 1] : q.profile === 'ellipse' ? [0.5] : [1];
/** Room a solid takes along x (0) or y (1). */
export const spread = (q: Shape, axis: 0 | 1): [number, number] => { const v = widest(q).flatMap(s => planAt(q, s).map(p => p[axis])); return [Math.min(...v), Math.max(...v)]; };
/** Leftmost and rightmost point of a shape. */
export function extent(q: Shape): [number, number] {
  if (q.turn) return spread(q, 0); if (q.profile !== 'trapezoid') return [q.x - q.width / 2, q.x + q.width / 2];
  return [Math.min(q.x - q.width / 2, q.x + q.skew - q.topWidth / 2), Math.max(q.x + q.width / 2, q.x + q.skew + q.topWidth / 2)];
}
/** Handles around a shape, as positions in the layer. Corners of straight shapes sit on the walls, so they can set a slope. */
export function handles(q: Shape, thickness: number): { id: Handle; x: number; z: number }[] {
  const [a, b] = extent(q), [up, low] = ends(q, thickness), middle = (up + low) / 2; if (q.turn) return [{ id: 'n', x: (a + b) / 2, z: up }, { id: 's', x: (a + b) / 2, z: low }];
  const straight = q.profile === 'trapezoid'; const top = straight ? [q.x + q.skew - q.topWidth / 2, q.x + q.skew + q.topWidth / 2] : [a, b], bottom = straight ? [q.x - q.width / 2, q.x + q.width / 2] : [a, b], mid = straight ? wall(q, 0.5) ?? [a, b] : [a, b];
  return [{ id: 'nw', x: top[0], z: up }, { id: 'n', x: (top[0] + top[1]) / 2, z: up }, { id: 'ne', x: top[1], z: up }, { id: 'e', x: mid[1], z: middle }, { id: 'se', x: bottom[1], z: low }, { id: 's', x: (bottom[0] + bottom[1]) / 2, z: low }, { id: 'sw', x: bottom[0], z: low }, { id: 'w', x: mid[0], z: middle }];
}
/** Where a dragged handle leads. `x` and `z` are the pointer in the layer as it was when the drag began. */
export function resize(s: Structure, from: { layer: Layer; shape: Shape }, handle: Handle, x: number, z: number, snap: (v: number) => number): Structure {
  const { layer: l, shape: q } = from, straight = q.profile === 'trapezoid'; const inside = (v: number) => tidy(Math.min(s.period, Math.max(0, v)));
  if (straight && handle.length === 2) return updateShape(s, q.id, handle[0] === 'n' ? { topWidth: inside(2 * Math.abs(snap(x) - q.x - q.skew)) } : { width: Math.max(1, inside(2 * Math.abs(snap(x) - q.x))) });
  let next = s; const side = handle.at(-1);
  if (side === 'e' || side === 'w') {
    const [a, b] = extent(q), fixed = side === 'e' ? a : b, at = handles(q, l.thickness).find(h => h.id === side)!.x, sign = side === 'e' ? 1 : -1;
    const widest = Math.max(q.width, straight ? q.topWidth : 0), k = Math.min(s.period / widest, Math.max(1, sign * (snap(x) - fixed)) / Math.max(1e-9, sign * (at - fixed)));
    next = updateShape(next, q.id, { width: tidy(q.width * k), topWidth: tidy(q.topWidth * k), skew: tidy(q.skew * k), x: tidy(fixed + (q.x - fixed) * k) });
  }
  if (q.height !== undefined && isSolid(s.kind)) { const [up, low] = ends(q, l.thickness); if (handle[0] === 's') next = pull(next, q.id, 'z-', snap(z) - low); if (handle[0] === 'n') next = pull(next, q.id, 'z+', up - snap(z)); return next; }
  if (handle[0] === 's') next = updateLayer(next, l.id, { thickness: Math.max(1, tidy(snap(z))) });
  if (handle[0] === 'n') next = updateLayer(next, l.id, { thickness: Math.max(1, tidy(snap(l.thickness - z))) });
  return next;
}

// Modelling in three dimensions.

export type Form = 'box' | 'cylinder' | 'sphere' | 'cone' | 'pyramid' | 'hexagon' | 'triangle' | 'dome';
export const FORMS: { id: Form; name: string; plan: Plan; profile: Profile; /** Size of the top against the bottom. */ top: number; /** Depth against the width. */ deep?: number }[] = [
  { id: 'box', name: 'Block', plan: 'rectangle', profile: 'trapezoid', top: 1 }, { id: 'cylinder', name: 'Cylinder', plan: 'ellipse', profile: 'trapezoid', top: 1 }, { id: 'sphere', name: 'Sphere', plan: 'ellipse', profile: 'ellipse', top: 0 }, { id: 'cone', name: 'Cone', plan: 'ellipse', profile: 'trapezoid', top: 0 },
  { id: 'pyramid', name: 'Pyramid', plan: 'rectangle', profile: 'trapezoid', top: 0 }, { id: 'hexagon', name: 'Hexagon', plan: 'hexagon', profile: 'trapezoid', top: 1, deep: Math.sqrt(3) / 2 }, { id: 'triangle', name: 'Triangle', plan: 'triangle', profile: 'trapezoid', top: 1, deep: Math.sqrt(3) / 2 }, { id: 'dome', name: 'Dome', plan: 'ellipse', profile: 'sine', top: 0 },
];
/** Widens the window until every object keeps a distance from its edge. Only for objects that stand alone. */
export function roomy(s: Structure): Structure {
  if (s.kind !== 'body') return s; const all = s.layers.flatMap(l => l.shapes), need = (axis: 0 | 1) => Math.max(0, ...all.flatMap(q => spread(q, axis)).map(Math.abs)) * 2 + s.wavelength / 2, wide = (now: number, n: number) => n > now ? Math.ceil(n / 50) * 50 : now;
  const period = wide(s.period, need(0)), periodY = wide(s.periodY, need(1)); return period === s.period && periodY === s.periodY ? s : { ...s, period, periodY };
}
/** Puts shapes back into a layer although their ends may lie outside it. An outermost layer of the same material as the medium beside it follows them; any other layer keeps its thickness, and the shapes stay inside. */
/** Whether a layer gets thicker when a shape in it does: it is the outermost one and made of the same medium. */
export const grows = (s: Structure, l: Layer) => (l === s.layers[0] && l.material === s.superstrate) || (l === s.layers.at(-1) && l.material === s.substrate);
function settle(s: Structure, l: Layer, shapes: Shape[]): Structure {
  const i = s.layers.findIndex(v => v.id === l.id), up = i === 0 && l.material === s.superstrate, down = i === s.layers.length - 1 && l.material === s.substrate; let list = shapes.map(q => ({ ...q, height: q.height ?? l.thickness, bottom: q.height === undefined ? 0 : q.bottom ?? 0 }));
  const low = down ? Math.min(0, ...list.map(q => q.bottom)) : 0; list = list.map(q => ({ ...q, bottom: q.bottom - low })); const thickness = tidy(up && list.length ? Math.max(...list.map(q => Math.max(0, q.bottom) + q.height)) : l.thickness - low);
  return updateLayer(s, l.id, { thickness, shapes: list.map(q => { const height = tidy(Math.min(thickness, q.height)), bottom = tidy(Math.min(thickness - height, Math.max(0, q.bottom))), { height: _, bottom: __, ...rest } = q; return Math.abs(height - thickness) < 0.02 ? rest : { ...rest, height, bottom }; }) });
}
/** Moves a shape. Heights count upwards. */
export function moveShape(s: Structure, id: string, dx: number, dy: number, dz = 0): Structure {
  const l = s.layers.find(v => v.shapes.some(q => q.id === id)), q = l?.shapes.find(v => v.id === id); if (!l || !q) return s; const solid = isSolid(s.kind), hold = (v: number, m: number) => tidy(Math.min(m, Math.max(-m, v)));
  const shapes = l.shapes.map(v => v.id === id ? { ...v, x: hold(v.x + dx, s.kind === 'body' ? 1e5 : s.period), ...(solid ? { y: hold(v.y + dy, s.kind === 'body' ? 1e5 : s.periodY) } : {}) } : v); if (!dz || !solid) return roomy(updateLayer(s, l.id, { shapes }));
  return roomy(settle(s, l, shapes.map(v => v.id === id ? { ...v, height: v.height ?? l.thickness, bottom: (v.height === undefined ? 0 : v.bottom ?? 0) + dz } : v)));
}
export type Face = 'x+' | 'x-' | 'y+' | 'y-' | 'z+' | 'z-';
/** Pulls one side of a shape outwards by `d` along the shape's own axis while the opposite side stays in place. */
export function pull(s: Structure, id: string, face: Face, d: number): Structure {
  const l = s.layers.find(v => v.shapes.some(q => q.id === id)), q = l?.shapes.find(v => v.id === id); if (!l || !q || !d) return s; const solid = isSolid(s.kind);
  if (face[0] === 'z') { if (!solid) return updateLayer(s, l.id, { thickness: Math.max(1, tidy(l.thickness + d)) }); const high = q.height ?? l.thickness, low = q.height === undefined ? 0 : q.bottom ?? 0, height = Math.max(1, high + d); return settle(s, l, l.shapes.map(v => v.id === id ? { ...v, height, bottom: face === 'z+' ? low : low + high - height } : v)); }
  const flat = q.profile === 'trapezoid', sign = face[1] === '+' ? 1 : -1, x = face[0] === 'x', [low, high, skew] = x ? [q.width, flat ? q.topWidth : 0, flat ? q.skew : 0] : [q.depth, flat ? q.topDepth : 0, 0], size = Math.max(low, high), a = Math.min(-low / 2, skew - high / 2), b = Math.max(low / 2, skew + high / 2);
  const reach = b - a, most = s.kind === 'body' ? 1e5 : x ? s.period : s.periodY, k = Math.min(most / size, Math.max(1, reach + d) / Math.max(1e-9, reach)), shift = (sign > 0 ? a : b) * (1 - k), [mx, my] = turned(q, x ? shift : 0, x ? 0 : shift);
  return roomy(updateShape(s, id, { x: tidy(q.x + mx), y: tidy(q.y + my), ...(x ? { width: tidy(q.width * k), topWidth: tidy(q.topWidth * k), skew: tidy(q.skew * k) } : { depth: tidy(q.depth * k), topDepth: tidy(q.topDepth * k) }) }));
}
/** Sets the height of a solid, or its distance from the bottom of the layer. */
export function setEnds(s: Structure, id: string, patch: { height?: number; bottom?: number }): Structure {
  const l = s.layers.find(v => v.shapes.some(q => q.id === id)); return l ? settle(s, l, l.shapes.map(q => q.id === id ? { ...q, height: patch.height ?? q.height ?? l.thickness, bottom: patch.bottom ?? (q.height === undefined ? 0 : q.bottom ?? 0) } : q)) : s;
}
/** Whether a solid is a circle from above, and a full sphere. */
export const isRound = (q: Shape) => q.plan === 'ellipse' && Math.abs(q.width - q.depth) < 1e-6 && (q.profile !== 'trapezoid' || Math.abs(q.topWidth - q.topDepth) < 1e-6);
export const isSphere = (q: Shape, thickness: number) => isRound(q) && q.profile === 'ellipse' && Math.abs(q.width - (q.height ?? thickness)) < 0.02;
/** Sets the diameter of a round solid; a sphere keeps its shape and its lower end. */
export function setDiameter(s: Structure, id: string, v: number): Structure {
  const l = s.layers.find(o => o.shapes.some(q => q.id === id)), q = l?.shapes.find(o => o.id === id); if (!l || !q) return s; const k = q.width > 0 ? v / q.width : 0, ball = isSphere(q, l.thickness), next = roomy(updateShape(s, id, { width: v, depth: v, topWidth: q.topWidth === q.width ? v : tidy(q.topWidth * k), topDepth: q.topDepth === q.depth ? v : tidy(q.topDepth * k), skew: tidy(q.skew * k) }));
  return ball ? l.shapes.length === 1 && q.height === undefined ? updateLayer(next, l.id, { thickness: v }) : setEnds(next, id, { height: v }) : next;
}
/** Adds a solid at a place, or in the first gap that has room. `bottom` is its height above the bottom of the layer. */
export function addForm(s: Structure, sel: Selection, form: Form, at: { x?: number; y?: number; bottom?: number; layer?: string; material?: string } = {}): Edited {
  const f = FORMS.find(v => v.id === form)!; let t = s, l = s.layers.find(v => v.id === at.layer) ?? s.layers.find(v => 'layer' in sel && v.id === sel.layer) ?? s.layers.find(v => v.shapes.length) ?? s.layers[0]; const before = findShape(s, sel)?.shape;
  const own = s.layers.flatMap(v => v.shapes.map(q => Math.max(q.width, q.topWidth))), typical = own.length && own[0] < 0.6 * Math.min(s.period, s.periodY) ? own[0] : 0.3 * Math.min(s.period, s.periodY), width = Math.max(1, Math.round(typical)), depth = tidy(width * (f.deep ?? 1));
  if (!l) { l = makeLayer(width, s.superstrate); t = { ...s, layers: [l] }; }
  const taken = l.shapes.map(q => [spread(q, 0), spread(q, 1)]), free = (x: number, y: number) => taken.every(([a, b]) => x + width / 2 <= a[0] || x - width / 2 >= a[1] || y + depth / 2 <= b[0] || y - depth / 2 >= b[1]);
  const steps = [0, 1, -1, 2, -2], [px, py] = s.kind === 'body' ? [width * 1.25, depth * 1.25] : [s.period / 3, s.periodY / 3], spots = steps.flatMap(j => steps.map(i => [Math.round(i * px), Math.round(j * py)])).filter(([x, y]) => s.kind === 'body' || Math.abs(x) + width / 2 <= s.period / 2 && Math.abs(y) + depth / 2 <= s.periodY / 2).sort((a, b) => Math.hypot(...a as [number, number]) - Math.hypot(...b as [number, number]));
  const spot = spots.find(([x, y]) => free(x, y)) ?? [0, 0], x = tidy(at.x ?? spot[0]), y = tidy(at.y ?? spot[1]), fills = s.kind === 'crossed' && form !== 'sphere' && !at.bottom, height = form === 'sphere' || s.kind === 'body' ? width : before ? before.height ?? l.thickness : Math.min(width, Math.max(l.thickness, 1));
  const q = makeShape(solidMaterial(s, l.material, at.material), width, { x, y, depth, plan: f.plan, profile: f.profile, topWidth: width * f.top, topDepth: depth * f.top, ...(fills ? {} : { height, bottom: at.bottom ?? 0 }) });
  return { structure: roomy(fills ? updateLayer(t, l.id, { shapes: [...l.shapes, q] }) : settle(t, l, [...l.shapes, q])), selection: { type: 'shape', layer: l.id, shape: q.id } };
}

/** Adds a solid where someone points: `up` is the height of that place above the substrate. */
export function placeForm(s: Structure, sel: Selection, form: Form, x: number, y: number, up: number): Edited {
  const total = totalHeight(s), h = Math.max(0, up); let i = -1, low = 0;
  // A place on the border of two layers belongs to the upper one. On top of everything, a layer of the surrounding material grows with the solid.
  for (let k = s.layers.length - 1, at = 0; k >= 0; at += s.layers[k--].thickness) if (h > at - 0.5 && (h < at + s.layers[k].thickness - 0.5 || k === 0 && s.layers[0].material === s.superstrate)) { i = k; low = at; break; }
  if (i >= 0) return addForm(s, sel, form, { x, y, bottom: tidy(Math.max(0, h - low)), layer: s.layers[i].id });
  const fresh = makeLayer(100, s.superstrate), made = addForm({ ...s, layers: [fresh, ...s.layers] }, { type: 'layer', layer: fresh.id }, form, { x, y, layer: fresh.id }), q = findShape(made.structure, made.selection)!.shape;
  return total ? { ...made, structure: updateLayer(made.structure, fresh.id, { thickness: q.height ?? q.width, shapes: [{ ...q, height: undefined, bottom: undefined }] }) } : made;
}

/** Outlines of a shape in the x–z plane at height y, including rows of the lattice that reach into that plane. */
export function sections(s: Structure, q: Shape, thickness: number, y = 0): [number, number][][] {
  if (!isSolid(s.kind)) return [outline(q, thickness)];
  const a = s.latticeAngle * Math.PI / 180, vx = s.periodY * Math.cos(a), vy = s.periodY * Math.sin(a), [up, low] = ends(q, thickness);
  return (s.kind === 'body' ? [0] : [0, -1, 1]).flatMap(j => {
    const at = y - j * vy, plain = q.profile === 'trapezoid' && q.topWidth === q.width && q.topDepth === q.depth && (!q.skew || !q.turn), steps = plain || q.profile === 'trapezoid' && !q.turn && Math.abs(at - q.y) < 1e-9 ? 1 : 48, left: [number, number][] = [], right: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const d = steps === 1 || q.profile === 'trapezoid' ? i / steps : (1 - Math.cos(Math.PI * i / steps)) / 2, p = planAt(q, d, 96); let lo = Infinity, hi = -Infinity;
      p.forEach((u, k) => { const v = p[(k + 1) % p.length], [e, f] = [u[1] - at, v[1] - at]; for (const x of e * f < 0 ? [u[0] + (v[0] - u[0]) * e / (e - f)] : Math.abs(e) < 1e-9 ? [u[0]] : []) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }); if (hi < lo) continue; const z = up + d * (low - up); left.push([lo + j * vx, z]); right.push([hi + j * vx, z]);
    }
    return left.length > 1 ? [[...left, ...right.reverse()]] : [];
  });
}

const FLAT = { trapezoid: 'Block', ellipse: 'Ellipse', sine: 'Sine' }, PLANS: Record<Plan, string> = { rectangle: 'Block', ellipse: 'Cylinder', diamond: 'Diamond', hexagon: 'Hexagon', triangle: 'Triangle' };
export function shapeKind(s: Structure, q: Shape): string {
  if (!isSolid(s.kind)) return FLAT[q.profile]; if (q.profile === 'sine') return 'Dome'; if (q.profile === 'trapezoid') return q.topWidth || q.topDepth ? PLANS[q.plan] : q.plan === 'ellipse' ? 'Cone' : 'Pyramid';
  return isSphere(q, s.layers.find(l => l.shapes.includes(q))?.thickness ?? 0) ? 'Sphere' : 'Ellipsoid';
}
/** Shapes are numbered per kind, from the top layer down. */
export function shapeName(s: Structure, id: string): string {
  const all = s.layers.flatMap(l => l.shapes), q = all.find(v => v.id === id); if (!q) return 'Shape'; const kind = shapeKind(s, q); return `${kind} ${all.filter(v => shapeKind(s, v) === kind).indexOf(q) + 1}`;
}
export function selectionName(s: Structure, sel: Selection): string {
  if (sel.type === 'shape') return shapeName(s, sel.shape); if (sel.type === 'layer') return `Layer ${s.layers.findIndex(l => l.id === sel.layer) + 1}`;
  if (sel.type === 'material') return s.materials.find(m => m.id === sel.material)?.name ?? 'Material'; if (sel.type === 'method') return 'Method';
  return { source: 'Light', cell: isAlone(s.kind) ? 'Window' : 'Unit cell', superstrate: 'Superstrate', substrate: 'Substrate' }[sel.type];
}
/** Gives the selected part, or the part last worked on, another material. */
export function assignMaterial(s: Structure, sel: Selection, material: string): Structure {
  if (sel.type === 'shape') return updateShape(s, sel.shape, { material }); if (sel.type === 'layer') return updateLayer(s, sel.layer, { material }); if (sel.type === 'superstrate' || sel.type === 'substrate') return { ...s, [sel.type]: material }; return s;
}
