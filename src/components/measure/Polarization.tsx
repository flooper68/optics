import { useState } from 'react';
import { cis, scale } from '../../lib/measurement/complex';
import { apply, degree, muellerOf, polarizer, stokesOf, type Stokes } from '../../lib/measurement/polarization';
import { EllipsePicture } from '../workbench/states';
import { Charts, Choose, Frame, LineChart, Slide, line, percent, plain, range } from './kit';
/** Two beams, one polarized along x and one along y, meet again with or without a fixed phase between them. */
export function Polarization() {
  const [share, setShare] = useState(0.5), [phase, setPhase] = useState(90), [way, setWay] = useState<'waves' | 'powers'>('waves'), x = Math.sqrt(share), y = Math.sqrt(1 - share);
  const waves = stokesOf([[x, 0], scale(cis(phase * Math.PI / 180), y)]), powers: Stokes = [1, 2 * share - 1, 0, 0], s = way === 'waves' ? waves : powers, angle = range(0, 180, 90), behind = (v: Stokes) => angle.map(a => apply(muellerOf(polarizer(a)), v)[0]);
  return <Frame title="Two beams that meet again" caption="A polarizer along x or along y reads the same in both cases. Only the readings between them show whether the two waves keep a fixed phase." controls={<><Choose label="The two beams" value={way} onChange={setWay} options={[['waves', 'keep a fixed phase'], ['powers', 'have a random phase']]} /><Slide label="Share polarized along x" value={share} min={0} max={1} step={0.01} show={v => percent(v)} onChange={setShare} /><Slide label="y follows x by" value={phase} min={-180} max={180} step={1} unit="°" onChange={setPhase} /></>}
    metrics={[{ label: 'I, Q, U, V', value: s.map(v => plain(Math.abs(v) < 1e-12 ? 0 : v, 3)).join(', ') }, { label: 'Polarized share', value: percent(degree(s)!) }]}>
    <Charts><LineChart title="Light behind a turned polarizer" xLabel="Angle of the polarizer (°)" yLabel="Share of the light" height={240} yDomain={[0, 1]} series={[line('Fixed phase', 0, angle, behind(waves)), line('Random phase', 1, angle, behind(powers))]} /><div className="ms-states"><figure><EllipsePicture light={s} label="Light after the beams meet" size={170} /><figcaption>{way === 'waves' ? 'Path of the field, seen by the receiver' : 'What is left of the path is only the polarized share'}</figcaption></figure></div></Charts></Frame>;
}
