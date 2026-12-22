/** Shared numeric draft helpers. Parsing never clamps or turns empty text into zero. */
export function parseNumericDraft(draft: string): number | null {
  const value = draft.trim() ? Number(draft) : NaN;
  return Number.isFinite(value) ? value : null;
}
export function formatNumericValue(value: number, decimals?: number): string {
  return String(decimals === undefined ? value : Number(value.toFixed(decimals)));
}
