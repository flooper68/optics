/** Rooms on a hot day: solves every room of the page and writes its numbers and the problem that readers can download.
 *
 *   bun scripts/simulations/heat-wave.ts   writes src/data/heat-wave.json and public/simulations/heat-wave-problem.json
 *
 * It uses the solver of the browser, so it takes some seconds. The rooms are those that the editor opens with. */
import { readFileSync, writeFileSync } from 'node:fs';
import { initSync, room } from '../../src/wasm/optics_core.js';
import { ROOMS, isoRoom, toProblem, type Room } from '../../src/lib/room/model';
import { balance, layersOf, stored, summary, type Report } from '../../src/lib/room/read';

const root = new URL('../../', import.meta.url).pathname, round = (v: number, n = 4) => +v.toFixed(n);
export const RATES = [.5, 1, 2, 3, 5, 7.5, 10, 15, 20], DEPTHS = [20, 40, 60, 80, 100, 140, 180, 250, 400];
export function numbers() {
  const solve = (r: Room, more: object = {}): Report => { const v = JSON.parse(room(JSON.stringify({ ...toProblem(r, true), ...more }))); if (v.error) throw new Error(v.error); return v.ok; }, day = (r: Room, more?: object) => { const d = summary(solve(r, more)); return { high: round(d.high), mean: round(d.mean), low: round(d.low), when: round(d.when), warm: round(d.warm) }; };
  const covered = isoRoom('B1b'), bare = isoRoom('B2b'), keep = (r: Room) => { const v = solve(r), of = (side: 'ceiling' | 'floor') => round(stored(v.surfaces.find(s => s.side === side)!, layersOf(r, side))); return { ceiling: of('ceiling'), floor: of('floor'), cells: v.cells, rounds: v.rounds }; }, fine = { step: 300, fine: .125 };
  return {
    rooms: Object.fromEntries(ROOMS.map(id => [id, day(isoRoom(id))])), balance: Object.fromEntries(['B1a', 'B2a', 'B1b', 'B2b'].map(id => [id, round(balance(isoRoom(id)))])),
    curves: Object.fromEntries(['B1b', 'B2b'].map(id => [id, solve(isoRoom(id)).operative.map(v => round(v, 2))])), covered: keep(covered), bare: keep(bare),
    night: RATES.map(rate => ({ rate, covered: day({ ...covered, night: rate }).high, bare: day({ ...bare, night: rate }).high })), concrete: DEPTHS.map(mm => ({ mm, bare: day({ ...bare, concrete: mm }).high })),
    change: { blind: { covered: day({ ...covered, blind: 0 }).high, bare: day({ ...bare, blind: 0 }).high }, half: { covered: day({ ...covered, windowWide: 1.75 }).high, bare: day({ ...bare, windowWide: 1.75 }).high }, warmer: { covered: day({ ...covered, warmer: 5 }).high, bare: day({ ...bare, warmer: 5 }).high }, late: { covered: day({ ...covered, opens: 22 }).high, bare: day({ ...bare, opens: 22 }).high }, empty: { covered: day({ ...covered, people: 0 }).high, bare: day({ ...bare, people: 0 }).high } },
    refined: { covered: day(covered, fine), bare: day(bare, fine), cells: solve(bare, fine).cells },
  };
}
if (import.meta.main) { initSync({ module: readFileSync(`${root}src/wasm/optics_core_bg.wasm`) }); writeFileSync(`${root}src/data/heat-wave.json`, `${JSON.stringify(numbers())}\n`); writeFileSync(`${root}public/simulations/heat-wave-problem.json`, `${JSON.stringify(toProblem(isoRoom('B2b')), null, 1)}\n`); }
