import { useState } from 'react';
import { five, four, steps } from '../../lib/measurement/signal';
import { Charts, Frame, LineChart, Slide, line, percent, plain, range } from './kit';
const FOUR = [0, 1, 2, 3].map(i => i * Math.PI / 2), FIVE = [-2, -1, 0, 1, 2].map(i => i * Math.PI / 2), off = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
export function Phase() {
  const [error, setError] = useState(0.05), [contrast, setContrast] = useState(0.8), [w, setW] = useState(633), x = range(0, 2, 200), shift = 1 + error;
  const a = x.map(v => off(four(steps(v * Math.PI, contrast, FOUR, shift)) - v * Math.PI)), b = x.map(v => off(five(steps(v * Math.PI, contrast, FIVE, shift)) - v * Math.PI)), span = (y: number[]) => Math.max(...y) - Math.min(...y), nm = (v: number) => plain(v * w / (4 * Math.PI), 3);
  return <Frame title="Steps that are a little too long" caption="Each method takes pictures of the same fringes, and between them the mirror moves by a quarter of a fringe. When the mirror moves too far, the error of the phase repeats twice in every fringe." controls={<><Slide label="Steps are too long by" value={error} min={-0.2} max={0.2} step={0.005} show={v => percent(v)} onChange={setError} /><Slide label="Contrast of the fringes" value={contrast} min={0.05} max={1} step={0.05} show={v => percent(v)} onChange={setContrast} /><Slide label="Wavelength" value={w} min={400} max={1550} step={1} unit="nm" onChange={setW} /></>}
    metrics={[{ label: 'Four pictures, peak to valley', value: `${plain(span(a), 3)} rad`, detail: `${nm(span(a))} nm of height` }, { label: 'Five pictures, peak to valley', value: `${plain(span(b), 3)} rad`, detail: `${nm(span(b))} nm of height` }]}>
    <Charts><LineChart title="Error of the phase across one fringe" xLabel="True phase (in units of π)" yLabel="Error (rad)" height={240} series={[line('Four pictures', 0, x, a), line('Five pictures', 1, x, b)]} /></Charts></Frame>;
}
