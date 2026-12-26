//! Solvers for light on structures and for fields in a box. All of them are lines in the table in [`methods`].
pub mod api; pub mod causality; pub mod cavity; pub mod chandezon; pub mod coherence; pub mod crossed; pub mod elements; pub mod fdtd3; pub mod fem; pub mod fourier; pub mod grid; pub mod material; pub mod math; pub mod beam3; pub mod boundary3; pub mod chandezon3; pub mod march3; pub mod methods; pub mod mie; pub mod modal3; pub mod outcome; pub mod planar; pub mod scatter; pub mod scene; pub mod solid; pub mod stack; pub mod tensor; pub mod volume; pub mod volume3;
/// What all solvers share, and the solver for fields in a box in space and time.
pub mod sim;
