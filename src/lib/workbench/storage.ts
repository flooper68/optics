/** What the editor keeps in this browser: a draft for every page, and materials the reader named. Every call survives a blocked store. */
import { parseDoc, type Doc, type Material } from './model';
import { fromOld, isOld, oldMaterial } from './legacy';
import type { SweepRange } from './sweep';
import { isSpace, parseSpace, type SpaceDoc } from '../space/model';
import { isRooms, parseRooms, type RoomDoc } from '../room/model';

const DRAFT = 'optics-draft-1:', MATERIALS = 'optics-materials-1', OLD_NAMES = 'optics-user-material-names', OLD_MATERIAL = 'optics-user-material:', OLD_DRAFT = 'flooper:optics:v1:';
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const local = (): Store => window.localStorage;
export const saveDraft = (page: string, doc: Doc, store = local) => { try { store().setItem(DRAFT + page, JSON.stringify(doc)); return true; } catch { return false; } };
/** The last state of a page, or the draft its first editor left. */
export function readDraft(page: string, store = local): Doc | null {
  try { const text = store().getItem(DRAFT + page); if (text) return parseDoc(text); } catch { /* A damaged draft is no draft. */ }
  try { const text = store().getItem(OLD_DRAFT + page); if (text) return fromOld(text).doc; } catch { /* The same for an old one. */ }
  return null;
}
/** Any file the site has ever written: a structure, one material, or a document of the first editors. */
export function readFile(text: string): { doc: Doc; sweep?: SweepRange; material?: string } | { one: Material } | { space: SpaceDoc } | { rooms: RoomDoc } {
  let v: { material?: unknown; provenance?: unknown; validity?: unknown }; try { v = JSON.parse(text); } catch { throw new Error('This is not a JSON file.'); }
  if (isSpace(v)) return { space: parseSpace(text) }; if (isRooms(v)) return { rooms: parseRooms(text) }; if (isOld(v)) return fromOld(text); if (v?.material) { checkMaterial(v.material); return { one: v.material }; }
  if (v?.provenance && v.validity) { const one = oldMaterial(v as Parameters<typeof oldMaterial>[0]); checkMaterial(one); return { one }; }
  return { doc: parseDoc(text) };
}
export const saveSpaceDraft = (page: string, doc: SpaceDoc, store = local) => { try { store().setItem(DRAFT + page, JSON.stringify(doc)); return true; } catch { return false; } };
export function readSpaceDraft(page: string, store = local): SpaceDoc | null { try { const text = store().getItem(DRAFT + page); return text ? parseSpace(text) : null; } catch { return null; } }
/** Documents that change in time: fields in a box, or rooms on a hot day. */
export type Timed = SpaceDoc | RoomDoc;
/** Which editor was open last, and the last document of each kind. Each kind has its own place, so that opening one never replaces another. */
export const KIND = 'optics-workbench-kind', LAST = { space: 'optics-workbench-space-1', rooms: 'optics-workbench-rooms-1' };
export const kindOf = (d: Timed): keyof typeof LAST => isRooms(d) ? 'rooms' : 'space';
export const saveLast = (d: Timed, store = local) => { try { store().setItem(LAST[kindOf(d)], JSON.stringify(d)); store().setItem(KIND, kindOf(d)); } catch { /* Private windows may refuse storage. */ } };
export function readLast(kind: string | null, store = local): Timed | null { try { const text = kind === 'space' || kind === 'rooms' ? store().getItem(LAST[kind]) : null; return text ? parseTimed(text) : null; } catch { /* A damaged store counts as none. */ return null; } }
export const isTimed = (d: unknown): d is Timed => isSpace(d) || isRooms(d);
export function parseTimed(text: string): Timed { let d: unknown; try { d = JSON.parse(text); } catch { throw new Error('This is not a JSON file.'); } return isRooms(d) ? parseRooms(text) : parseSpace(text); }
export const saveRoomDraft = (page: string, doc: RoomDoc, store = local) => { try { store().setItem(DRAFT + page, JSON.stringify(doc)); return true; } catch { return false; } };
export function readRoomDraft(page: string, store = local): RoomDoc | null { try { const text = store().getItem(DRAFT + page); return text ? parseRooms(text) : null; } catch { return null; } }
const own = (store: () => Store): Material[] => { const text = store().getItem(MATERIALS); if (!text) return []; const list = JSON.parse(text) as unknown; return Array.isArray(list) ? list.filter((m): m is Material => { try { checkMaterial(m); return true; } catch { return false; } }) : []; };
export function checkMaterial(m: unknown): asserts m is Material { parseDoc(JSON.stringify({ version: 1, runs: [], structure: { kind: 'grating', period: 1, periodY: 1, latticeAngle: 90, wavelength: 1, theta: 0, phi: 0, psi: 0, superstrate: '', substrate: '', layers: [], materials: [m] } })); }
/** Saved materials by name, with those of the first Material Builder. */
export function savedMaterials(store = local): Material[] {
  let list: Material[] = []; try { list = own(store); } catch { /* Nothing readable. */ }
  try { for (const name of JSON.parse(store().getItem(OLD_NAMES) ?? '[]') as string[]) { if (list.some(m => m.name === name)) continue; try { const { doc, material } = fromOld(store().getItem(OLD_MATERIAL + name) ?? ''), m = doc.structure.materials.find(v => v.id === material); if (m) list.push({ ...m, name, id: `old-${name}` }); } catch { /* One bad entry does not hide the others. */ } } } catch { /* No old list. */ }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}
/** Keeps one material per name. */
export function saveMaterial(m: Material, store = local): boolean { try { const rest = own(store).filter(v => v.name !== m.name); store().setItem(MATERIALS, JSON.stringify([...rest, { ...m, id: `own-${m.name}` }])); return true; } catch { return false; } }
export function forgetMaterial(name: string, store = local): boolean {
  try { store().setItem(MATERIALS, JSON.stringify(own(store).filter(v => v.name !== name))); const names = JSON.parse(store().getItem(OLD_NAMES) ?? '[]') as string[]; if (names.includes(name)) { store().setItem(OLD_NAMES, JSON.stringify(names.filter(v => v !== name))); store().removeItem(OLD_MATERIAL + name); } return true; } catch { return false; }
}
