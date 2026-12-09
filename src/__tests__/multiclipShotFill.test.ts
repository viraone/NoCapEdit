import { describe, it, expect } from "vitest";
import { fillRange, type Candidate } from "@/lib/multiclip/shotFill";
import type { Crop, Range } from "@/lib/multiclip/shotRules";
import type { PictureJob } from "@/lib/multiclip/pictureReport";

function makeCandidate(
  clipId: string,
  cover: Range | null,
  job: PictureJob = "main",
  crop: Crop | null = null
): Candidate {
  return { clipId, job, crop, cover };
}

describe("fillRange", () => {
  it("fills a range with a single candidate covering the whole span", () => {
    const candidates = [makeCandidate("A", { start: 0, end: 100 })];
    const result = fillRange({ start: 10, end: 60 }, candidates);
    expect(result).toEqual([
      { start: 10, end: 60, clipId: "A", job: "main", crop: null },
    ]);
  });

  it("switches from preferred angle to fallback when preferred runs out", () => {
    const candidates = [
      makeCandidate("A", { start: 0, end: 50 }),
      makeCandidate("B", { start: 0, end: 200 }),
    ];
    const result = fillRange({ start: 20, end: 80 }, candidates);
    expect(result).toEqual([
      { start: 20, end: 50, clipId: "A", job: "main", crop: null },
      { start: 50, end: 80, clipId: "B", job: "main", crop: null },
    ]);
  });

  it("switches to preferred angle as soon as it has footage", () => {
    const candidates = [
      makeCandidate("A", { start: 60, end: 100 }),
      makeCandidate("B", { start: 0, end: 200 }),
    ];
    const result = fillRange({ start: 20, end: 80 }, candidates);
    expect(result).toEqual([
      { start: 20, end: 60, clipId: "B", job: "main", crop: null },
      { start: 60, end: 80, clipId: "A", job: "main", crop: null },
    ]);
  });

  it("handles gaps with uncovered shots using the first candidate", () => {
    const candidates = [
      makeCandidate("A", { start: 0, end: 30 }),
      makeCandidate("B", { start: 50, end: 100 }),
    ];
    const result = fillRange({ start: 0, end: 100 }, candidates);
    expect(result).toEqual([
      { start: 0, end: 30, clipId: "A", job: "main", crop: null },
      { start: 30, end: 50, clipId: "A", job: "main", crop: null, uncovered: true },
      { start: 50, end: 100, clipId: "B", job: "main", crop: null },
    ]);
  });

  it("returns an uncovered shot when no candidate has coverage", () => {
    const candidates = [makeCandidate("A", null)];
    const result = fillRange({ start: 0, end: 10 }, candidates);
    expect(result).toEqual([
      { start: 0, end: 10, clipId: "A", job: "main", crop: null, uncovered: true },
    ]);
  });

  it("returns an empty array for empty candidates", () => {
    const result = fillRange({ start: 0, end: 10 }, []);
    expect(result).toEqual([]);
  });

  it("handles partial coverage followed by uncovered tail", () => {
    const candidates = [makeCandidate("A", { start: 0, end: 40 })];
    const result = fillRange({ start: 0, end: 100 }, candidates);
    expect(result).toEqual([
      { start: 0, end: 40, clipId: "A", job: "main", crop: null },
      { start: 40, end: 100, clipId: "A", job: "main", crop: null, uncovered: true },
    ]);
  });

  it("carries job and crop from the candidate", () => {
    const crop: Crop = { x: 0.25, y: 0.2, w: 0.5, h: 0.5 };
    const candidates = [makeCandidate("B", { start: 0, end: 100 }, "crop", crop)];
    const result = fillRange({ start: 0, end: 10 }, candidates);
    expect(result).toEqual([
      { start: 0, end: 10, clipId: "B", job: "crop", crop },
    ]);
  });

  it("does not include uncovered key unless it is true", () => {
    const candidates = [makeCandidate("A", { start: 0, end: 100 })];
    const result = fillRange({ start: 0, end: 10 }, candidates);
    expect(result[0]).not.toHaveProperty("uncovered");
  });
});
