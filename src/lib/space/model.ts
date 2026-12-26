/** Structures in a box that change in time: what a document holds, which parts and values it has, and which methods can solve it. */
import { LOOP, STRAIGHT, faults, problem, rest, type Circuit, type Grid } from './circuit';
import type { GlyphName } from '../../components/workbench/icons';

export type Form = 'loop' | 'straight';
export type Detail = 'draft' | 'medium' | 'fine' | 'finest';
export interface SpaceDoc { version: 1; kind: 'space'; name: string; form: Form; values: Circuit; detail: Detail; /** The first one is shown in the picture when the document opens. */ methods: string[] }
/** An example of a page. `stored`: a recording that was calculated before and shows as long as nothing is changed. */
export interface SpaceExample { id: string; title: string; doc: SpaceDoc; stored?: string; /** Moment in ps, and the field to begin with: 1 electric, 2 magnetic. */ time?: number; show?: number }
export interface SpaceSetup { examples: SpaceExample[] }
export const DETAILS: Record<Detail, Grid & { name: string }> = { draft: { name: 'Draft', cell: .8, across: 3 }, medium: { name: 'Medium', cell: .5, across: 5 }, fine: { name: 'Fine', cell: .35, across: 7 }, finest: { name: 'Finest', cell: .25, across: 10 } };

