import { solvePlanar } from './optics/planar-stack';
import { filmPreset, constantMaterial } from './optics/presets';
import { encode, matching, toLinear } from './landing-colour';

/** The soap film on the home page: water-like, in air, lit by white light with equal energy at every wavelength. */
export const FILM = { index: 1.33, maxThickness: 1000, width: 256, height: 32, gain: 7 };
/**
 * Its colour for every thickness (across, 0 to maxThickness nm) and angle (down, cos θ from 1 to 0.05), as sRGB bytes.
 * Reflectance is the mean of TE and TM. gain brightens the picture: such a film reflects 8% of the light at most at normal incidence.
 */
export function filmTable() {
  const d = filmPreset('fabry-perot'), { width, height } = FILM, bytes = new Uint8Array(width * height * 3);
  d.materials[2] = constantMaterial('film', 'Soap film', FILM.index);
  const waves = Array.from({ length: 31 }, (_, i) => 400 + 10 * i), curves = waves.map(matching), white = curves.reduce((sum, c) => sum + c[1], 0);
  // XYZ of equal-energy light, so that an ideal mirror is drawn white
  const reference = [0, 1, 2].map(k => curves.reduce((sum, c) => sum + c[k], 0) / white), target = [.9505, 1, 1.089];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const angle = Math.acos(1 - .95 * y / (height - 1)), xyz = [0, 0, 0];
    d.model.layers[0].thicknessNm = FILM.maxThickness * (x + .5) / width;
    d.excitation.incidenceAngleRad = angle;
    waves.forEach((wave, i) => {
      d.excitation.wavelengthNm = wave;
      let R = 0;
      for (const polarization of ['TE', 'TM'] as const) { d.excitation.polarization = polarization; R += solvePlanar(d).R / 2; }
      for (let k = 0; k < 3; k++) xyz[k] += R * curves[i][k] / white;
    });
    const rgb = toLinear(xyz.map((v, k) => v / reference[k] * target[k])).map(v => FILM.gain * v), top = Math.max(1, ...rgb);
    // too bright to show: dim it instead of clipping, which would change the hue
    rgb.forEach((v, k) => { bytes[3 * (y * width + x) + k] = Math.round(255 * encode(v / top)); });
  }
  return bytes;
}
