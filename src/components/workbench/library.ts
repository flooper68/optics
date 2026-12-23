import library from '../../data/optics-material-library.json';
import { MATERIAL_COLORS, uid, type Material, type MaterialModel, type Structure } from '../../lib/workbench/model';

export type LibraryEntry = { id: string; name: string; range: [number, number]; model: MaterialModel; source: string; url?: string; color: string };
const COLORS = ['#8A7A5C', '#A07860', '#6F8F72', '#B08D3E', '#9AA3AB', '#7D8A94'];
/** Measured materials that ship with the site. */
export const LIBRARY: LibraryEntry[] = (library as unknown as { id: string; name: string; model: MaterialModel; validity: { wavelengthMinNm: number; wavelengthMaxNm: number }; provenance: { title?: string; url?: string } }[])
  .map((m, i) => ({ id: m.id, name: m.name.replace(' · ', ', '), model: m.model, range: [m.validity.wavelengthMinNm, m.validity.wavelengthMaxNm], source: m.provenance.title ?? '', url: m.provenance.url, color: COLORS[i % COLORS.length] }));
export const nextColor = (s: Structure) => MATERIAL_COLORS[s.materials.length % MATERIAL_COLORS.length];
export const fromLibrary = (e: LibraryEntry): Material => ({ id: uid('material'), name: e.name, color: e.color, model: e.model, library: e.id, range: e.range });
export const OWN: { label: string; make: (color: string) => Material }[] = [
  { label: 'Constant n and k', make: color => ({ id: uid('material'), name: 'Constant index', color, model: { kind: 'constant', n: 2, k: 0 } }) },
  { label: 'Oscillator model', make: color => ({ id: uid('material'), name: 'Oscillators', color, model: { kind: 'oscillator', epsilonInfinity: 1, terms: [{ strength: 80, omega0: 0, gamma: 0.07 }] } }) },
  { label: 'Table of n and k', make: color => ({ id: uid('material'), name: 'Table', color, model: { kind: 'tabulated-nk', samples: [[400, 1.5, 0], [800, 1.5, 0]] } }) },
];
