import { expect, test } from 'bun:test';
import { HERO, heroField } from './landing-field';
import { sampleBeam } from './rcwa-beam';

const bounds = { xMin: -4000, xMax: 4000, zMin: -2000, zMax: 3000 }, grid = { width: 41, height: 53 };
for (const settings of [HERO, { ...HERO, wavelength: 440, angle: 18 }, { ...HERO, polarization: 'TM', wavelength: 650, angle: -12 }]) {
  test(`home page field equals sampleBeam (${settings.polarization}, ${settings.wavelength} nm, ${settings.angle}°)`, () => {
    const quick = heroField(settings, bounds, grid, { radius: 2.4, samples: 31 });
    const reference = sampleBeam(settings, { kind: 'beam', radius: 2.4, samples: 31 }, grid.width, grid.height, bounds);
    let worst = 0;
    for (let i = 0; i < reference.real.length; i++) worst = Math.max(worst, Math.abs(quick.field[2 * i] - reference.real[i]), Math.abs(quick.field[2 * i + 1] - reference.imaginary[i]));
    expect(worst).toBeLessThan(1e-4);
    expect(quick.orders.reduce((sum, o) => sum + o.share, quick.reflection)).toBeCloseTo(1, 6);
  });
}
