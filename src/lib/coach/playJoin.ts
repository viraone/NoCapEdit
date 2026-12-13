import { previewPiece, PreviewStore } from "./previewPiece";

export function playJoin(
  store: PreviewStore,
  a: { start: number; end: number },
  b: { start: number; end: number },
  onDone: () => void
): () => void {
  let cancelled = false;
  let stopFirst: (() => void) | null = null;
  let stopSecond: (() => void) | null = null;
  let doneCalled = false;

  const finish = () => {
    if (doneCalled) return;
    doneCalled = true;
    onDone();
  };

  const firstPiece = {
    start: Math.max(a.start, a.end - 2),
    end: a.end,
  };

  stopFirst = previewPiece(store, firstPiece, () => {
    if (cancelled) {
      finish();
      return;
    }
    if (store.getState().currentTime >= a.end - 0.1) {
      queueMicrotask(() => {
        if (cancelled) {
          finish();
          return;
        }
        const secondPiece = {
          start: b.start,
          end: Math.min(b.end, b.start + 2),
        };
        stopSecond = previewPiece(store, secondPiece, () => {
          finish();
        });
      });
    } else {
      finish();
    }
  });

  return () => {
    cancelled = true;
    if (stopFirst) {
      stopFirst();
    }
    if (stopSecond) {
      stopSecond();
    }
    finish();
  };
}
