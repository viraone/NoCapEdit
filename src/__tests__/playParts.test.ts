import { describe, it, expect, vi } from "vitest";
import { playParts, lastSeconds } from "@/lib/coach/playParts";
import type { PreviewStore } from "@/lib/coach/previewPiece";

vi.mock("@/lib/coach/previewPiece", () => ({
  previewPiece: vi.fn((store: unknown, part: { start: number; end: number }, onDone: () => void) => {
    calls.push({ part, onDone });
    return vi.fn();
  }),
}));

const calls: { part: { start: number; end: number }; onDone: () => void }[] = [];

describe("playParts", () => {
  it("plays parts in order and calls onDone once after the last one", () => {
    calls.length = 0;
    const store = {} as unknown as PreviewStore;
    const parts = [
      { start: 0, end: 1 },
      { start: 2, end: 3 },
    ];
    const onDone = vi.fn();
    playParts(store, parts, onDone);

    expect(calls).toHaveLength(1);
    expect(calls[0].part).toEqual({ start: 0, end: 1 });
    expect(onDone).not.toHaveBeenCalled();

    calls[0].onDone();
    expect(calls).toHaveLength(2);
    expect(calls[1].part).toEqual({ start: 2, end: 3 });
    expect(onDone).not.toHaveBeenCalled();

    calls[1].onDone();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("calls onDone immediately for an empty list", () => {
    calls.length = 0;
    const store = {} as unknown as PreviewStore;
    const onDone = vi.fn();
    playParts(store, [], onDone);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("stops playing and prevents next part when stop is called", () => {
    calls.length = 0;
    const store = {} as unknown as PreviewStore;
    const parts = [
      { start: 0, end: 1 },
      { start: 2, end: 3 },
    ];
    const onDone = vi.fn();
    const stop = playParts(store, parts, onDone);

    expect(calls).toHaveLength(1);
    stop();
    calls[0].onDone();
    expect(calls).toHaveLength(1);
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("lastSeconds", () => {
  it("returns the final seconds of the parts", () => {
    const parts = [
      { start: 0, end: 2 },
      { start: 3, end: 6 },
    ];
    const result = lastSeconds(parts, 4);
    expect(result).toEqual([
      { start: 1, end: 2 },
      { start: 3, end: 6 },
    ]);
  });
});
