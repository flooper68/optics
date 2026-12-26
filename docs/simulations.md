# Simulations in space and time

`core/src/sim/` is a solver whose parts can be exchanged. The equation is one of these parts. Everything around it is shared: the grid, the shapes, the sources, the probes, the account of energy and the stored pictures.

## The parts

| Part | File | What it does |
| --- | --- | --- |
| Problem | `problem.rs` | What to solve, as JSON in SI units. All fields are explained there |
| Equation | `equation.rs` | `maxwell`, `heat`, `potential`: which operator, which material stores, which lets pass |
| Method | `waves.rs`, `spread.rs`, `still.rs` | `waves` steps a field that swings, `spread` one that evens out, `still` finds the state at rest |
| Grid | `mesh.rs` | Cells that change their size, finer where the problem asks for it |
| Shapes | `shape.rs`, `metal.rs` | Discs, wires, balls and blocks, and cells that a metal cuts |
| Results | `fields.rs`, `record.rs` | Probes, energy and pictures at chosen moments |

A new equation of a known kind is a new entry in `EQUATIONS`. A new method implements `Stepper` and gets a line in `METHODS`. Then the time loop, the probes and the account of energy work without a change.

The speed and the strength of a wave, and the constants of the probes, come from the equation. Today `waves` can do the curl of Maxwell’s equations only, and it knows empty space and metal. `spread` and `still` need an equation with a slope, such as heat. A method refuses parts of a problem and probes that it cannot use.

## Run one

```bash
cd core
cargo run --release --example sim -- problem.json report.json fields.bin
```

The last file is written only when the problem has `frames`.

## The capacitor

```bash
bun scripts/simulations/capacitor.ts problems runs     # writes the nine problems
# run each of them as above: runs/<name>.json → runs/<name>.out.json, and runs/<name>.bin for `fine` and `straight`
bun scripts/simulations/capacitor.ts check runs        # numbers of the page: src/data/capacitor.json, and the problem that the page offers
bun scripts/simulations/capacitor.ts pack runs         # the two recordings of the page and the film: public/simulations/
```

The runs take about 15 minutes on a computer with many cores that has nothing else to do, and write 1.5 GB. The finest one has 2.8 million cells and takes 4 minutes.

`rest` is the same loop after a long time, solved with the method `still` on the finest grid. The page compares its charge with the waves and with the formula of the simple circuit.

`straight` has the same plates on straight wires. In the loop, the wire stands on one side, and its own magnetic field hides the one that the changing electric field makes.

## The picture in space

`src/lib/field3d/` draws a recording. It knows nothing about the object. The head of the recording says what to draw: metal bars, sources, the paths of the charge, the curves, the parts in time and the views. It can also hold the directions of the fields on a coarse raster. The view shows them as arrows on the cut. A new experiment writes its own head, and the page and the film show it with the same code.

## Tests

`core/tests/sim.rs` compares the solver with exact answers: the capacitance of two discs (Love), a closed round can, a wave from a thin source, and two heat problems. It also checks that a source gives all its current to a round wire. `src/data/capacitor.test.ts` keeps the stored runs inside limits that were fixed before the solver was written, and checks the numbers that the film says.

A field probe mixes the eight cells around its point. It needs one free cell of distance to metal, because the field inside metal is zero.
