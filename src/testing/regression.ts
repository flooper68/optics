/** Slow tests, in parts. CI never runs them. `bun run regression <part>` runs one part, and there is no command for all of them.
 *
 * A test belongs here when it takes more than 6 seconds. Put its name into a part and import `test` from this file instead of `bun:test`.
 * `regression.test.ts` checks that every name belongs to exactly one test. */
import { test as every } from 'bun:test';

export interface Part { /** The change after which this part makes sense. */ after: string; files: string[]; tests: string[] }
const B = 'src/lib/workbench/';
export const PARTS: Record<string, Part> = {
  charts: { after: 'The error or the time of a method on its page changes: the Fourier methods, Chandezon, multipoles', files: [B + 'method-pages.test.js'], tests: ['the charts: a quick point of every line comes out of the solvers, except for four slow lines', 'chandezon', 'multipole'] },
  cooling: { after: 'Flat layers, the sky or the balance of heat', files: [B + 'cooling.test.js', B + 'devices.test.js'], tests: ['the balance of the mirror, and what changes it', 'fewer layers', 'Mirror that cools itself'] },
  currents: { after: 'Currents in metal (`core/src/sim/currents.rs`, `volume.rs`, `magnet.rs`)', files: ['src/lib/space/currents.test.ts'], tests: ['a turning wheel of magnets above a plate, by two methods', 'the field over a plate with a hole, as measured for TEAM problem 7', 'the push on a ball does not depend on the grid', 'the push on an aluminium ball, as measured in 2025'] },
  fields: { after: 'The solver in space and time (`core/src/sim/`) or what its editor sends to it (`src/lib/space/`)', files: ['src/lib/space/space.test.ts'], tests: ['a draft in the browser is close to the finest run, and its picture grows with it', 'on straight wires, the magnetic field follows Maxwell’s formula', 'the solver accepts the whole range of every field'] },
  fitting: { after: 'The fit of a structure to measured data', files: [B + 'fitting.test.js'], tests: ['repeated made-up measurements scatter as much as the fit states', 'the width and height of grating ridges come back from p and s spectra', 'the measured oxide film gives the same thickness and index as the page about fitting', 'places that cannot be built are passed over, and the result can be built', 'a wide range of a thick film still leads to the right thickness', 'for round objects the diameter is offered first, and nothing their series cannot follow'] },
  general: { after: 'The choice of a method, or the error that the general solver states', files: [B + 'general.test.js'], tests: ['a sphere, checked against its series', 'rods, checked against 50 harmonics and fine slices', 'above an absorbing metal only reflection is stated, because the light inside it depends on the depth', 'a silver grating, checked against 50 harmonics and fine slices', 'grid modes that round several settings to one grid do not settle on it'] },
  gold: { after: 'Finite elements in 3D, or the index of gold', files: [B + 'colours.test.js', B + 'devices.test.js', B + 'experiments.test.js'], tests: ['gold discs: gap and width set the colour', 'gold discs: the angle, the mesh and the other method', 'Gold discs above gold', 'and for perfect-absorber'] },
  holes: { after: 'Fourier methods in 3D on metals, or adaptive resolution', files: [B + 'devices.test.js', B + 'experiments.test.js'], tests: ['Tiny holes in silver', 'and for tiny-holes', 'the numbers on the page about tiny holes'] },
  laser: { after: 'The mode finder, or layers with rings', files: [B + 'colours.test.js', B + 'devices.test.js'], tests: ['micropillars: quality, volume and how much faster a source gets', 'Surface-emitting laser', 'a smaller aperture needs more gain and has a shorter wavelength'] },
  lens: { after: 'Fourier methods in 3D on turned shapes, or polarization', files: [B + 'experiments.test.js'], tests: ['the numbers on the page about the flat lens', 'rows of red fins lose more, and the green fin has two narrow dips'] },
  rods: { after: 'Fourier methods in 3D on glass and silicon', files: [B + 'devices.test.js', B + 'experiments.test.js', B + 'guided.test.js', 'src/lib/measurement/camera.test.js'], tests: ['Crossed silicon rods', 'and for woodpile', 'the formula of the paper gives the shape of both lines', 'lines give the same picture as a pattern in x and as one in x and y'] },
  solids: { after: 'What a method in 3D accepts, or its picture of the field', files: [B + 'solids.test.js'], tests: ['Glass cube: its methods run and can give a field in space', 'Nanowire solar cell: its methods run and can give a field in space', 'what a method refuses in the core, the editor refuses first: body'] },
};

const asked = process.env.REGRESSION, slow = new Map(Object.entries(PARTS).flatMap(([part, p]) => p.tests.map(t => [t, part] as const)));
/** `test` of Bun. A slow test is skipped until its part is asked for, and then the quick ones are skipped. */
export const test: (name: string, run: () => void | Promise<unknown>, ms?: number) => void = (name, run, ms) => (slow.get(name) === asked ? every : every.skip)(name, run, ms);
