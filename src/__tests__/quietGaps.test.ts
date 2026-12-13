import { describe, it, expect } from "vitest";
import { quietGaps, snapToGap } from "@/lib/coach/quietGaps";

describe("quietGaps", () => {
  const perSecond = 50;
  const n = 500;

  it("detects a single gap for samples 200..219 set to 10", () => {
    const levels = new Array(n).fill(100);
    for (let i = 200; i <= 219; i++) {
      levels[i] = 10;
    }
    const gaps = quietGaps(levels, perSecond, 0);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].start).toBeCloseTo(4.0, 0);
    expect(gaps[0].end).toBeCloseTo(4.4, 0);
  });

  it("returns no gaps when all samples are 100", () => {
    const levels = new Array(n).fill(100);
    const gaps = quietGaps(levels, perSecond, 0);
    expect(gaps).toHaveLength(0);
  });

  it("returns no gaps when only samples 200..202 are set to 10", () => {
    const levels = new Array(n).fill(100);
    for (let i = 200; i <= 202; i++) {
      levels[i] = 10;
    }
    const gaps = quietGaps(levels, perSecond, 0);
    expect(gaps).toHaveLength(0);
  });

  it("shifts times by offset", () => {
    const levels = new Array(n).fill(100);
    for (let i = 200; i <= 219; i++) {
      levels[i] = 10;
    }
    const gaps = quietGaps(levels, perSecond, 5);
    expect(gaps).toHaveLength(1);
    expect(gaps[0].start).toBeCloseTo(9.0, 0);
    expect(gaps[0].end).toBeCloseTo(9.4, 0);
  });
});

describe("snapToGap", () => {
  it("snaps to the middle of the nearest gap if within range", () => {
    const gaps = [{ start: 1, end: 3 }];
    expect(snapToGap(1.8, gaps, 1)).toBeCloseTo(2, 10);
  });

  it("returns t unchanged when too far from any gap", () => {
    const gaps = [{ start: 1, end: 3 }];
    expect(snapToGap(10, gaps, 1)).toBe(10);
  });
});
