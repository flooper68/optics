/** Heat balance of a surface that radiates to the sky under sunlight. Powers in W/m², wavelengths in nm, temperatures in K. */
import sunlight from '../../data/sunlight.json';
import data from '../../data/cooling.json';
import type { Tools } from './devices';
import type { Structure } from './model';

const between = (table: number[][], x: number) => { if (x <= table[0][0]) return table[0][1]; const i = table.findIndex(p => p[0] >= x); if (i < 0) return table.at(-1)![1]; const [a, b] = [table[i - 1], table[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
/** Wavelengths of sunlight and the power that belongs to each: every 5 nm up to 1200 nm, then every 10 nm up to 4 µm. */
export const SUNLIGHT: [number, number][] = [...sunlight.global.map((v, i): [number, number] => [sunlight.from + sunlight.step * i, v * sunlight.step * (i && i < sunlight.global.length - 1 ? 1 : 0.5)]), ...data.sunlight.global.map((v, i): [number, number] => [data.sunlight.from + data.sunlight.step * (i + 0.5), v * data.sunlight.step])];
/** Heat radiation of a black surface per nm, into all directions of a half space. */
export const planck = (w: number, T: number) => 3.741771852e-16 / (w * 1e-9) ** 5 / Math.expm1(0.01438776877 / (w * 1e-9 * T)) * 1e-9;
/** Share of heat radiation that a clear winter sky lets through, straight up. */
export const skyOpen = (w: number) => between(data.sky.samples, w / 1000);
/** Emissivity that the authors measured at 5°. */
export const measured = (w: number) => between(data.measured.samples, w / 1000);

const STEP = 100, HEAT = Array.from({ length: 235 }, (_, i) => 2550 + STEP * i), DIRECTIONS = 8;
/** Directions that carry equal shares of the heat of a black surface: equal steps in sin². */
export const ANGLES = Array.from({ length: DIRECTIONS }, (_, i) => Math.asin(Math.sqrt((i + 0.5) / DIRECTIONS)) * 180 / Math.PI);
/** `emissivity[i][j]` belongs to HEAT[i] and ANGLES[j]. */
export type Cooler = { reflected: number; emissivity: number[][] };
export type Balance = { radiated: number; fromSky: number; fromSun: number; /** Heat that the surface can lose at the temperature of the air. */ net: number; /** Degrees below the air once nothing changes any more. */ below: number };

/** Weighs the parts against each other. `leak` is the heat in W/m² that comes from the air for every degree. */
export function balance(c: Cooler, { air = 291, sun = 865, leak = 6.9 } = {}): Balance {
  const out = (T: number) => HEAT.reduce((s, w, i) => s + STEP * planck(w, T) * c.emissivity[i].reduce((a, e) => a + e, 0) / DIRECTIONS, 0);
  const fromSky = HEAT.reduce((s, w, i) => s + STEP * planck(w, air) * c.emissivity[i].reduce((a, e, j) => a + e * (1 - skyOpen(w) ** (1 / Math.cos(ANGLES[j] * Math.PI / 180))), 0) / DIRECTIONS, 0), fromSun = sun * (1 - c.reflected), radiated = out(air);
  let lo = 1, hi = air + 400; for (let i = 0; i < 50; i++) { const T = (lo + hi) / 2; if (out(T) - fromSky - fromSun - leak * (air - T) > 0) hi = T; else lo = T; } return { radiated, fromSky, fromSun, net: radiated - fromSky - fromSun, below: air - lo };
}
/** Reflected share of all sunlight that falls straight on the surface. */
export async function sunReflected(t: Tools, s: Structure): Promise<number> {
  const r = await Promise.all(SUNLIGHT.map(([wavelength]) => t.solve({ ...s, wavelength, theta: 0 }))); let all = 0, back = 0; SUNLIGHT.forEach(([, p], i) => { all += p; back += p * (r[i].reflected ?? 0); }); return back / all;
}
/** Emitted share for every heat wavelength and direction, for light of both polarizations. The metal below lets nothing through, so it is all that is not reflected. */
export async function emissivity(t: Tools, s: Structure): Promise<number[][]> {
  return Promise.all(HEAT.map(async w => Promise.all(ANGLES.map(async theta => { const [a, b] = await Promise.all((['TE', 'TM'] as const).map(polarization => t.solve({ ...s, wavelength: w, theta, polarization }))); return 1 - ((a.reflected ?? 0) + (b.reflected ?? 0)) / 2; }))));
}
/** All of it for one surface. */
export async function cooling(t: Tools, s: Structure, weather?: Parameters<typeof balance>[1]) { const [reflected, e] = await Promise.all([sunReflected(t, s), emissivity(t, s)]); return { reflected, ...balance({ reflected, emissivity: e }, weather) }; }