export interface Field { key: keyof Circuit; label: string; unit: string; min: number; max: number; step: number; hint?: string }
export interface Piece { id: string; name: string; glyph: GlyphName; fields: Field[]; detail: (c: Circuit) => string }
const f = (key: keyof Circuit, label: string, unit: string, min: number, max: number, step: number, hint?: string): Field => ({ key, label, unit, min, max, step, ...(hint && { hint }) }), plain = (v: number) => String(+v.toPrecision(4));
const plates: Piece = { id: 'plates', name: 'Plates', glyph: 'cylinder', detail: c => `${plain(2 * c.radius)} mm wide`, fields: [f('radius', 'Radius', 'mm', 4, 16, .5), f('gap', 'Distance', 'mm', .3, 5, .1, 'From plate to plate')] }, clock: Piece = { id: 'time', name: 'Time and space', glyph: 'cell', detail: c => `${plain(c.time)} ns`, fields: [f('time', 'Time', 'ns', .5, 20, .5, 'How long the fields are followed'), f('room', 'Free space', 'mm', 8, 30, .5, 'Air around the circuit, up to the open sides')] };
const source: Piece = { id: 'source', name: 'Source', glyph: 'light', detail: c => `${plain(c.volt)} V, ${plain(c.ohm)} Ω`, fields: [f('volt', 'Voltage', 'V', .01, 1000, .5), f('ohm', 'Resistor', 'Ω', 1, 2000, 5), f('rise', 'Switch closes in', 'ps', 5, 3000, 5, 'Time from 10% to 90% of the voltage'), f('at', 'Half closed at', 'ps', 8, 5000, 5)] };
export const FORMS: Record<Form, { name: string; about: string; pieces: Piece[]; start: Circuit }> = {
  loop: { name: 'Capacitor in a loop', about: 'Two round plates in a loop of wire with a source and a switch', start: LOOP, pieces: [source, plates, { id: 'wire', name: 'Loop of wire', glyph: 'cylinder', detail: c => `${plain(c.width)} × ${plain(c.height)} mm`, fields: [f('width', 'Width', 'mm', 8, 60, 1, 'From the middle of the plates to the source'), f('height', 'Height', 'mm', 11, 50, 1), f('wire', 'Radius of the wire', 'mm', .25, 1.5, .05)] }, clock] },
  straight: { name: 'Capacitor on straight wires', about: 'The same plates in a round metal can, alike in every direction', start: STRAIGHT, pieces: [source, plates, { id: 'wire', name: 'Wires and can', glyph: 'cylinder', detail: c => `${plain(c.height)} mm high`, fields: [f('height', 'Height', 'mm', 11, 50, 1), f('wire', 'Radius of the wire', 'mm', .25, 1.5, .05), f('can', 'Radius of the can', 'mm', 10, 40, 1)] }, { ...clock, fields: clock.fields.slice(0, 1) }] },
};
export interface Way { id: string; name: string; short: string; summary: string; watch: string; forms: Form[]; /** A formula, which needs no solver. */ formula?: boolean }
export const WAYS: Way[] = [
  { id: 'waves', name: 'Waves in time (FDTD)', short: 'Waves in time', forms: ['loop', 'straight'], summary: 'Finite differences in time. The box is cut into cells, and every small step of time changes each field through its neighbours.', watch: 'It takes the longest. Every halving of the cells takes about 16 times as long.' },
  { id: 'still', name: 'State at rest', short: 'State at rest', forms: ['loop'], summary: 'The electric field a long time after the switch has closed, on the same grid.', watch: 'It knows no time and no magnetic field.' },
  { id: 'circuit', name: 'Simple circuit (formula)', short: 'Simple circuit', forms: ['loop'], formula: true, summary: 'A resistor, the inductance of the loop and the capacitance of the bare plates.', watch: 'It knows no space, so it has no waves and no picture.' },
];
export const waysFor = (form: Form) => WAYS.filter(w => w.forms.includes(form)), getWay = (id: string) => WAYS.find(w => w.id === id);
export const blankSpace = (form: Form): SpaceDoc => ({ version: 1, kind: 'space', name: FORMS[form].name, form, values: { ...FORMS[form].start }, detail: 'draft', methods: waysFor(form).map(w => w.id) });
export const isSpace = (d: unknown): d is SpaceDoc => (d as SpaceDoc | null)?.kind === 'space';
/** Pages whose editor opens with structures in time. */
export const SPACES: Record<string, () => SpaceSetup> = {
  capacitor: () => ({ examples: [{ id: 'loop', title: 'Capacitor in a loop', doc: { ...blankSpace('loop'), detail: 'finest' }, stored: '/simulations/capacitor.bin.gz', time: 150, show: 1 }, { id: 'straight', title: 'Capacitor on straight wires', doc: { ...blankSpace('straight'), detail: 'fine' }, stored: '/simulations/capacitor-straight.bin.gz', time: 2000, show: 2 }] }),
};
/** Reads a stored document and refuses what the editor could not show. */
export function parseSpace(text: string): SpaceDoc {
  let d: SpaceDoc; try { d = JSON.parse(text); } catch { throw new Error('This is not a JSON file.'); }
  if (d?.version !== 1 || d.kind !== 'space' || !Object.hasOwn(FORMS, d.form ?? '') || !d.values || typeof d.values !== 'object') throw new Error('This file is not a structure in time.');
  const { start, pieces, name } = FORMS[d.form], values = { ...start }; for (const k of Object.keys(start) as (keyof Circuit)[]) { const v = d.values[k]; if (v === undefined) continue; if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('The file is missing sizes or values.'); values[k] = v; }
  for (const { key, label, min, max, unit } of pieces.flatMap(p => p.fields)) if (values[key] < min || values[key] > max) throw new Error(`“${label}” in the file must be between ${min} and ${max} ${unit}.`);
  const methods = Array.isArray(d.methods) ? waysFor(d.form).map(w => w.id).filter(id => d.methods.includes(id)) : []; return { version: 1, kind: 'space', name: typeof d.name === 'string' && d.name ? d.name.slice(0, 80) : name, form: d.form, values, detail: Object.hasOwn(DETAILS, d.detail ?? '') ? d.detail : 'draft', methods: methods.length ? methods : ['waves'] };
}
export const issues = (d: SpaceDoc) => faults(d.values, d.form === 'straight');
/** What the solver gets. Without `moments` it stores no fields. */
export const toProblem = (d: SpaceDoc, method: string, moments?: number[], every = 2) => (method === 'still' ? rest : problem)(d.values, d.form === 'straight', DETAILS[d.detail], { moments, every });
/** Two documents with the same key have the same result. */
export const keyOf = (d: SpaceDoc) => JSON.stringify([d.form, d.values, d.detail]);
