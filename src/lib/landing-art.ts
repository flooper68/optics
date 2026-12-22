/** Small drawings for the experiment cards. Each is computed by that experiment's own solver while the site is built. */
import { fresnel } from './optics/fresnel';
import { planarSweep, solvePlanar } from './optics/planar-stack';
import { braggPreset, rebuildRepeat } from './optics/repeated-stack';
import { cavityPreset } from './optics/cavity';
import { constantMaterial, filmPreset, materialPreset } from './optics/presets';
import { materialAtWavelength, omegaToWavelength, type Material } from './optics/materials';
import { materialLibrary } from './optics/material-library';
import { lorentzTruth, reconstructKK } from './optics/kramers-kronig';
import type { ExperimentDocument } from './optics/document';

const W = 320, H = 180, BLUE = '#5CC8E8', GOLD = '#F2C94C', VIOLET = '#A79BFF', GREEN = '#7FE3C4', PINK = '#F29BB2';
type Point = [number, number];
const range = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const n1 = (v: number) => Number(v.toFixed(1));
/** Data to picture: x across the full width, y from the bottom margin up. */
const place = (points: Point[], [x0, x1]: Point, [y0, y1]: Point, top = 18, bottom = 16) => points.map(([x, y]): Point => [n1((x - x0) / (x1 - x0) * W), n1(H - bottom - (y - y0) / (y1 - y0) * (H - top - bottom))]);
const path = (points: Point[]) => `M${points.map(p => p.join(' ')).join('L')}`;
const line = (points: Point[], colour: string, width = 2.5, extra = '') => `<path d="${path(points)}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round" ${extra}/>`;
const area = (points: Point[], colour: string, opacity: number, zero = H - 16) => `<path d="${path(points)}L${W} ${zero}L0 ${zero}Z" fill="${colour}" opacity="${opacity}"/>`;
const slabs = (d: ExperimentDocument, z0: number, z1: number, colour: (id: string) => string) => {
  let z = 0;
  return d.model.layers.map(l => { const x = (z - z0) / (z1 - z0) * W, w = l.thicknessNm / (z1 - z0) * W; z += l.thicknessNm; return `<rect x="${n1(x)}" width="${n1(w)}" height="${H}" fill="${colour(l.materialId)}"/>`; }).join('');
};
const wave = (d: ExperimentDocument, z0: number, z1: number, phase: number, samples = 200) => {
  const { field } = solvePlanar(d);
  return range(samples, z0, z1).map((z): Point => { const e = field(z).e[1]; return [z, e.re * Math.cos(phase) + e.im * Math.sin(phase)]; });
};
const intensity = (d: ExperimentDocument, z0: number, z1: number, samples = 260) => {
  const { field } = solvePlanar(d);
  return range(samples, z0, z1).map((z): Point => { const e = field(z).e[1]; return [z, e.re ** 2 + e.im ** 2]; });
};
const phases = (d: ExperimentDocument, z0: number, z1: number, top: number, colour = BLUE) => range(7, 0, Math.PI * 6 / 7).map((p, i) => line(place(wave(d, z0, z1, p), [z0, z1], [-top, top], 14, 14), colour, i ? 1.2 : 2.8, i ? 'opacity=".45"' : '')).join('');

/** Height of zero in a picture whose values run from low to high. */
const zeroAt = (low: number, high: number) => n1(place([[0, 0]], [0, 1], [low, high])[0][1]);

