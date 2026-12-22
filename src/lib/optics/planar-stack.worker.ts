import { planarSweep } from "./planar-stack";
import { validateDocument } from "./validation";
self.onmessage = ({ data }) => {
  try {
    const { jobId, inputRevision, axis, start, end, samples } = data;
    const document = validateDocument(data.document);
    const rows = planarSweep(document, axis, start, end, samples);
    self.postMessage({ jobId, inputRevision, rows });
  } catch (error) {
    self.postMessage({
      jobId: data.jobId,
      inputRevision: data.inputRevision,
      error: String(error),
    });
  }
};
