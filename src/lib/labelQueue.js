/** Items handed from other screens (Products, GRN) to the Barcode labels screen. */
export const LABEL_QUEUE = "grohub-pos-label-queue";

export function queueLabels(items) {
  try {
    const cur = JSON.parse(sessionStorage.getItem(LABEL_QUEUE) || "[]");
    sessionStorage.setItem(LABEL_QUEUE, JSON.stringify([...cur, ...items]));
  } catch { /* private mode */ }
}

export function takeQueuedLabels() {
  try {
    const q = JSON.parse(sessionStorage.getItem(LABEL_QUEUE) || "[]");
    sessionStorage.removeItem(LABEL_QUEUE);
    return q;
  } catch {
    return [];
  }
}
