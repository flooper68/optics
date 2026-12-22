import type { ExperimentDocument } from "./document";
import { parseDocument, serializeDocument } from "./validation";
export function sendExperiment(
  document: ExperimentDocument,
  destination: string,
) {
  sessionStorage.setItem(
    "optics-handoff:" + destination,
    serializeDocument(document),
  );
  window.location.assign("/experiments/" + destination + "/?handoff=1");
}
export function receiveExperiment(
  destination: string,
): ExperimentDocument | null {
  if (new URLSearchParams(location.search).get("handoff") !== "1") return null;
  const text = sessionStorage.getItem("optics-handoff:" + destination);
  if (!text)
    throw new Error(
      "The transferred experiment is unavailable in this tab. Export and import its JSON instead.",
    );
  return parseDocument(text);
}
export function downloadText(
  name: string,
  text: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
