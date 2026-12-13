export interface PreviewStoreState {
  currentTime: number;
  isPlaying: boolean;
  seek: (t: number) => void;
  setPlaying: (b: boolean) => void;
}

export interface PreviewStore {
  getState: () => PreviewStoreState;
  subscribe: (listener: (state: PreviewStoreState) => void) => () => void;
}

export function previewPiece(
  store: PreviewStore,
  piece: { start: number; end: number },
  onDone: () => void
): () => void {
  let done = false;
  let unsub: (() => void) | null = null;

  const finish = () => {
    if (done) return;
    done = true;
    if (unsub) {
      unsub();
      unsub = null;
    }
    onDone();
  };

  const state = store.getState();
  state.seek(piece.start);
  state.setPlaying(true);

  unsub = store.subscribe((s) => {
    if (done) return;
    if (!s.isPlaying) {
      finish();
      return;
    }
    if (s.currentTime >= piece.end) {
      store.getState().setPlaying(false);
      finish();
      return;
    }
    if (s.currentTime < piece.start - 0.3 || s.currentTime > piece.end + 1) {
      finish();
      return;
    }
  });

  return () => {
    if (done) return;
    store.getState().setPlaying(false);
    finish();
  };
}
