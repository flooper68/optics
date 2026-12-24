/** Conversions between the quantities that light is described with. Wavelengths are in nm and always those in vacuum. */
export const C_NM_THZ = 299792.458, EV_NM = 1239.841984;
export const toThz = (nm: number) => C_NM_THZ / nm;
export const toEv = (nm: number) => EV_NM / nm;
export const toWavenumber = (nm: number) => 1e7 / nm;
export const inside = (nm: number, n: number) => nm / n;
/** Photons per second in a beam of one milliwatt. */
export const photonsPerMw = (nm: number) => 1e-3 / (6.62607015e-34 * 299792458 / (nm * 1e-9));
/** Power per nm to power per THz at the same place in the spectrum: the numbers differ because equal steps in λ are not equal steps in frequency. */
export const perThz = (perNm: number, nm: number) => perNm * nm * nm / C_NM_THZ;
/** A width in nm as one in GHz, small against the wavelength. */
export const widthGhz = (width: number, nm: number) => 1000 * C_NM_THZ * width / (nm * nm);
export const absorbance = (transmitted: number) => transmitted > 0 ? -Math.log10(transmitted) : null;
export const decibel = (ratio: number) => ratio > 0 ? 10 * Math.log10(ratio) : null;
/** Absorption coefficient in 1/cm from k, and the depth in nm after which 1/e of the power is left. */
export const alpha = (k: number, nm: number) => 4 * Math.PI * k / nm * 1e7;
export const depth = (k: number, nm: number) => k > 0 ? nm / (4 * Math.PI * k) : null;
/** Solid angle in steradian of a cone with the given numerical aperture. */
export const cone = (na: number, n = 1) => 2 * Math.PI * (1 - Math.sqrt(Math.max(0, 1 - (na / n) ** 2)));
