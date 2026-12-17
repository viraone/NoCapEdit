import { describe, it, expect } from "vitest";
import type { Clip } from "@/lib/models/project";
import { sourceUsage } from "@/lib/edit/sourceUsage";

function clip(id: string, assetId: string, inPoint: number, outPoint: number): Clip {
  return {
    id,
    assetId,
    name: id,
    duration: 100,
    width: 1080,
    height: 1920,
    hasAudio: true,
    inPoint,
    outPoint,
    speed: 1,
    preservePitch: true,
    zoom: 1,
    pan: { x: 0, y: 0 },
    volume: 1,
    background: "#000",
    transition: { type: "none", duration: 0 },
  };
}

describe("sourceUsage", () => {
  it("computes used, unused and usedSeconds for disjoint ranges", () => {
    const clips = [clip("c1", "a", 10, 20), clip("c2", "a", 40, 50)];
    const r = sourceUsage(clips, "a");
    expect(r.length).toBe(100);
    expect(r.used).toEqual([
      { start: 10, end: 20 },
      { start: 40, end: 50 },
    ]);
    expect(r.unused).toEqual([
      { start: 0, end: 10 },
      { start: 20, end: 40 },
      { start: 50, end: 100 },
    ]);
    expect(r.usedSeconds).toBe(20);
  });

  it("merges overlapping and touching ranges", () => {
    const overlapping = sourceUsage([clip("c1", "a", 10, 30), clip("c2", "a", 20, 40)], "a");
    expect(overlapping.used).toEqual([{ start: 10, end: 40 }]);

    const touching = sourceUsage([clip("c1", "a", 10, 20), clip("c2", "a", 20, 30)], "a");
    expect(touching.used).toEqual([{ start: 10, end: 30 }]);
  });

  it("omits gaps shorter than minGap from unused but keeps them out of used", () => {
    // 20-23 is a 3s gap, shorter than the default minGap of 5.
    const clips = [clip("c1", "a", 10, 20), clip("c2", "a", 23, 40)];
    const r = sourceUsage(clips, "a");
    expect(r.used).toEqual([
      { start: 10, end: 20 },
      { start: 23, end: 40 },
    ]);
    expect(r.unused).toEqual([
      { start: 0, end: 10 },
      { start: 40, end: 100 },
    ]);

    const r2 = sourceUsage(clips, "a", 2);
    expect(r2.unused).toEqual([
      { start: 0, end: 10 },
      { start: 20, end: 23 },
      { start: 40, end: 100 },
    ]);
  });

  it("ignores clips of other assets", () => {
    const clips = [clip("c1", "a", 10, 20), clip("c2", "b", 30, 40)];
    const r = sourceUsage(clips, "a");
    expect(r.used).toEqual([{ start: 10, end: 20 }]);
    expect(r.usedSeconds).toBe(10);
  });

  it("returns empty result for an unknown asset", () => {
    const clips = [clip("c1", "a", 10, 20)];
    const r = sourceUsage(clips, "z");
    expect(r.length).toBe(0);
    expect(r.used).toEqual([]);
    expect(r.unused).toEqual([]);
    expect(r.usedSeconds).toBe(0);
  });

  it("ignores clips with outPoint <= inPoint", () => {
    const clips = [clip("c1", "a", 20, 10), clip("c2", "a", 30, 30)];
    const r = sourceUsage(clips, "a");
    expect(r.length).toBe(100);
    expect(r.used).toEqual([]);
    expect(r.usedSeconds).toBe(0);
  });
});
