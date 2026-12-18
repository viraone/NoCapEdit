import { describe, expect, it } from "vitest";
import { createClip } from "@/lib/models/project";
import type { Clip, UpperClip } from "@/lib/models/project";
import { projectDuration } from "@/lib/models/timeline";

const clip = (inPoint: number, outPoint: number, speed: number): Clip => ({
  ...createClip({ assetId: "a", name: "u", duration: outPoint, width: 1920, height: 1080, hasAudio: true }),
  inPoint,
  outPoint,
  speed,
});

describe("projectDuration", () => {
  it("returns the end of the last main clip when no upper is given", () => {
    expect(projectDuration([clip(0, 10, 1)])).toBe(10);
  });

  it("returns the end of the last main clip when upper is null", () => {
    expect(projectDuration([clip(0, 10, 1)], null)).toBe(10);
  });

  it("returns the upper end when it is longer than the main", () => {
    const upper: UpperClip = { clip: clip(0, 53, 1), start: 0 };
    expect(projectDuration([clip(0, 10, 1)], upper)).toBe(53);
  });

  it("returns the main end when the main is longer than the upper", () => {
    const upper: UpperClip = { clip: clip(0, 5, 1), start: 0 };
    expect(projectDuration([clip(0, 10, 1)], upper)).toBe(10);
  });

  it("adds the upper start to its length", () => {
    const upper: UpperClip = { clip: clip(0, 8, 1), start: 4 };
    expect(projectDuration([clip(0, 10, 1)], upper)).toBe(12);
  });

  it("returns the upper end when there are no main clips", () => {
    const upper: UpperClip = { clip: clip(0, 6, 1), start: 0 };
    expect(projectDuration([], upper)).toBe(6);
  });

  it("returns 0 when there are no clips and no upper", () => {
    expect(projectDuration([])).toBe(0);
  });

  it("returns the largest end among multiple upper pieces", () => {
    const uppers: UpperClip[] = [
      { clip: clip(0, 5, 1), start: 0 },
      { clip: clip(0, 4, 1), start: 8 },
    ];
    expect(projectDuration([clip(0, 10, 1)], uppers)).toBe(12);
  });

  it("returns the main end when the upper array is empty", () => {
    expect(projectDuration([clip(0, 10, 1)], [])).toBe(10);
  });

  it("returns the main end when all upper pieces end before the main", () => {
    const uppers: UpperClip[] = [
      { clip: clip(0, 3, 1), start: 0 },
      { clip: clip(0, 2, 1), start: 5 },
    ];
    expect(projectDuration([clip(0, 10, 1)], uppers)).toBe(10);
  });
});
