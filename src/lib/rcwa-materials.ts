import data from './rcwa-material-data.json';
import { complex, type Complex } from './rcwa-math';
export type Material = keyof typeof data | 'air';
export const MATERIALS: { id: Material; label: string }[] = [
  { id: 'air', label: 'Air · ε = 1' },
  { id: 'CCL_grid_substrate', label: 'Original CCL substrate' },
  { id: 'substrate_cauchy', label: 'Substrate · later Cauchy fit' },
  { id: 'CCL_grid_coating', label: 'Original CCL coating' },
  { id: 'CCL_grid_lak', label: 'Original CCL lacquer' },
  { id: 'coating_spline_jedna_vrstva', label: 'Coating · single-layer fit' },
  { id: 'coating_spline_vrstva_nad', label: 'Coating · two-layer fit' },
  { id: 'vrstva_nad', label: 'Top layer · two-layer fit' },
];
/** Source E1/E2 are epsilon, not n/k. Original Python uses E1-iE2 with
 * exp(+iωt); our exp(-iωt) convention uses E1+iE2. Never square the table.
 * Preserve every knot; interpolate linearly between knots, never extrapolate. */
export function materialPermittivity(id: Material, wavelength: number): Complex {
  if (!Number.isFinite(wavelength) || wavelength < 193 || wavelength > 1700) throw new Error('Material tables cover 193–1700 nm; extrapolation is disabled.');
  if (id === 'air') return complex(1);
  if (!(id in data)) throw new Error('Unknown material spectrum.');
  const rows = data[id].rows;
  let lo = 0, hi = rows.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid][0] > wavelength) hi = mid; else lo = mid; }
  const t = (wavelength - rows[lo][0]) / (rows[hi][0] - rows[lo][0]);
  const e = complex(rows[lo][1] + t * (rows[hi][1] - rows[lo][1]), rows[lo][2] + t * (rows[hi][2] - rows[lo][2]));
  if (e.im < 0) throw new Error(`${id}.csv contains negative E2 at ${wavelength.toFixed(1)} nm. This passive-material solver preserves the source and marks this fitted point unsupported instead of clamping it.`);
  return e;
}

export const MATERIAL_DESCRIPTIONS: Record<Material, string> = {
  air: 'The ideal air reference used by the original model: refractive index 1 and no absorption. Its optical properties are constant across wavelength.',
  CCL_grid_substrate: 'The original polymer-substrate optical fit used in the CCL specimen notebooks, for both the grating ridges and the supporting film. Its refractive index varies with wavelength; the exported imaginary permittivity is zero throughout this table.',
  substrate_cauchy: 'The later substrate fit exported as substrate_cauchy.csv. This is a separate dataset from the original CCL substrate, with a different refractive-index spectrum. The full table also includes absorption at short ultraviolet wavelengths.',
  CCL_grid_coating: 'The original CCL coating optical-fit dataset. Its complex permittivity includes absorption. On this page it can describe the thin ridge and valley coating slices; the table does not identify it as aluminium.',
  CCL_grid_lak: 'The original CCL lacquer (lak) optical-fit dataset, including its wavelength-dependent absorption. Some fitted imaginary-permittivity values are negative near the long-wavelength end. The graph preserves those values; the passive calculation reports them as unsupported.',
  coating_spline_jedna_vrstva: 'The coating spectrum exported from the single-layer spline fit. It is an alternative optical fit supplied with the original notebooks, with both real and imaginary permittivity retained.',
  coating_spline_vrstva_nad: 'The coating spectrum from the two-layer fit, paired in the notebooks with a separate top-layer spectrum. It is distinct from the single-layer coating fit; switching fits changes the actual optical calculation.',
  vrstva_nad: 'The separate top-layer spectrum (vrstva nad) exported alongside the two-layer coating fit. Its complete complex-permittivity table is used when assigning it to a grating or coating region.',
};
/** All original knots, including negative fitted E2 values, for source inspection.
 * This read-only view does not relax the passive solver's material validation. */
export function materialSpectrum(id: Material): readonly number[][] {
  return id === 'air' ? [[193, 1, 0], [1700, 1, 0]] : data[id].rows;
}
