/** Which part of the light an instrument catches. Orders are sharp directions, so each one is caught whole or missed. */
import type { Order } from '../workbench/model';
export type Side = 'reflected' | 'transmitted';
export type Collector = { side: Side; /** Sine of the half angle of the cone, seen from outside. */ na: number; /** The cone stands around the normal, or around the light that leaves like from a mirror. */ axis: 'normal' | 'specular'; /** Blocks the light that leaves like from a mirror. */ dark?: boolean; /** One order only. */ order?: [number, number] };
export type Caught = { order: Order; power: number; caught: boolean; /** Angle from the axis of the cone. */ off: number };
type Vec = [number, number, number];
const RAD = Math.PI / 180;
/** Unit vectors of an order. Without a direction from the solver, the angle lies in the plane of incidence. */
export function direction(o: Order, side: Side): Vec | null {
  const a = side === 'reflected' ? o.angleR : o.angleT; if (a === null) return null; const s = Math.sin(a * RAD), z = Math.cos(a * RAD), k = o.k, l = k ? Math.hypot(k[0], k[1]) : 0; return k && l > 1e-12 ? [Math.abs(s) * k[0] / l, Math.abs(s) * k[1] / l, z] : [s, 0, z];
}
export function collect(orders: Order[], c: Collector): { caught: number; missed: number; all: number; list: Caught[] } {
  const zero = orders.find(o => o.m === 0 && o.n === 0), axis: Vec = c.axis === 'specular' && zero ? direction(zero, c.side) ?? [0, 0, 1] : [0, 0, 1], half = Math.asin(Math.min(1, Math.max(0, c.na)));
  const list = orders.flatMap(o => { const d = direction(o, c.side); if (!d) return []; const power = c.side === 'reflected' ? o.r : o.t, off = Math.acos(Math.max(-1, Math.min(1, d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2])));
    const first = o.m === 0 && o.n === 0, picked = !c.order || c.order[0] === o.m && c.order[1] === o.n; return [{ order: o, power, off: off / RAD, caught: c.na > 0 && picked && !(c.dark && first) && off <= half + 1e-9 }]; });
  const caught = list.reduce((t, v) => t + (v.caught ? v.power : 0), 0), all = list.reduce((t, v) => t + v.power, 0); return { caught, all, missed: all - caught, list };
}
/** Orders of a line grating from the grating equation alone: sin θ out = sin θ in + m λ / Λ, for light in air. */
export function gratingAngles(period: number, wavelength: number, theta: number, n = 1): { m: number; angle: number }[] {
  const out = []; for (let m = -50; m <= 50; m++) { const s = (Math.sin(theta * RAD) + m * wavelength / period) / n; if (Math.abs(s) < 1) out.push({ m, angle: Math.asin(s) / RAD }); } return out;
}
/**
 * An integrating sphere: reflectance of the wall, and the shares of its area taken by the open ports and by the sample.
 * Light that enters bounces until it hits a port or is absorbed. The brightness of the wall is the first flash times 1 / (1 − ρ̄).
 */
export function sphere(wall: number, ports: number, sample = 0, reflectance = 0) { const mean = wall * (1 - ports - sample) + reflectance * sample; return { mean, multiplier: wall / (1 - mean), bounces: 1 / (1 - mean) }; }
/** Reading of a single-beam sphere against a white reference in the same port, for a sample that scatters in all directions. The sphere is darker with a dark sample, so the ratio is not the ratio of the reflectances. */
export function substitution(sample: number, reference: number, wall: number, ports: number, area: number) { const a = sphere(wall, ports, area, sample), b = sphere(wall, ports, area, reference); return { ratio: sample * a.multiplier / (reference * b.multiplier), truth: sample / reference }; }
