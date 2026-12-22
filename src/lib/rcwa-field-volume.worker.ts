import { sampleFieldVolume } from './rcwa-field-volume';
import type { RCWA2DResult } from './rcwa-2d';
self.onmessage = ({ data }: MessageEvent<{ result: RCWA2DResult; size: number }>) => {
  try {
    const volume = sampleFieldVolume(data.result, data.size, (done, total) => {
      if (done % 4 === 0) self.postMessage({ progress: done / total });
    });
    self.postMessage({ volume }, { transfer: [volume.intensity.buffer] });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'Volume calculation failed.' }); }
};
