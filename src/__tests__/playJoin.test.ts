import { describe, it, expect, vi } from "vitest";
import { playJoin } from "../lib/coach/playJoin";
import { PreviewStore, PreviewStoreState } from "../lib/coach/previewPiece";

function makeFakeStore(initialTime: number): PreviewStore {
  let currentTime = initialTime;
  let isPlaying = false;
  const listeners: ((state: PreviewStoreState) => void)[] = [];

  const getState = (): PreviewStoreState => ({
    currentTime,
    isPlaying,
    seek: (t: number) => {
      currentTime = t;
      notify();
    },
    setPlaying: (b: boolean) => {
      isPlaying = b;
      notify();
    },
  });

  const notify = () => {
    const state = getState();
    listeners.forEach((l) => l(state));
  };

  const subscribe = (listener: (state: PreviewStoreState) => void) => {
    listeners.push(listener);
    return () => {
      const idx = listeners.indexOf(listener);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  };

  return { getState, subscribe };
}

describe("playJoin", () => {
  it("plays first half then second half", async () => {
    const store = makeFakeStore(0);
    const onDone = vi.fn();
    const a = { start: 0, end: 10 };
    const b = { start: 20, end: 30 };

    const stop = playJoin(store, a, b, onDone);

    // First half: seek to max(0, 10-2)=8, play until 10
    expect(store.getState().currentTime).toBe(8);
    expect(store.getState().isPlaying).toBe(true);

    // Simulate reaching end of first half
    store.getState().seek(10);
    store.getState().setPlaying(false);

    // Wait for microtask to start second half
    await Promise.resolve();

    // Second half: seek to 20, play until min(30, 20+2)=22
    expect(store.getState().currentTime).toBe(20);
    expect(store.getState().isPlaying).toBe(true);

    // Simulate reaching end of second half
    store.getState().seek(22);
    store.getState().setPlaying(false);

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(stop).toBeDefined();
  });

  it("stops playback when returned function is called", () => {
    const store = makeFakeStore(0);
    const onDone = vi.fn();
    const a = { start: 0, end: 10 };
    const b = { start: 20, end: 30 };

    const stop = playJoin(store, a, b, onDone);

    expect(store.getState().isPlaying).toBe(true);
    stop();
    expect(store.getState().isPlaying).toBe(false);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
