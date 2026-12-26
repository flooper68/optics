# Simulations in space and time

`core/src/sim/` is a solver whose parts can be exchanged. The equation is one of these parts. Everything around it is shared: the grid, the shapes, the sources, the probes, the account of energy and the stored pictures.

The solvers for light and this one belong together. All methods of the project are lines in one table, `METHODS` in `core/src/methods.rs`: a name, an equation, what the method takes and the function that does it. The methods in time also share one loop (`clock.rs`), one formula for the layers that swallow waves (`layer.rs`) and one for materials with a resonance (`pole.rs`). Each method keeps its own mathematics and its own grid.

## The parts

| Part | File | What it does |
| --- | --- | --- |
| Problem | `problem.rs` | What to solve, as JSON in SI units. All fields are explained there |
| Equation | `equation.rs` | `maxwell`, `heat`, `potential`: which operator, which material stores, which lets pass |
| Method | `waves.rs`, `spread.rs`, `still.rs` | `waves` steps a field that swings, `spread` one that evens out, `still` finds the state at rest |
| Grid | `mesh.rs` | Cells that change their size, finer where the problem asks for it |
| Shapes | `shape.rs`, `metal.rs` | Discs, wires, balls and blocks, and cells that a metal cuts |
| Loop in time | `clock.rs` | Counts the steps, and ends when a pulse of light has died away |
| Results | `fields.rs`, `record.rs` | Probes, energy and pictures at chosen moments |

A new equation of a known kind is a new entry in `EQUATIONS`. A new method implements `March` and `Stepper` and gets a line in `METHODS`. Then the time loop, the probes and the account of energy work without a change.

The speed and the strength of a wave, and the constants of the probes, come from the equation. Today `waves` can do the curl of Maxwell’s equations only, and it knows empty space and metal. `spread` and `still` need an equation with a slope, such as heat. A method refuses parts of a problem and probes that it cannot use.

## Run one

```bash
cd core
cargo run --release --example sim -- problem.json report.json fields.bin
```

The last file is written only when the problem has `frames`.

## In the workbench

The browser runs the same solver. `Run` in `core/src/sim/mod.rs` goes forward piece by piece, so the picture grows while the solver works.

| File in `src/lib/space/` | What it does |
| --- | --- |
| `circuit.ts` | From a few values to the problem of the solver, the drawing and the formula of the simple circuit |
| `model.ts` | The document: its values, its parts in the panels, its methods, and the examples of the pages |
| `engine.ts`, `box.worker.ts` | Runs a problem in a worker and builds the recording |
| `read.ts` | What a result says in numbers |

The editor is `src/components/workbench/SpaceWorkbench.tsx`. A new experiment in time adds a form to `FORMS` in `model.ts` and an example to `SPACES`. It gets no viewer of its own.

## After a change of the solvers

A change of the structure of the code must not change a result. This shows it to the last bit, for every example with every method:

```bash
bun scripts/answers.ts requests requests.jsonl
cd core
cargo run --release --example answers -- requests.jsonl old.jsonl     # with the old code
cargo run --release --example answers -- requests.jsonl new.jsonl     # with the new code
cd ..
bun scripts/answers.ts compare requests.jsonl old.jsonl new.jsonl
```

Both runs need the same computer, because computers round differently. Each takes about 20 minutes, and one request (`aperiodic` on a single object) takes more than an hour. Finite elements on gratings add their sums in a random order, so two runs of the same code already differ there by about 1e-14. The tool says how large each difference is. The file `core/examples/answers.rs` has to be copied to the old code when it is missing there.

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

`src/lib/field3d/` draws a recording. It knows nothing about the object. The head of the recording says what to draw: metal bars, sources, the paths of the charge, the curves, the parts in time and the views. It can also hold the directions of the fields on a coarse raster. The view shows them as arrows on the cut. The workbench and the film draw with the same code.

## Tests

`core/tests/sim.rs` compares the solver with exact answers: the capacitance of two discs (Love), a closed round can, a wave from a thin source, and two heat problems. It also checks that a source gives all its current to a round wire. `src/data/capacitor.test.ts` keeps the stored runs inside limits that were fixed before the solver was written, and checks the numbers that the film says. `src/lib/space/space.test.ts` solves small capacitors in the way of the browser, and tries every field of the editor at its lowest and highest value.

### Six other problems

These problems were set and solved apart from this solver, with exact formulas or separate programs. The solver was built without knowing the answers. Differences are shares of the largest value of the curve, or of the final charge. The limit of 2% was fixed before.

| Problem (`scripts/simulations/six-problems/`) | Compared | Largest difference | Error of the other answer |
| --- | --- | --- | --- |
| `two-balls.json`: balls of 5 and 3 mm radius, 2 mm apart, 10 V | Charge on the smaller ball | 0.143% | under 0.001% |
| `two-discs.json`: thin discs of 12 and 7 mm radius, 1.5 mm apart, 10 V | Charge on the smaller disc | 0.897% | under 0.001% |
| `disc-in-a-can.json`: a free disc in a closed round can, switched on | Voltage away from the axis, in time | 0.169% | 0.15% |
| `flat-box.json`: a closed box with a short pulse in one place | Voltage at another place, in time | 0.292% | 0.40% |
| `cable.json`: a round cable whose inner wire becomes thicker, with a resistor at the end | Voltage in the first part, in time | 0.867% | 0.40% |
| `rod-in-a-can.json`: a rod in a round can, joined to its lid | Current in the rod, in time | 0.257% | 0.25% |

Run one with `core/target/release/examples/sim scripts/simulations/six-problems/two-balls.json out.json`. The other answers are not in this repository. They are kept apart, so that the next change of the solver can be tested without knowing them.

A field probe mixes the eight cells around its point. It needs one free cell of distance to metal, because the field inside metal is zero.
