import { useMemo, useState } from 'react';
import { SCAN, fitScan, type Free } from '../../lib/measurement/examples';
import { Charts, Choose, Frame, LineChart, line, plain } from './kit';
const LABELS: Record<Free, string[]> = { one: ['Thickness'], two: ['Thickness', 'Index of the oxide'], tilt: ['Thickness', 'Index of the oxide', 'Error of the angle'], silicon: ['Thickness', 'Index of the oxide', 'Index of silicon'] }, unit = (label: string) => label === 'Thickness' ? ' nm' : label.startsWith('Error') ? '°' : '';
/** A real scan over the angle, and four models that try to explain it. */
export function RealFilm() {
  const [free, setFree] = useState<Free>('two'), f = useMemo(() => fitScan(free), [free]), pick = (v: number[], k: number) => v.filter((_, i) => i % 2 === k), left = f.curve.map((v, i) => v - SCAN.values[i]);
  return <Frame title="A real film" caption="Oxide on silicon, measured at 632.8 nm for 31 angles. The dots are the readings of the instrument, x = −sin 2Ψ cos Δ and y = sin 2Ψ sin Δ. The lines are the best fit." controls={<Choose label="The fit may change" value={free} onChange={setFree} options={[['one', 'the thickness'], ['two', 'thickness and index'], ['tilt', 'and an error of the angle'], ['silicon', 'and the index of silicon']]} />}
    metrics={[...f.values.map((v, i) => ({ label: LABELS[free][i], value: `${plain(v, 5)}${unit(LABELS[free][i])}`, detail: `± ${plain(f.error[i], 2)}${unit(LABELS[free][i])}, if the model is right` })), { label: 'Left over, on average', value: plain(f.left, 3), detail: 'the readings lie between −1 and 1' }]}>
    <Charts><LineChart title="Readings and fit" xLabel="Angle of incidence (°)" yLabel="Reading" height={270} series={[line('x, measured', 0, SCAN.angles, pick(SCAN.values, 0), true), line('x, fit', 0, SCAN.angles, pick(f.curve, 0)), line('y, measured', 1, SCAN.angles, pick(SCAN.values, 1), true), line('y, fit', 1, SCAN.angles, pick(f.curve, 1))]} />
      <LineChart title="What the fit leaves over" xLabel="Angle of incidence (°)" yLabel="Fit minus reading" height={270} table={false} series={[line('x', 0, SCAN.angles, pick(left, 0)), line('y', 1, SCAN.angles, pick(left, 1))]} /></Charts></Frame>;
}
