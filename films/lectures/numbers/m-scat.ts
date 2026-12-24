// Light scattered by the round cylinder in every direction: the exact answer and the one from the aperiodic method.
import { go, pub, save } from './lib.ts';
const c = structuredClone(pub.EXAMPLES.find((e: any) => e.id === 'cylinder').structure), a = go(c, 'multipole'), b = go(c, 'aperiodic', { harmonics: 30 }); save('r-round', { exact: a.scattering, aper: b.scattering });
