import { heroField } from './landing-field';
import type { RCWASettings } from './rcwa';
self.onmessage = ({ data }: MessageEvent<RCWASettings>) => {
  try { const result = heroField(data); self.postMessage(result, { transfer: [result.field.buffer] }); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'The field calculation failed.' }); }
};
