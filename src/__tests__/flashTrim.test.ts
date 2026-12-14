import { describe, it, expect } from "vitest";
import { edgeWindows, changesIn, trimParts, EDGE, RATE } from "@/lib/coach/flashTrim";

describe("edgeWindows", () => {
  it("two parts give four windows with the last tail sample at end - 0.002", () => {
    const parts = [
      { start: 0, end: 1 },
      { start: 2, end: 3 },
    ];
    const windows = edgeWindows(parts);
    expect(windows.length).toBe(4);

    const tail0 = windows.find(w => w.index === 0 && w.side === "tail");
    expect(tail0).toBeDefined();
    const lastSample = tail0!.times[tail0!.times.length - 1];
    expect(lastSample).toBeCloseTo(1 - 0.002, 6);

    const tail1 = windows.find(w => w.index === 1 && w.side === "tail");
    expect(tail1).toBeDefined();
    const lastSample1 = tail1!.times[tail1!.times.length - 1];
    expect(lastSample1).toBeCloseTo(3 - 0.002, 6);
  });

  it("parts 0.01 s apart give no windows at the shared join", () => {
    const parts = [
      { start: 0, end: 1 },
      { start: 1.01, end: 2.01 },
    ];
    const windows = edgeWindows(parts);
    // Part 0 tail should be missing because next part starts 0.01s after end
    const tail0 = windows.find(w => w.index === 0 && w.side === "tail");
    expect(tail0).toBeUndefined();
    // Part 1 head should be missing because prev part ends 0.01s before start
    const head1 = windows.find(w => w.index === 1 && w.side === "head");
    expect(head1).toBeUndefined();
  });
});

describe("changesIn", () => {
  it("finds one spike among small values", () => {
    const diffs = [0.01, 0.02, 0.01, 0.5, 0.01, 0.02, 0.01];
    const result = changesIn(diffs);
    expect(result).toEqual([3]);
  });

  it("returns nothing for steady movement of 0.2 everywhere", () => {
    const diffs = Array(10).fill(0.2);
    const result = changesIn(diffs);
    expect(result).toEqual([]);
  });
});

describe("trimParts", () => {
  it("moves a tail end back to times[firstChange] and a head start to times[lastChange + 1], and counts them", () => {
    const parts = [
      { start: 0, end: 1 },
      { start: 2, end: 3 },
    ];

    const N = Math.round(EDGE * RATE); // 12
    const headTimes: number[] = [];
    const headFrom = 2 + 0.001;
    for (let i = 0; i < N; i++) {
      headTimes.push(headFrom + i / RATE);
    }

    const tailTimes: number[] = [];
    const tailFrom = 1 - 0.002 - (N - 1) / RATE;
    for (let i = 0; i < N; i++) {
      tailTimes.push(tailFrom + i / RATE);
    }

    const found = [
      { index: 0, side: "tail" as const, times: tailTimes, changes: [2] },
      { index: 1, side: "head" as const, times: headTimes, changes: [3] },
    ];

    const result = trimParts(parts, found);
    expect(result.count).toBe(2);
    expect(result.parts[0].end).toBeCloseTo(tailTimes[2], 6);
    expect(result.parts[1].start).toBeCloseTo(headTimes[4], 6);
  });

  it("does not change input parts", () => {
    const parts = [
      { start: 0, end: 1 },
    ];
    const original = { ...parts[0] };
    const N = Math.round(EDGE * RATE);
    const tailTimes: number[] = [];
    const tailFrom = 1 - 0.002 - (N - 1) / RATE;
    for (let i = 0; i < N; i++) {
      tailTimes.push(tailFrom + i / RATE);
    }
    trimParts(parts, [{ index: 0, side: "tail", times: tailTimes, changes: [0] }]);
    expect(parts[0].start).toBe(original.start);
    expect(parts[0].end).toBe(original.end);
  });

  it("leaves a part as it was if it would become shorter than 0.5 s", () => {
    const parts = [
      { start: 0, end: 0.6 },
    ];
    const N = Math.round(EDGE * RATE);
    const tailTimes: number[] = [];
    const tailFrom = 0.6 - 0.002 - (N - 1) / RATE;
    for (let i = 0; i < N; i++) {
      tailTimes.push(tailFrom + i / RATE);
    }
    // firstChange at index 0 means newEnd = tailTimes[0] which is close to 0.6 - 0.002 - 11/60 ≈ 0.415
    // 0.415 - 0 = 0.415 < 0.5, so it should not be trimmed
    const result = trimParts(parts, [{ index: 0, side: "tail", times: tailTimes, changes: [0] }]);
    expect(result.count).toBe(0);
    expect(result.parts[0].end).toBeCloseTo(0.6, 6);
  });
});
