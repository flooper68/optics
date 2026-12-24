/** Reads the files and drafts of the first editors on this site (experiment documents, version 1). */
import type { ExperimentDocument } from '../optics/document';
import type { Material as OldMaterial } from '../optics/materials';
import { HBAR_EV_S } from '../optics/materials';
import { parseDocument } from '../optics/validation';
import { MATERIAL_COLORS, type Doc, type Material, type MaterialModel, type Structure } from './model';
import { MAX_POINTS, type SweepRange } from './sweep';

const tidy = (v: number) => Number(v.toPrecision(12));
function model(m: OldMaterial['model']): MaterialModel {
  if (m.kind === 'constant-permittivity') { const { re, im } = m.epsilon, size = Math.hypot(re, im); return { kind: 'constant', n: tidy(Math.sqrt(Math.max(0, (size + re) / 2))), k: tidy(Math.sqrt(Math.max(0, (size - re) / 2))) }; }
  if (m.kind === 'oscillator') return { kind: 'oscillator', epsilonInfinity: m.epsilonInfinity, terms: m.terms.map(t => ({ strength: tidy(t.strength * HBAR_EV_S ** 2), omega0: tidy(t.omega0 * HBAR_EV_S), gamma: tidy(t.gamma * HBAR_EV_S), ...(t.enabled ? {} : { off: true as const }) })) };
  return m.kind === 'sellmeier' ? { kind: 'sellmeier', coefficients: m.coefficients } : { kind: 'tabulated-nk', samples: m.samples };
}
const clear = (m: OldMaterial) => m.model.kind === 'constant-permittivity' && m.model.epsilon.re === 1 && m.model.epsilon.im === 0;
export const oldMaterial = (m: OldMaterial, i = 0): Material => ({ id: m.id, name: m.name, color: clear(m) ? 'transparent' : MATERIAL_COLORS[i % MATERIAL_COLORS.length], model: model(m.model), ...(m.model.kind === 'sellmeier' || m.model.kind === 'tabulated-nk' ? { range: [m.validity.wavelengthMinNm, m.validity.wavelengthMaxNm] as [number, number] } : {}) });
export const isOld = (v: unknown): boolean => { const d = v as { schemaVersion?: unknown; model?: { kind?: unknown } } | null; return !!d && d.schemaVersion !== undefined && d.model?.kind === 'uniform-stack'; };

/** The same layers, light and sweep in the present form. Throws with the reason when a document is not valid. */
export function fromOld(text: string): { doc: Doc; sweep?: SweepRange; material?: string } {
  const d: ExperimentDocument = parseDocument(text), { layers, incidentMaterialId, exitMaterialId } = d.model; if (layers.length > 100) throw new Error('At most 100 layers are supported.');
  const structure: Structure = { name: d.name, kind: 'grating', period: 200, periodY: 200, latticeAngle: 90, phi: 0, psi: 0, wavelength: d.excitation.wavelengthNm, theta: tidy(d.excitation.incidenceAngleRad * 180 / Math.PI), polarization: d.excitation.polarization, superstrate: incidentMaterialId, substrate: exitMaterialId, layers: layers.map(l => ({ id: l.id, thickness: l.thicknessNm, material: l.materialId, shapes: [] })), materials: d.materials.map(oldMaterial) };
  const runs = ['li', 'eme', 'fem'].map((method, slot) => ({ method, slot, settings: {} })), study = d.study, range = (param: string, from: number, to: number, samples: number): SweepRange => ({ param, from: Number(from.toFixed(4)), to: Number(to.toFixed(4)), step: Number(((to - from) / Math.min(samples - 1, MAX_POINTS - 1)).toPrecision(12)) });
  const thick = layers[0]; return { doc: { version: 1, structure, runs, reference: 'li' }, sweep: study.kind === 'wavelength-sweep' ? range('wavelength', study.startNm, study.endNm, study.samples) : study.kind === 'parameter-sweep' ? study.axis === 'angle' ? range('theta', study.start, study.end, study.samples) : thick && range(`t:${thick.id}`, study.start, study.end, study.samples) : undefined, material: d.materials.find(m => m.model.kind === 'oscillator')?.id };
}
