import { solveIncoherent, type IncoherentSettings } from './rcwa-incoherent';
self.onmessage = ({ data }: MessageEvent<{ settings: IncoherentSettings; start: number; end: number; samples: number }>) => {
  try {
    self.postMessage({ type: 'point', result: solveIncoherent(data.settings) });
    const points = [];
    for (let i = 0; i < data.samples; i++) {
      const wavelength = data.start + (data.end - data.start) * i / (data.samples - 1);
      try {
        const { coherent, incoherent, averaged } = solveIncoherent({ ...data.settings, wavelength });
        points.push({ wavelength, coherent, incoherent, averaged });
      } catch (error) { points.push({ wavelength, error: error instanceof Error ? error.message : String(error) }); }
      if (i % 20 === 0) self.postMessage({ type: 'progress', progress: (i + 1) / data.samples });
    }
    self.postMessage({ type: 'spectrum', points });
  } catch (error) { self.postMessage({ type: 'error', error: error instanceof Error ? error.message : String(error) }); }
};
