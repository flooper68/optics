/** Four calculations that look finished and are wrong. For each: the sign that one would like to trust, and the true error. scripts/measure-traps.ts runs them, and /methods/precision/ shows them. */
import { air, constant, layer, shape, type Settings, type Structure } from './model';
import { EXAMPLES } from './published';
import { PAIRS } from './method-pairs';

export type Trap = { id: string; title: string; structure: Structure; method: string; steps: number[]; fixed?: Partial<Settings>; reference: { method: string; settings: Partial<Settings> };
  /** What looks reassuring: the change since the last step, the energy that is missing, or the distance from another method. */
  sign: 'change' | 'energy' | { method: string } };
const fails = (id: string) => structuredClone(PAIRS.find(p => p.method === id)!.fails.structure), rods = (): Structure => ({ ...structuredClone(EXAMPLES.find(e => e.id === 'rods')!.structure), name: 'Glass rods' });
const silicon = (): Structure => ({ ...rods(), name: 'Silicon bars', polarization: 'TM', period: 700, periodY: 700, wavelength: 1280, theta: 0, materials: [air, constant('si', 'Silicon, n = 3.48', 3.48)], layers: [layer(600, 'air', [shape('si', 350)])] });
const fem = (resolution: number) => ({ method: 'fem', settings: { resolution } });
export const TRAPS: Trap[] = [
  { id: 'staircase', title: 'It has settled', structure: rods(), method: 'li', steps: [4, 6, 8, 12, 16, 24, 32], fixed: { slices: 4 }, reference: fem(40), sign: 'change' },
  { id: 'energy', title: 'The energy adds up', structure: silicon(), method: 'laurent', steps: [4, 6, 8, 12, 16, 24, 32], reference: { method: 'adaptive', settings: { harmonics: 40 } }, sign: 'energy' },
  { id: 'twins', title: 'Two methods agree', structure: rods(), method: 'li', steps: [4, 6, 8, 12, 16, 24, 32], fixed: { slices: 4 }, reference: fem(40), sign: { method: 'exponential' } },
  { id: 'deep', title: 'It was fine before', structure: fails('chandezon'), method: 'chandezon', steps: [4, 6, 8, 12, 16, 20, 24, 28, 32, 40], reference: { method: 'chandezon', settings: { harmonics: 18 } }, sign: 'change' },
];
/** Glass rods on a grid: three steps that halve the cells, for the estimate of the error. */
export const LADDER = { structure: rods(), method: 'fdfd', steps: [15, 30, 60], reference: fem(40) };
