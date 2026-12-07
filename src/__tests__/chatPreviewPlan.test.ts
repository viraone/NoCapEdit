import { describe, expect, it } from "vitest";
import { previewPlan, skipTarget, playedSeconds } from "@/lib/chat/previewPlan";

describe("previewPlan", () => {
  it("returns null for empty cuts", () => {
    expect(previewPlan([], 60)).toBeNull();
  });

  it("one cut {from:10,to:11} on a 60s video gives start 8.5, end 12.5, skips [{10,11}]", () => {
    const plan = previewPlan([{ from: 10, to: 11 }], 60);
    expect(plan).not.toBeNull();
    expect(plan!.start).toBeCloseTo(8.5);
    expect(plan!.end).toBeCloseTo(12.5);
    expect(plan!.skips).toEqual([{ from: 10, to: 11 }]);
  });

  it("a cut at {from:0,to:1} gives start 0", () => {
    const plan = previewPlan([{ from: 0, to: 1 }], 60);
    expect(plan).not.toBeNull();
    expect(plan!.start).toBe(0);
  });

  it("a cut at the very end clips end to videoLength", () => {
    const plan = previewPlan([{ from: 59, to: 60 }], 60);
    expect(plan).not.toBeNull();
    expect(plan!.end).toBe(60);
  });

  it("many cuts spread over 100s with maxLength 20 give playedSeconds <= 20 and every skip inside the window", () => {
    const cuts = [];
    for (let i = 0; i < 50; i++) {
      cuts.push({ from: i * 2, to: i * 2 + 1 });
    }
    const plan = previewPlan(cuts, 100, 1.5, 1.5, 20);
    expect(plan).not.toBeNull();
    expect(playedSeconds(plan!)).toBeLessThanOrEqual(20);
    for (const s of plan!.skips) {
      expect(s.from).toBeGreaterThanOrEqual(plan!.start);
      expect(s.to).toBeLessThanOrEqual(plan!.end);
    }
  });
});

describe("skipTarget", () => {
  const skips = [{ from: 10, to: 11 }];

  it("returns the `to` inside a skip", () => {
    expect(skipTarget(10.5, skips)).toBe(11);
  });

  it("returns null at skip.to exactly", () => {
    expect(skipTarget(11, skips)).toBeNull();
  });

  it("returns null outside", () => {
    expect(skipTarget(9, skips)).toBeNull();
    expect(skipTarget(12, skips)).toBeNull();
  });
});

describe("playedSeconds", () => {
  it("example (start 8.5, end 12.5, one 1s skip -> 3)", () => {
    const plan = { start: 8.5, end: 12.5, skips: [{ from: 10, to: 11 }] };
    expect(playedSeconds(plan)).toBeCloseTo(3);
  });
});
