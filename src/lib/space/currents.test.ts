/** Slow tests of the solver core. They are written in Rust (`core/tests/`) and marked `#[ignore]`, so that CI passes them over. */
import { expect } from 'bun:test';
import { test } from '../../testing/regression';

const rust = (file: string, name: string) => () => {
  const run = Bun.spawnSync(['cargo', 'test', '--release', '--locked', '--test', file, '--', '--ignored', '--exact', '--nocapture', name], { cwd: new URL('../../../core', import.meta.url).pathname, stdout: 'pipe', stderr: 'inherit' });
  const said = run.stdout.toString(); console.log(said); expect(said).toContain('1 passed'); expect(run.exitCode).toBe(0);
};
test('a turning wheel of magnets above a plate, by two methods', rust('magnet', 'wheel_above_a_plate_by_two_methods'), 600_000);
test('the field over a plate with a hole, as measured for TEAM problem 7', rust('magnet', 'team_problem_7'), 600_000);
test('the push on a ball does not depend on the grid', rust('magnet', 'push_does_not_depend_on_the_grid'), 600_000);
test('the push on an aluminium ball, as measured in 2025', rust('magnet', 'aluminium_ball_as_measured_in_2025'), 600_000);
test('the change of a coil above a slot, as measured for TEAM problem 15', rust('coil', 'team_problem_15'), 600_000);
