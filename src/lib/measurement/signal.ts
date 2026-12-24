/** From light to numbers: detectors with noise, spectrometers with a width, and clocks with a delay. */
/** Repeatable random numbers from 0 to 1 (mulberry32). */
export function random(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
/** Number of events when `mean` are expected. Above 1000 the bell curve takes over. */
export function poisson(mean: number, r: () => number): number { if (mean <= 0) return 0; if (mean > 1000) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gauss(r))); let n = 0; for (let left = mean; left > 0; left -= 500) { const stop = Math.exp(-Math.min(500, left)); let p = r(); while (p > stop) { n++; p *= r(); } } return n; }
export type Detector = { /** Electrons per photon. */ efficiency: number; /** Electrons per second without light. */ dark: number; /** Noise of the readout in electrons. */ read: number; /** Electrons that fit into a pixel. */ well: number; bits: number; /** Seconds. */ exposure: number };
/** Mean and spread of one pixel in electrons, before the well is full and before rounding to counts. */
export function expected(photonsPerSecond: number, d: Detector) { const light = photonsPerSecond * d.efficiency * d.exposure, dark = d.dark * d.exposure, noise = Math.sqrt(light + dark + d.read ** 2); return { light, dark, noise, snr: noise > 0 ? light / noise : 0, full: light + dark >= d.well }; }
/** Electrons per count when the whole well is spread over all counts. */
export const step = (d: Detector) => d.well / (2 ** d.bits - 1);
/** One made-up reading in counts. */
export function acquire(photonsPerSecond: number, d: Detector, r: () => number): number { const e = expected(photonsPerSecond, d), electrons = Math.min(d.well, poisson(e.light + e.dark, r)) + d.read * gauss(r); return Math.max(0, Math.min(2 ** d.bits - 1, Math.round(electrons / step(d)))); }
/** Brightest light over the weakest that stands out of the readout noise. */
export const range = (d: Detector) => d.well / Math.max(d.read, 1e-9);
/** Height of fringes left by pixels of the given width: |sinc(width / fringe)|. */
export const blurred = (width: number, fringe: number) => { const x = Math.PI * width / fringe; return x < 1e-9 ? 1 : Math.abs(Math.sin(x) / x); };
/** Spacing of the fringes that pixels at this pitch show. It equals the true one only when there are more than two pixels per fringe. */
export function seen(pitch: number, fringe: number) { const f = pitch / fringe, a = Math.abs(f - Math.round(f)); return a < 1e-12 ? Infinity : pitch / a; }

export type Kernel = 'gauss' | 'lorentz' | 'box';
/** Share of the response between two offsets, for a kernel of the given full width at half maximum. */
export function share(kind: Kernel, width: number, a: number, b: number): number {
  if (!(width > 0)) return a <= 0 && b > 0 ? 1 : 0; const f = (x: number) => kind === 'box' ? Math.max(0, Math.min(1, x / width + 0.5)) : kind === 'lorentz' ? 0.5 + Math.atan(2 * x / width) / Math.PI : 0.5 * (1 + erf(x * 2 * Math.sqrt(Math.LN2) / width)); return f(b) - f(a);
}
/** Error function: a series near zero and a continued fraction far out, to about 1e-13. */
export function erf(x: number): number { const a = Math.abs(x); if (a > 6) return Math.sign(x); if (a < 2.5) { let t = a, s = a; for (let n = 1; n < 80; n++) { t *= -a * a / n; s += t / (2 * n + 1); } return Math.sign(x) * s * 2 / Math.sqrt(Math.PI); } let f = 0; for (let k = 80; k > 0; k--) f = k / 2 / (a + f); return Math.sign(x) * (1 - Math.exp(-a * a) / (Math.sqrt(Math.PI) * (a + f))); }
/** What a spectrometer shows at `at`: the spectrum weighted with its response. Points stand for the space halfway to their neighbours; `lost` is the part of the response outside the known range. */
export function smooth(x: number[], y: number[], at: number, kind: Kernel, width: number) {
  if (!(width > 0)) { const i = x.findIndex(v => v >= at); if (i <= 0) return { value: y[Math.max(0, i)] ?? NaN, lost: 0 }; const t = (at - x[i - 1]) / (x[i] - x[i - 1]); return { value: y[i - 1] + t * (y[i] - y[i - 1]), lost: 0 }; }
  let sum = 0, all = 0; for (let i = 0; i < x.length; i++) { const a = i ? (x[i - 1] + x[i]) / 2 : x[0], b = i < x.length - 1 ? (x[i] + x[i + 1]) / 2 : x[i], w = share(kind, width, a - at, b - at); sum += w * y[i]; all += w; } return { value: all > 0 ? sum / all : NaN, lost: Math.max(0, 1 - all) };
}
export const lorentz = (x: number, centre: number, width: number) => 1 / (1 + (2 * (x - centre) / width) ** 2);
/** Full width of a Lorentzian line seen with a Gaussian response, good to about 0.02 % (Olivero and Longbothum). */
export const voigt = (line: number, response: number) => 0.5346 * line + Math.sqrt(0.2166 * line * line + response * response);
/** Light that decays with lifetime `tau` after a pulse, seen with a Gaussian response of width `width` (full, at half maximum). The highest value without that response is 1. */
export function decay(t: number, tau: number, width: number) { if (!(width > 0)) return t < 0 ? 0 : Math.exp(-t / tau); const s = width / (2 * Math.sqrt(2 * Math.LN2)), z = (s / tau - t / s) / Math.SQRT2, e = s * s / (2 * tau * tau) - t / tau; return z > 5 ? 0.5 * Math.exp(e - z * z) * tail(z) : 0.5 * Math.exp(e) * (1 - erf(z)); }
/** erfc(z)·exp(z²) for large z. */
const tail = (z: number) => { let f = 0; for (let k = 60; k > 0; k--) f = k / 2 / (z + f); return 1 / (Math.sqrt(Math.PI) * (z + f)); };
/** Lifetime of the energy in seconds for a wavelength in nm. */
export const lifetime = (q: number, wavelength: number) => q * wavelength * 1e-9 / (2 * Math.PI * 299792458);

/** Phase from readings taken while the reference arm moves in quarter steps, in radians. */
export const four = (i: number[]) => Math.atan2(i[3] - i[1], i[0] - i[2]);
/** Five readings from −180° to 180° around the middle one; a wrong step size hurts much less. */
export const five = (i: number[]) => Math.atan2(2 * (i[1] - i[3]), 2 * i[2] - i[4] - i[0]);
/** Readings of two beams with the given contrast. `scale` stretches every step. */
export const steps = (phase: number, contrast: number, shifts: number[], scale = 1) => shifts.map(s => 1 + contrast * Math.cos(phase + s * scale));
/** Phases without jumps of a full turn, as long as neighbours differ by less than half a turn. */
export function unwrap(p: number[]) { const o = [...p]; for (let i = 1; i < o.length; i++) o[i] += 2 * Math.PI * Math.round((o[i - 1] - o[i]) / (2 * Math.PI)); return o; }
