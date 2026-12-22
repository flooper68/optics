import { sampleField, solveRCWA, type RCWASettings, type RCWAResult, type FieldGrid, type SpectrumPoint } from './rcwa';
import { sampleBeam, type Illumination } from './rcwa-beam';

export type RCWARequest = { id: number; settings: RCWASettings; illumination: Illumination; sweep: { start: number; end: number; points: number } };
export type RCWAResponse =
  | { id: number; type: 'point'; result: RCWAResult; field: FieldGrid }
  | { id: number; type: 'spectrum'; points: SpectrumPoint[]; complete: boolean }
  | { id: number; type: 'error'; message: string };

self.onmessage = ({ data }: MessageEvent<RCWARequest>) => {
  const { id, settings, illumination, sweep } = data;
  const send = (message: RCWAResponse) => self.postMessage(message);
  try {
    const result = solveRCWA(settings);
    const field = illumination.kind === 'beam' ? sampleBeam(settings, illumination) : sampleField(result);
    send({ id, type: 'point', result, field });
    const points: SpectrumPoint[] = [];
    for (let i = 0; i < sweep.points; i++) {
      const wavelength = sweep.start + (sweep.end - sweep.start) * i / (sweep.points - 1);
      try {
        const point = solveRCWA({ ...settings, wavelength });
        if (point.balanceError > 1e-6) throw new Error('Power balance failed.');
        points.push({ wavelength, reflection: point.reflection, transmission: point.transmission });
      } catch (error) {
        points.push({ wavelength, reflection: null, transmission: null, error: error instanceof Error ? error.message : 'Calculation failed.' });
      }
      if (i % 8 === 7 || i === sweep.points - 1) send({ id, type: 'spectrum', points: [...points], complete: i === sweep.points - 1 });
    }
  } catch (error) {
    send({ id, type: 'error', message: error instanceof Error ? error.message : 'Calculation failed.' });
  }
};
