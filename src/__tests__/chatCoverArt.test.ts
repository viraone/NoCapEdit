import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { COVER_SPOT_Y, coverLayout, coverProject, coverTimes, wrapTitle } from "@/lib/coach/coverArt";

describe("coverTimes", () => {
  it("returns empty array for invalid input", () => {
    expect(coverTimes(0)).toEqual([]);
    expect(coverTimes(-1)).toEqual([]);
    expect(coverTimes(NaN)).toEqual([]);
    expect(coverTimes(Infinity)).toEqual([]);
  });

  it("calculates times for duration 18", () => {
    expect(coverTimes(18)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17]);
  });

  it("calculates times for duration 2", () => {
    expect(coverTimes(2)).toEqual([0.25, 0.75, 1.25, 1.75]);
  });

  it("calculates times for duration 1", () => {
    expect(coverTimes(1)).toEqual([0.25, 0.75]);
  });

  it("calculates times for duration 0.4", () => {
    expect(coverTimes(0.4)).toEqual([0.2]);
  });
});

describe("wrapTitle", () => {
  const measure = (s: string) => s.length * 10;

  it("wraps words within maxLines", () => {
    expect(wrapTitle("a b c d e", measure, 10, 2)).toEqual(["a", "b c d e"]);
  });

  it("handles single long words", () => {
    expect(wrapTitle("verylongword short", measure, 50)).toEqual(["verylongword", "short"]);
  });

  it("returns empty array for empty text", () => {
    expect(wrapTitle("", measure, 100)).toEqual([]);
    expect(wrapTitle("   ", measure, 100)).toEqual([]);
  });

  it("collapses spaces and trims", () => {
    expect(wrapTitle("  a   b  ", measure, 100)).toEqual(["a b"]);
  });
});

describe("coverLayout", () => {
  const measureAt = (s: string, size: number) => s.length * size * 0.6;
  const canvasWidth = 1000;

  it("returns empty for empty title", () => {
    expect(coverLayout("", measureAt, canvasWidth)).toEqual({ lines: [], fontSize: 0 });
    expect(coverLayout("   ", measureAt, canvasWidth)).toEqual({ lines: [], fontSize: 0 });
  });

  it("keeps short titles on one line at max size", () => {
    const result = coverLayout("hi", measureAt, canvasWidth);
    expect(result.lines).toEqual(["HI"]);
    expect(result.fontSize).toBeCloseTo(190);
  });

  it("splits into two lines when needed", () => {
    const result = coverLayout("same shirt", measureAt, canvasWidth);
    expect(result.lines).toEqual(["SAME", "SHIRT"]);
    expect(result.fontSize).toBeCloseTo(190);
  });

  it("shrinks a single very long word to fit", () => {
    const result = coverLayout("supercalifragilisticexpialidocious", measureAt, canvasWidth);
    expect(result.lines).toEqual(["SUPERCALIFRAGILISTICEXPIALIDOCIOUS"]);
    expect(result.fontSize).toBeLessThan(190);
    expect(measureAt(result.lines[0], result.fontSize)).toBeLessThanOrEqual(canvasWidth * 0.86);
  });
});

describe("COVER_SPOT_Y", () => {
  it("has expected values", () => {
    expect(COVER_SPOT_Y.top).toBe(0.25);
    expect(COVER_SPOT_Y.middle).toBe(0.5);
    expect(COVER_SPOT_Y.low).toBe(0.68);
  });
});

describe("coverProject", () => {
  it("hides captions and removes text overlays, keeping others, without mutating original", () => {
    const original = {
      captions: { visible: true },
      overlays: [
        { kind: "text", id: "t1" },
        { kind: "watermark", id: "w1" },
      ],
    } as unknown as VideoProject;

    const result = coverProject(original);

    expect(result.captions.visible).toBe(false);
    expect(result.overlays).toHaveLength(1);
    expect(result.overlays[0].kind).toBe("watermark");

    // Original untouched
    expect(original.captions.visible).toBe(true);
    expect(original.overlays).toHaveLength(2);
  });
});
