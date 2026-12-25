/** What three results with evenly refined settings say about the exact value: observed order, Richardson extrapolation and the grid convergence index. Shown on /methods/precision/. */
export type Estimate =
  /** The steps shrink in one direction: the order, the value they run towards, and a careful error of the finest result. */
  | { kind: 'settles'; order: number; limit: number; error: number }
  /** The result swings around a value. The error is the whole width of the swing. */
  | { kind: 'swings'; error: number }
  /** The last step is as large as the one before, so nothing can be said about the rest. */
  | { kind: 'moves' }
  /** The last two results are equal, for example because they were rounded. The error is the step before. */
  | { kind: 'equal'; error: number }
  /** Three equal results. */
  | { kind: 'still' };
/** Safety factor for three grids. */
export const THREE_GRIDS = 1.25;
export function estimate([coarse, medium, fine]: [number, number, number], ratio: number): Estimate {
  if (!(ratio > 1)) throw new Error('The refinement ratio must be above 1.');
  const a = medium - coarse, b = fine - medium; if (a === 0 && b === 0) return { kind: 'still' }; if (Math.abs(b) >= Math.abs(a)) return { kind: 'moves' };
  if (a * b < 0) return { kind: 'swings', error: Math.max(coarse, medium, fine) - Math.min(coarse, medium, fine) };
  if (b === 0) return { kind: 'equal', error: Math.abs(a) }; const order = Math.log(a / b) / Math.log(ratio), rest = b / (ratio ** order - 1); return { kind: 'settles', order, limit: fine + rest, error: THREE_GRIDS * Math.abs(rest) };
}
