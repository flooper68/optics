/** The instrument that a structure is measured with. It is saved with the structure and leaves the calculation of the structure alone. */
import type { Kernel } from './signal';
export type Light = 'p' | 's' | 'diagonal' | 'right' | 'none';
export type Measurement = {
  view: 'light' | 'polarization' | 'angles'; side: 'reflected' | 'transmitted';
  /** Sine of the half angle of the cone that is caught, times the index of the medium it is caught in. */ na: number; axis: 'normal' | 'specular'; /** Blocks the light that leaves like from a mirror. */ dark: boolean; /** One order only, or everything in the cone. */ order: [number, number] | null;
  /** Full width of the response of the spectrometer in nm, at half its height. */ width: number; kernel: Kernel;
  /** Made-up readings: detected electrons for the whole incident light, noise of the readout in electrons, and the start of the random numbers. */ noise: boolean; electrons: number; read: number; seed: number;
  /** Light sent in, for the view of the polarization. */ input: Light;
};
export const IDEAL: Measurement = { view: 'light', side: 'reflected', na: 1, axis: 'normal', dark: false, order: null, width: 0, kernel: 'gauss', noise: false, electrons: 10000, read: 5, seed: 1, input: 'diagonal' };
const one = <T,>(v: unknown, list: readonly T[], other: T): T => list.includes(v as T) ? v as T : other, num = (v: unknown, a: number, b: number, other: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : other;
/** Settings from a file. What is missing or impossible becomes that of an ideal instrument. */
export function readMeasurement(v: unknown): Measurement | undefined {
  if (!v || typeof v !== 'object') return undefined; const m = v as Partial<Measurement>, d = IDEAL, o = m.order;
  return { view: one(m.view, ['light', 'polarization', 'angles'], d.view), side: one(m.side, ['reflected', 'transmitted'], d.side), na: num(m.na, 0, 4, d.na), axis: one(m.axis, ['normal', 'specular'], d.axis), dark: m.dark === true, order: Array.isArray(o) && o.length === 2 && o.every(Number.isInteger) ? [o[0], o[1]] : null,
    width: num(m.width, 0, 1000, 0), kernel: one(m.kernel, ['gauss', 'lorentz', 'box'], d.kernel), noise: m.noise === true, electrons: num(m.electrons, 1, 1e12, d.electrons), read: num(m.read, 0, 1e6, d.read), seed: Math.round(num(m.seed, 0, 1e9, d.seed)), input: one(m.input, ['p', 's', 'diagonal', 'right', 'none'], d.input) };
}
