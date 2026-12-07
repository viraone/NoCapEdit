import { describe, expect, it } from "vitest";
import { biggestLaughs, laughWindow, keepOnly, fitWindow, timeAfterCuts, type LaughSpan, type Line } from "@/lib/chat/reelRanges";

describe("reelRanges", () => {
  it("biggestLaughs skips close ones and sorts by time", () => {
    const laughs: LaughSpan[] = [
      { start: 10, end: 12, score: 5 },
      { start: 15, end: 17, score: 10 },
      { start: 24, end: 26, score: 8 }
    ];
    expect(biggestLaughs(laughs, 2)).toEqual([
      { start: 15, end: 17, score: 10 },
      { start: 24, end: 26, score: 8 }
    ]);
  });

  it("laughWindow adjusts to cues", () => {
    const cues: Line[] = [{ start: 88, end: 90 }];
    expect(laughWindow({ start: 95, end: 98, score: 1 }, cues, 100)).toEqual({ from: 88, to: 99 });
  });

  it("keepOnly returns cuts", () => {
    expect(keepOnly([{ from: 2, to: 5 }, { from: 6, to: 8 }], 10)).toEqual([
      { from: 0, to: 2 },
      { from: 5, to: 6 },
      { from: 8, to: 10 }
    ]);
  });

  it("fitWindow returns null if total fits", () => {
    expect(fitWindow(10, 20, [], [], null)).toBeNull();
  });

  it("timeAfterCuts returns null inside cut", () => {
    expect(timeAfterCuts(5, [{ from: 4, to: 6 }])).toBeNull();
  });

  it("fitWindow clamps start to ensure full duration near end", () => {
    expect(fitWindow(60, 30, [{ start: 56, end: 58, score: 1 }], [], null)).toEqual({ from: 30, to: 60 });
  });
});
