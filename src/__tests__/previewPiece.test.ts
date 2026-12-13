import { describe, it, expect, vi } from 'vitest';
import { previewPiece, PreviewStore, PreviewStoreState } from '../lib/coach/previewPiece';

function makeFakeStore(initial: Partial<PreviewStoreState> = {}) {
  const state: PreviewStoreState = {
    currentTime: 0,
    isPlaying: false,
    seek: vi.fn((t: number) => {
      state.currentTime = t;
    }),
    setPlaying: vi.fn((b: boolean) => {
      state.isPlaying = b;
    }),
    ...initial,
  };
  const listeners = new Set<(s: PreviewStoreState) => void>();
  const store: PreviewStore = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const emit = () => {
    for (const l of [...listeners]) l(state);
  };
  return { store, state, emit };
}

describe('previewPiece', () => {
  it('seeks to start and starts playing', () => {
    const { store } = makeFakeStore();
    const onDone = vi.fn();
    previewPiece(store, { start: 5, end: 10 }, onDone);
    expect(store.getState().currentTime).toBe(5);
    expect(store.getState().isPlaying).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('pauses and calls onDone once when reaching end', () => {
    const { store, state, emit } = makeFakeStore();
    const onDone = vi.fn();
    previewPiece(store, { start: 5, end: 10 }, onDone);
    state.currentTime = 10.04;
    emit();
    expect(store.getState().isPlaying).toBe(false);
    expect(state.currentTime).toBe(10);
    expect(onDone).toHaveBeenCalledTimes(1);
    emit();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onDone when playing stops for another reason', () => {
    const { store, state, emit } = makeFakeStore();
    const onDone = vi.fn();
    previewPiece(store, { start: 5, end: 10 }, onDone);
    state.isPlaying = false;
    emit();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onDone when playhead jumps before start - 0.3', () => {
    const { store, state, emit } = makeFakeStore();
    const onDone = vi.fn();
    previewPiece(store, { start: 5, end: 10 }, onDone);
    state.currentTime = 4.5;
    emit();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calls onDone when playhead jumps past end + 1', () => {
    const { store, state, emit } = makeFakeStore();
    const onDone = vi.fn();
    previewPiece(store, { start: 5, end: 10 }, onDone);
    state.currentTime = 11.5;
    emit();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('returned function stops watching and pauses', () => {
    const { store, state, emit } = makeFakeStore();
    const onDone = vi.fn();
    const stop = previewPiece(store, { start: 5, end: 10 }, onDone);
    stop();
    expect(store.getState().isPlaying).toBe(false);
    expect(onDone).toHaveBeenCalledTimes(1);
    state.currentTime = 10;
    emit();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('calling returned function after preview is over does nothing', () => {
    const { store, state, emit } = makeFakeStore();
    const onDone = vi.fn();
    const stop = previewPiece(store, { start: 5, end: 10 }, onDone);
    state.currentTime = 10;
    emit();
    expect(onDone).toHaveBeenCalledTimes(1);
    const setPlayingCalls = (store.getState().setPlaying as ReturnType<typeof vi.fn>).mock.calls.length;
    stop();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect((store.getState().setPlaying as ReturnType<typeof vi.fn>).mock.calls.length).toBe(setPlayingCalls);
  });
});
