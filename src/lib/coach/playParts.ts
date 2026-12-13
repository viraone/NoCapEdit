import { previewPiece, type PreviewStore } from "./previewPiece";

export function playParts(
  store: PreviewStore,
  parts: { start: number; end: number }[],
  onDone: () => void
): () => void {
  let stopped = false;
  let currentStop: (() => void) | null = null;
  let index = 0;

  const playNext = () => {
    if (stopped) return;
    if (index >= parts.length) {
      onDone();
      return;
    }
    const part = parts[index];
    index++;
    currentStop = previewPiece(store, part, () => {
      currentStop = null;
      playNext();
    });
  };

  playNext();

  return () => {
    stopped = true;
    if (currentStop) {
      currentStop();
      currentStop = null;
    }
  };
}

export function lastSeconds(
  parts: { start: number; end: number }[],
  seconds: number
): { start: number; end: number }[] {
  const result: { start: number; end: number }[] = [];
  let remaining = seconds;
  for (let i = parts.length - 1; i >= 0 && remaining > 0; i--) {
    const part = parts[i];
    const duration = part.end - part.start;
    if (duration <= remaining) {
      result.unshift({ start: part.start, end: part.end });
      remaining -= duration;
    } else {
      result.unshift({ start: part.end - remaining, end: part.end });
      remaining = 0;
    }
  }
  return result;
}