const art: Record<string, () => [string, string]> = {
  interface() {
    const curve = (pol: 'TE' | 'TM') => range(120, 0, 89.9).map((a): Point => [a, fresnel(1, 1.5, a * Math.PI / 180, pol).R]);
    const box = [[0, 90], [0, 1]] as [Point, Point], te = place(curve('TE'), ...box), tm = place(curve('TM'), ...box);
    return ['Reflection from glass at 0–90°, for both polarizations', area(te, BLUE, .16) + line(te, BLUE) + line(tm, GOLD)];
  },
  'thin-film': () => ['Colours of a film in air, 0–1000 nm thick (across), seen head-on to grazing (down)', `<image href="/landing/film.png" width="${W}" height="${H}" preserveAspectRatio="none"/>`],
  'matrix-methods'() {
    const d = filmPreset(); d.materials[2] = constantMaterial('film', 'film', 2.6); d.model.layers[0].thicknessNm = 420;
    return ['The electric field crossing one film, at seven moments', slabs(d, -650, 1000, () => 'rgb(92 200 232 / .16)') + phases(d, -650, 1000, 1.75)];
  },
  'material-models'() {
    const m = materialPreset().materials[2], w = range(200, .6, 6), eps = w.map(v => materialAtWavelength(m, omegaToWavelength(v * 1e15)));
    const im = place(w.map((v, i): Point => [v, eps[i].im]), [.6, 6], [-5.5, 10.5]), re = place(w.map((v, i): Point => [v, eps[i].re]), [.6, 6], [-5.5, 10.5]);
    return ['Permittivity of a Lorentz oscillator: real and imaginary part', area(im, GOLD, .16, zeroAt(-5.5, 10.5)) + line(im, GOLD) + line(re, BLUE)];
  },
  'kramers-kronig'() {
    const w = range(200, .5, 7), box = [[.5, 7], [-5.8, 10.5]] as [Point, Point];
    const im = place(w.map((v): Point => [v, lorentzTruth(v).im]), ...box), re = place(w.map((v): Point => [v, lorentzTruth(v).re]), ...box);
    const dots = place(range(32, .7, 6.8).map((v): Point => [v, reconstructKK(v, { start: 0, end: 12, samples: 2048, tail: 'model', tailScale: 1 })]), ...box);
    return ['Absorption (filled), and the real part rebuilt from it (dots)', area(im, GOLD, .3, zeroAt(-5.8, 10.5)) + line(re, BLUE, 1.6, 'opacity=".7"') + dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="${BLUE}"/>`).join('')];
  },
  'material-builder'() {
    const base = materialPreset().materials[2] as Extract<Material, { model: { kind: 'oscillator' } }>, w = range(220, .8, 6.5);
    const terms = [[2.2e30, 1.9e15, 3.5e14, VIOLET], [5e30, 3.1e15, 5e14, GOLD], [4e30, 4.7e15, 8e14, GREEN]] as const;
    const part = (list: readonly (typeof terms)[number][]) => { const m: Material = { ...base, model: { kind: 'oscillator', epsilonInfinity: 1, terms: list.map(([strength, omega0, gamma], i) => ({ id: `t${i}`, enabled: true, strength, omega0, gamma })) } }; return place(w.map((v): Point => [v, materialAtWavelength(m, omegaToWavelength(v * 1e15)).im]), [.8, 6.5], [0, 3.9]); };
    return ['Absorption of three oscillators, and their sum', terms.map(t => area(part([t]), t[3], .38)).join('') + line(part(terms), '#F4EFED')];
  },
  'material-library'() {
    const curves = [['Ag-Johnson', '#DDE6EA'], ['Au-Johnson', GOLD], ['Si-Green-2008', VIOLET], ['TiO2-Zhukovsky', BLUE]].map(([id, colour]) => {
      const m = materialLibrary.find(v => v.id === id)!, d = filmPreset();
      return line(place(range(140, 300, 900).map((nm): Point => {
        const { re, im } = materialAtWavelength(m, nm), size = Math.hypot(re, im), n = Math.sqrt((size + re) / 2), k = Math.sqrt((size - re) / 2);
        return [nm, ((n - 1) ** 2 + k * k) / ((n + 1) ** 2 + k * k)];
      }), [300, 900], [0, 1]), colour);
    });
    return ['Reflection of silver, gold, silicon and titanium dioxide, 300–900 nm', curves.join('')];
  },
  'layer-stack'() {
    const d = filmPreset(), looks: Record<string, string> = { a: 'rgb(92 200 232 / .34)', b: 'rgb(167 155 255 / .3)', c: 'rgb(242 201 76 / .26)', e: 'rgb(127 227 196 / .3)' };
    d.materials.push(constantMaterial('a', 'a', 2.3), constantMaterial('b', 'b', 1.7), constantMaterial('c', 'c', 1.38), constantMaterial('e', 'e', 2));
    d.model.layers = ([['a', 90], ['c', 160], ['b', 70], ['a', 130], ['e', 60], ['c', 110], ['a', 60]] as const).map(([materialId, thicknessNm], i) => ({ id: `l${i}`, name: materialId, materialId, thicknessNm }));
    const field = place(intensity(d, -220, 900), [-220, 900], [0, 4.2]);
    return ['Seven layers, and how strong the field is inside them', slabs(d, -220, 900, id => looks[id]) + area(field, '#F4EFED', .1) + line(field, '#F4EFED')];
  },
  'bragg-mirrors'() {
    const curve = (pairs: number) => { const d = braggPreset(); d.model.repeat!.pairs = pairs; return place(planarSweep(rebuildRepeat(d), 'wavelength', 380, 860, 260).map((p): Point => [p.x, p.R]), [380, 860], [0, 1]); };
    const ten = curve(10);
    return ['Reflection of 2, 4 and 10 layer pairs, 380–860 nm', area(ten, BLUE, .16) + line(curve(2), VIOLET, 1.8) + line(curve(4), GREEN, 1.8) + line(ten, BLUE)];
  },
  cavities() {
    const d = cavityPreset(), end = d.model.layers.reduce((sum, l) => sum + l.thicknessNm, 0), values = intensity(d, -150, end + 150, 420), peak = Math.max(...values.map(v => v[1]));
    const field = place(values, [-150, end + 150], [0, peak]);
    return ['Light collecting between two mirrors at resonance', slabs(d, -150, end + 150, id => id === 'high' ? 'rgb(92 200 232 / .3)' : id === 'film' ? 'rgb(92 200 232 / .1)' : 'none') + area(field, GOLD, .3) + line(field, GOLD)];
  },
};
export const cardArt = (id: string) => { const [title, body] = art[id]?.() ?? ['', '']; return { title, body, viewBox: `0 0 ${W} ${H}` }; };
