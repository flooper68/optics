/** Slow tests of rooms in a year of weather. They run the Rust tests of `core/tests/rooms.rs` that need weather files we may not publish. `OPTICS_DATA` names the folder that holds them. */
import { expect } from 'bun:test';
import { test } from '../../testing/regression';
const rust = (name: string) => () => {
  const run = Bun.spawnSync(['cargo', 'test', '--release', '--locked', '--test', 'rooms', '--', '--ignored', '--exact', '--nocapture', name], { cwd: new URL('../../../core', import.meta.url).pathname, stdout: 'pipe', stderr: 'inherit' });
  const text = run.stdout.toString(); console.log(text); expect(run.exitCode).toBe(0); expect(text).toContain('1 passed');
};
test('six boxes in the weather of Denver stay inside the limits of ASHRAE 140', rust('ashrae_140_six_boxes'), 600_000);
test('twelve rooms need as much heating and cooling as in EN 15265', rust('en_15265_a_year_in_twelve_rooms'), 600_000);
test('the sun on a west wall is that of EN 15265', rust('the_sun_on_a_west_wall_is_that_of_the_draft'), 600_000);
test('finer cells and steps change no year of a room', rust('finer_cells_and_steps_change_no_year'), 600_000);
