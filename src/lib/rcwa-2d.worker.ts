import { solveRCWA2D, type RCWA2DSettings, type RCWA2DResult } from './rcwa-2d';
import type { SpectrumPoint } from './rcwa';
export type Request2D = { id: number; settings: RCWA2DSettings; points: number };
export type Response2D = { id: number; type: 'result'; result: RCWA2DResult }
  | { id: number; type: 'spectrum'; points: SpectrumPoint[]; complete: boolean }
  | { id: number; type: 'error'; message: string };
self.onmessage = ({ data }: MessageEvent<Request2D>) => {
  const { id, settings, points: count } = data;
  const send = (response: Response2D) => self.postMessage(response);
  try {
    const result = solveRCWA2D(settings); send({ id, type: 'result', result });
    const points: SpectrumPoint[] = [];
    for (let i = 0; i < count; i++) {
      const wavelength = 400 + 600 * i / (count - 1);
      try {
        const r = solveRCWA2D({ ...settings, wavelength });
        if (r.balanceError > 1e-6) throw new Error('Power balance failed.');
        points.push({ wavelength, reflection: r.reflection, transmission: r.transmission });
      } catch (error) { points.push({ wavelength, reflection: null, transmission: null, error: error instanceof Error ? error.message : 'Calculation failed.' }); }
      if (i % 4 === 3 || i === count - 1) send({ id, type: 'spectrum', points: [...points], complete: i === count - 1 });
    }
  } catch (error) { send({ id, type: 'error', message: error instanceof Error ? error.message : 'Calculation failed.' }); }
};
