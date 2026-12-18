import { describe, expect, it } from "vitest";
import { createClip } from "@/lib/models/project";
import type { Clip } from "@/lib/models/project";
import { makeUpper, upperActiveAt, upperLayout, upperLength, upperRange, upperSegmentSlice, upperSourceTime } from "@/lib/models/upper";

const clip = (inPoint: number, outPoint: number, speed: number): Clip => ({
  ...createClip({ assetId: "a", name: "u", duration: outPoint, width: 1920, height: 1080, hasAudio: true }),
  inPoint,
  outPoint,
  speed,
});

describe("upperLength", () => {
  it("divides the trimmed range by speed", () => {
    expect(upperLength(clip(0, 10, 1))).toBe(10);
    expect(upperLength(clip(0, 10, 2))).toBe(5);
    expect(upperLength(clip(2, 6, 1))).toBe(4);
  });

  it("is 0 for non-positive speed", () => {
    expect(upperLength(clip(0, 10, 0))).toBe(0);
  });
});

describe("makeUpper", () => {
  it("starts at 0", () => {
    const c = clip(0, 10, 1);
    expect(makeUpper(c)).toEqual({ clip: c, start: 0 });
  });
});

describe("upperRange", () => {
  it("clips to the project timeline", () => {
    expect(upperRange({ clip: clip(0, 10, 1), start: 0 }, 6)).toEqual({ start: 0, end: 6 });
    expect(upperRange({ clip: clip(0, 10, 1), start: 4 }, 6)).toEqual({ start: 4, end: 6 });
  });

  it("is null when outside the timeline or missing", () => {
    expect(upperRange({ clip: clip(0, 10, 1), start: 8 }, 6)).toBeNull();
    expect(upperRange(null, 6)).toBeNull();
    expect(upperRange(undefined, 6)).toBeNull();
  });

  it("clamps a negative start to 0", () => {
    expect(upperRange({ clip: clip(0, 10, 1), start: -2 }, 20)).toEqual({ start: 0, end: 8 });
  });
});

describe("upperActiveAt", () => {
  it("is true inside the range and false at the end", () => {
    const u = { clip: clip(0, 10, 1), start: 0 };
    expect(upperActiveAt(u, 20, 0)).toBe(true);
    expect(upperActiveAt(u, 20, 10)).toBe(false);
    expect(upperActiveAt(null, 20, 0)).toBe(false);
  });
});

describe("upperSourceTime", () => {
  it("maps project time to source time and clamps", () => {
    const u = { clip: clip(2, 10, 2), start: 1 };
    expect(upperSourceTime(u, 1)).toBe(2);
    expect(upperSourceTime(u, 3)).toBe(6);
    expect(upperSourceTime(u, 100)).toBe(10);
    expect(upperSourceTime(u, 0)).toBe(2);
  });
});

describe("upperLayout", () => {
  it("describes the upper clip as a layout", () => {
    const u = { clip: clip(0, 10, 2), start: 3 };
    const l = upperLayout(u);
    expect(l.start).toBe(3);
    expect(l.end).toBe(8);
    expect(l.duration).toBe(5);
    expect(l.index).toBe(-1);
  });
});

describe("upperSegmentSlice", () => {
  it("slices the head of a layer inside a segment", () => {
    const u = { clip: clip(0, 10, 1), start: 0 };
    const r = upperSegmentSlice(u, 20, 0, 6);
    expect(r).not.toBeNull();
    expect(r!.offset).toBe(0);
    expect(r!.clip.inPoint).toBe(0);
    expect(r!.clip.outPoint).toBe(6);
  });

  it("slices the tail of a layer inside a segment", () => {
    const u = { clip: clip(0, 10, 1), start: 0 };
    const r = upperSegmentSlice(u, 20, 6, 20);
    expect(r).not.toBeNull();
    expect(r!.offset).toBe(0);
    expect(r!.clip.inPoint).toBe(6);
    expect(r!.clip.outPoint).toBe(10);
  });

  it("offsets a layer that starts inside the segment", () => {
    const u = { clip: clip(0, 10, 1), start: 4 };
    const r = upperSegmentSlice(u, 20, 0, 6);
    expect(r).not.toBeNull();
    expect(r!.offset).toBe(4);
    expect(r!.clip.inPoint).toBe(0);
    expect(r!.clip.outPoint).toBe(2);
  });

  it("slices a layer that ends inside a later segment", () => {
    const u = { clip: clip(0, 10, 1), start: 4 };
    const r = upperSegmentSlice(u, 20, 10, 20);
    expect(r).not.toBeNull();
    expect(r!.offset).toBe(0);
    expect(r!.clip.inPoint).toBe(6);
    expect(r!.clip.outPoint).toBe(10);
  });

  it("is null when the layer is outside the project", () => {
    const u = { clip: clip(0, 10, 1), start: 8 };
    expect(upperSegmentSlice(u, 6, 0, 6)).toBeNull();
  });

  it("scales source time by speed", () => {
    const u = { clip: clip(0, 10, 2), start: 0 };
    const r1 = upperSegmentSlice(u, 20, 0, 2);
    expect(r1).not.toBeNull();
    expect(r1!.offset).toBe(0);
    expect(r1!.clip.inPoint).toBe(0);
    expect(r1!.clip.outPoint).toBe(4);
    const r2 = upperSegmentSlice(u, 20, 2, 5);
    expect(r2).not.toBeNull();
    expect(r2!.clip.inPoint).toBe(4);
    expect(r2!.clip.outPoint).toBe(10);
  });

  it("is null for a missing layer", () => {
    expect(upperSegmentSlice(null, 20, 0, 6)).toBeNull();
  });

  it("does not mutate the input clip", () => {
    const c = clip(0, 10, 1);
    const u = { clip: c, start: 0 };
    upperSegmentSlice(u, 20, 0, 6);
    expect(c.inPoint).toBe(0);
    expect(c.outPoint).toBe(10);
  });
});
