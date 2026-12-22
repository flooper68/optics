import { sampleFieldSlice, type SlicePlane } from './rcwa-field-slice';
import type { RCWA2DResult } from './rcwa-2d';
self.onmessage = ({ data }: MessageEvent<{ result: RCWA2DResult; plane: SlicePlane; position: number }>) => {
  try {
    const field = sampleFieldSlice(data.result, data.plane, data.position);
    self.postMessage({ field }, { transfer: [field.real.buffer, field.imaginary.buffer] });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Field slice calculation failed.' }); }
};
