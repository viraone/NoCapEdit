import { describe, it, expect } from "vitest";
import { coverage, covers, cropAround, soundClip, sameCrop, mergeShots, absorbShort } from "@/lib/multiclip/shotRules";
import type { Performer } from "@/lib/multiclip/pictureReport";

describe("coverage", () => {
  it("returns the master-clock range", () => {
    const r = coverage("a", { a: 10 }, { a: 100 });
    expect(r).toEqual({ start: 10, end: 110 });
  });

  it("returns null for a missing id", () => {
    expect(coverage("zz", { a: 10 }, { a: 100 })).toBeNull();
  });

  it("returns null for zero duration", () => {
    expect(coverage("a", { a: 10 }, { a: 0 })).toBeNull();
  });
});

describe("covers", () => {
  const range = { start: 10, end: 110 };

  it("true when fully inside", () => {
    expect(covers(range, 20, 100)).toBe(true);
  });

  it("false when start is before range", () => {
    expect(covers(range, 5, 100)).toBe(false);
  });

  it("false when range is null", () => {
    expect(covers(null, 0, 1)).toBe(false);
  });

  it("true when exactly matching", () => {
    expect(covers(range, 10, 110)).toBe(true);
  });
});

describe("cropAround", () => {
  const p: Performer = { x: 0.5, top: 0.2, height: 0.6, wholeBody: true, frame: 0 };

  it("centers on the performer at zoom 2", () => {
    const c = cropAround(p, 2);
    expect(c.x).toBeCloseTo(0.25);
    expect(c.y).toBeCloseTo(0.19);
    expect(c.w).toBeCloseTo(0.5);
    expect(c.h).toBeCloseTo(0.5);
  });

  it("clamps x when near the right edge", () => {
    const c = cropAround({ ...p, x: 0.95 }, 2);
    expect(c.x).toBeCloseTo(0.5);
  });

  it("clamps y when near the bottom edge", () => {
    const c = cropAround({ x: 0.5, top: 0.9, height: 0.3, wholeBody: true, frame: 0 }, 2);
    expect(c.y).toBeCloseTo(0.5);
  });

  it("zoom below 1 yields the full frame", () => {
    const c = cropAround(p, 0.5);
    expect(c).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});

describe("soundClip", () => {
  it("picks the longest clip", () => {
    expect(soundClip(["a", "b"], { a: 0, b: 0 }, { a: 100, b: 300 })).toBe("b");
  });

  it("keeps the earlier one on a tie", () => {
    expect(soundClip(["a", "b"], { a: 0, b: 0 }, { a: 100, b: 100 })).toBe("a");
  });

  it("skips missing ids", () => {
    expect(soundClip(["x", "a"], { a: 0 }, { a: 100 })).toBe("a");
  });

  it("returns null for an empty list", () => {
    expect(soundClip([], {}, {})).toBeNull();
  });
});

describe("sameCrop", () => {
  it("returns true for two nulls", () => {
    expect(sameCrop(null, null)).toBe(true);
  });

  it("returns false when one is null", () => {
    expect(sameCrop(null, { x: 0, y: 0, w: 1, h: 1 })).toBe(false);
  });

  it("returns true for equal crops", () => {
    expect(sameCrop({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, { x: 0.1, y: 0.2, w: 0.3, h: 0.4 })).toBe(true);
  });

  it("returns false for crops differing by 0.1 in x", () => {
    expect(sameCrop({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, { x: 0.2, y: 0.2, w: 0.3, h: 0.4 })).toBe(false);
  });
});

describe("mergeShots", () => {
  it("merges adjacent shots with same clipId and job", () => {
    const shots = [
      { start: 0, end: 10, clipId: "a", job: "main" as const, crop: null },
      { start: 10, end: 20, clipId: "a", job: "main" as const, crop: null },
    ];
    const result = mergeShots(shots);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ start: 0, end: 20, clipId: "a", job: "main", crop: null });
  });

  it("does not merge shots with different clipIds", () => {
    const shots = [
      { start: 0, end: 10, clipId: "a", job: "main" as const, crop: null },
      { start: 10, end: 20, clipId: "b", job: "main" as const, crop: null },
    ];
    const result = mergeShots(shots);
    expect(result).toHaveLength(2);
  });

  it("drops shots shorter than 0.01", () => {
    const shots = [
      { start: 10, end: 10.005, clipId: "a", job: "main" as const, crop: null },
    ];
    const result = mergeShots(shots);
    expect(result).toHaveLength(0);
  });

  it("does not merge shots with different crops", () => {
    const shots = [
      { start: 0, end: 10, clipId: "a", job: "main" as const, crop: { x: 0.25, y: 0.2, w: 0.5, h: 0.5 } },
      { start: 10, end: 20, clipId: "a", job: "main" as const, crop: null },
    ];
    const result = mergeShots(shots);
    expect(result).toHaveLength(2);
  });

  it("sets uncovered to true when merging a shot with uncovered: true", () => {
    const shots = [
      { start: 0, end: 10, clipId: "a", job: "main" as const, crop: null, uncovered: true },
      { start: 10, end: 20, clipId: "a", job: "main" as const, crop: null },
    ];
    const result = mergeShots(shots);
    expect(result).toHaveLength(1);
    expect(result[0].uncovered).toBe(true);
  });

  it("does not mutate the input array or objects", () => {
    const shots = [
      { start: 0, end: 10, clipId: "a", job: "main" as const, crop: null },
      { start: 10, end: 20, clipId: "a", job: "main" as const, crop: null },
    ];
    mergeShots(shots);
    expect(shots).toHaveLength(2);
    expect(shots[0].end).toBe(10);
  });
});

describe("absorbShort", () => {
  it("absorbs a short shot into prev and merges", () => {
    const shots = [
      { start: 0, end: 30, clipId: "A", job: "main" as const, crop: null },
      { start: 30, end: 32, clipId: "B", job: "main" as const, crop: null },
      { start: 32, end: 60, clipId: "A", job: "main" as const, crop: null },
    ];
    const result = absorbShort(shots, 5, () => true);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ start: 0, end: 60, clipId: "A", job: "main", crop: null });
  });

  it("absorbs into prev when prev is allowed", () => {
    const shots = [
      { start: 0, end: 30, clipId: "A", job: "main" as const, crop: null },
      { start: 30, end: 32, clipId: "B", job: "main" as const, crop: null },
      { start: 32, end: 60, clipId: "A", job: "main" as const, crop: null },
    ];
    const result = absorbShort(shots, 5, (id) => id !== "B");
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ start: 0, end: 60, clipId: "A", job: "main", crop: null });
  });

  it("absorbs into next when only next is allowed", () => {
    const shots = [
      { start: 0, end: 30, clipId: "A", job: "main" as const, crop: null },
      { start: 30, end: 32, clipId: "B", job: "main" as const, crop: null },
      { start: 32, end: 60, clipId: "C", job: "main" as const, crop: null },
    ];
    const result = absorbShort(shots, 5, (id) => id === "C");
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ start: 0, end: 30, clipId: "A", job: "main", crop: null });
    expect(result[1]).toEqual({ start: 30, end: 60, clipId: "C", job: "main", crop: null });
  });

  it("leaves shots unchanged when canShow is false", () => {
    const shots = [
      { start: 0, end: 30, clipId: "A", job: "main" as const, crop: null },
      { start: 30, end: 32, clipId: "B", job: "main" as const, crop: null },
      { start: 32, end: 60, clipId: "C", job: "main" as const, crop: null },
    ];
    const result = absorbShort(shots, 5, () => false);
    expect(result).toHaveLength(3);
    expect(result[0].end).toBe(30);
    expect(result[1].end).toBe(32);
    expect(result[2].end).toBe(60);
  });

  it("never absorbs an uncovered short shot", () => {
    const shots = [
      { start: 0, end: 30, clipId: "A", job: "main" as const, crop: null },
      { start: 30, end: 32, clipId: "B", job: "main" as const, crop: null, uncovered: true },
      { start: 32, end: 60, clipId: "A", job: "main" as const, crop: null },
    ];
    const result = absorbShort(shots, 5, () => true);
    expect(result).toHaveLength(3);
  });

  it("leaves a single short shot as is", () => {
    const shots = [
      { start: 0, end: 3, clipId: "A", job: "main" as const, crop: null },
    ];
    const result = absorbShort(shots, 5, () => true);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ start: 0, end: 3, clipId: "A", job: "main", crop: null });
  });

  it("does not mutate the input array", () => {
    const shots = [
      { start: 0, end: 30, clipId: "A", job: "main" as const, crop: null },
      { start: 30, end: 32, clipId: "B", job: "main" as const, crop: null },
      { start: 32, end: 60, clipId: "A", job: "main" as const, crop: null },
    ];
    absorbShort(shots, 5, () => true);
    expect(shots).toHaveLength(3);
    expect(shots[1].end).toBe(32);
  });
});

