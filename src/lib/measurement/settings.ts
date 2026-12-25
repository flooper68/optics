/** The instrument that a structure is measured with. It is saved with the structure and leaves the calculation of the structure alone. */
import type { Faults, Plan } from './polarimeter';
import type { Kernel } from './signal';
export type Light = 'p' | 's' | 'diagonal' | 'right' | 'none';
export type Measurement = {
  view: 'light' | 'polarization' | 'angles' | 'camera'; side: 'reflected' | 'transmitted';
  /** Sine of the half angle of the cone that is caught, times the index of the medium it is caught in. */ na: number; axis: 'normal' | 'specular'; /** Blocks the light that leaves like from a mirror. */ dark: boolean; /** One order only, or everything in the cone. */ order: [number, number] | null;
  /** Full width of the response of the spectrometer in nm, at half its height. */ width: number; kernel: Kernel;
  /** Made-up readings: detected electrons for the whole incident light, noise of the readout in electrons, and the start of the random numbers. */ noise: boolean; electrons: number; read: number; seed: number;
  /** Light sent in, for the view of the polarization. */ input: Light;
  /** A thick layer whose interference is averaged over a spread of its thickness in nm, or lost. */ thick: { layer: string; lost: boolean; spread: number } | null;
  /** The polarization is not taken from the calculation but measured with plates and polarizers. */ meter: { on: boolean; plan: Plan } & Faults;
  /** Pixels in µm on the camera, and the plane in focus in nm in front of the surface. */ camera: { magnification: number; pixel: number; fill: number; focus: number };
};
export const IDEAL: Measurement = { view: 'light', side: 'reflected', na: 1, axis: 'normal', dark: false, order: null, width: 0, kernel: 'gauss', noise: false, electrons: 10000, read: 5, seed: 1, input: 'diagonal', thick: null, meter: { on: false, plan: 'eight', tilt: 0, delay: 0, leak: 0 }, camera: { magnification: 60, pixel: 5, fill: 0.9, focus: 0 } };
const one = <T,>(v: unknown, list: readonly T[], other: T): T => list.includes(v as T) ? v as T : other, num = (v: unknown, a: number, b: number, other: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : other;
/** Settings from a file. What is missing or impossible becomes that of an ideal instrument. */
export function readMeasurement(v: unknown): Measurement | undefined {
  if (!v || typeof v !== 'object') return undefined; const m = v as Partial<Measurement>, d = IDEAL, o = m.order, t = m.thick, a: Partial<Measurement['meter']> = m.meter ?? {}, k: Partial<Measurement['camera']> = m.camera ?? {};
  return { view: one(m.view, ['light', 'polarization', 'angles', 'camera'], d.view), side: one(m.side, ['reflected', 'transmitted'], d.side), na: num(m.na, 0, 4, d.na), axis: one(m.axis, ['normal', 'specular'], d.axis), dark: m.dark === true, order: Array.isArray(o) && o.length === 2 && o.every(Number.isInteger) ? [o[0], o[1]] : null,
    width: num(m.width, 0, 1000, 0), kernel: one(m.kernel, ['gauss', 'lorentz', 'box'], d.kernel), noise: m.noise === true, electrons: num(m.electrons, 1, 1e12, d.electrons), read: num(m.read, 0, 1e6, d.read), seed: Math.round(num(m.seed, 0, 1e9, d.seed)), input: one(m.input, ['p', 's', 'diagonal', 'right', 'none'], d.input),
    thick: t && typeof t === 'object' && typeof t.layer === 'string' ? { layer: t.layer, lost: t.lost !== false, spread: num(t.spread, 0, 1e5, 100) } : null, meter: { on: a.on === true, plan: one(a.plan, ['best', 'quarter', 'eight', 'blind'], d.meter.plan), tilt: num(a.tilt, -45, 45, 0), delay: num(a.delay, -90, 90, 0), leak: num(a.leak, 0, 0.5, 0) },
    camera: { magnification: num(k.magnification, 1, 1000, d.camera.magnification), pixel: num(k.pixel, 0.1, 100, d.camera.pixel), fill: num(k.fill, 0.05, 1, d.camera.fill), focus: num(k.focus, -1e5, 1e5, 0) } };
}
