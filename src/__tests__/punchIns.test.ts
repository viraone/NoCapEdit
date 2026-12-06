import { describe, expect, it } from "vitest";
import {
  planPunchIns,
  tightZoom,
  splitForPunchIns,
  PUNCH_MAX,
  type Range,
} from "@/lib/edit/punchIns";

describe("planPunchIns", () => {
  it("returns a single candidate clamped to the lead/tail", () => {
    expect(planPunchIns([{ start: 10, end: 12, score: 0.9 }], 40)).toEqual([{ start: 8, end: 11 }]);
  });

  it("drops a laugh too close to the start", () => {
    expect(planPunchIns([{ start: 1, end: 2, score: 0.9 }], 40)).toEqual([]);
  });

  it("clamps the end by the end margin", () => {
    expect(planPunchIns([{ start: 38.5, end: 39.5, score: 0.9 }], 40)).toEqual([{ start: 36.5, end: 39 }]);
  });

  it("picks by score and enforces spacing", () => {
    const laughs = [
      { start: 10, end: 12, score: 0.5 },
      { start: 12, end: 14, score: 0.9 },
      { start: 30, end: 32, score: 0.7 },
    ];
    expect(planPunchIns(laughs, 40)).toEqual([
      { start: 10, end: 13 },
      { start: 28, end: 31 },
    ]);
  });

  it("keeps only the best PUNCH_MAX, returned in time order", () => {
    const laughs = [
      { start: 10, end: 12, score: 0.1 },
      { start: 20, end: 22, score: 0.2 },
      { start: 30, end: 32, score: 0.3 },
      { start: 40, end: 42, score: 0.4 },
      { start: 50, end: 52, score: 0.5 },
    ];
    const result = planPunchIns(laughs, 60);
    expect(result).toHaveLength(PUNCH_MAX);
    expect(result).toEqual([
      { start: 28, end: 31 },
      { start: 38, end: 41 },
      { start: 48, end: 51 },
    ]);
  });

  it("returns [] for no laughs", () => {
    expect(planPunchIns([], 40)).toEqual([]);
  });
});

describe("tightZoom", () => {
  it("returns base * factor when there is room", () => {
    expect(tightZoom(1, { width: 3840, height: 2160 }, { width: 1080, height: 1920 })).toBeCloseTo(1.3, 2);
  });

  it("returns null when the sharpness cap leaves no room", () => {
    expect(tightZoom(1.41, { width: 1920, height: 1080 }, { width: 1080, height: 1920 })).toBeNull();
  });

  it("returns null when base is already beyond the cap", () => {
    expect(tightZoom(3.2, { width: 3840, height: 2160 }, { width: 1080, height: 1920 })).toBeNull();
  });

  it("returns the capped zoom when within limits", () => {
    expect(tightZoom(1.8, { width: 3840, height: 2160 }, { width: 1080, height: 1920 })).toBeCloseTo(2.34, 2);
  });
});

describe("splitForPunchIns", () => {
  it("splits into alternating base/tight pieces covering the same media", () => {
    let n = 0;
    const makeId = () => `p${++n}`;
    const clip = { id: "c", inPoint: 4.6, outPoint: 40.6, speed: 1, zoom: 1.2, reframe: { keyframes: [] } };
    const ranges: Range[] = [
      { start: 10, end: 13 },
      { start: 28, end: 31 },
    ];
    const pieces = splitForPunchIns(clip, ranges, 1.56, makeId);
    expect(pieces).toHaveLength(5);
    expect(pieces.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4", "p5"]);
    expect(pieces.map((p) => p.zoom)).toEqual([1.2, 1.56, 1.2, 1.56, 1.2]);
    expect(pieces[0].inPoint).toBeCloseTo(4.6, 2);
    expect(pieces[0].outPoint).toBeCloseTo(14.6, 2);
    expect(pieces[1].inPoint).toBeCloseTo(14.6, 2);
    expect(pieces[1].outPoint).toBeCloseTo(17.6, 2);
    expect(pieces[2].inPoint).toBeCloseTo(17.6, 2);
    expect(pieces[2].outPoint).toBeCloseTo(32.6, 2);
    expect(pieces[3].inPoint).toBeCloseTo(32.6, 2);
    expect(pieces[3].outPoint).toBeCloseTo(35.6, 2);
    expect(pieces[4].inPoint).toBeCloseTo(35.6, 2);
    expect(pieces[4].outPoint).toBeCloseTo(40.6, 2);
    for (let i = 0; i < pieces.length - 1; i++) {
      expect(pieces[i].outPoint).toBeCloseTo(pieces[i + 1].inPoint, 6);
    }
    expect(pieces[0].reframe).toBe(clip.reframe);
  });

  it("maps reel time to media time with speed", () => {
    const makeId = () => "x";
    const clip = { id: "c", inPoint: 0, outPoint: 40, speed: 2, zoom: 1 };
    const pieces = splitForPunchIns(clip, [{ start: 5, end: 8 }], 1.5, makeId);
    expect(pieces).toHaveLength(3);
    expect(pieces[1].inPoint).toBeCloseTo(10, 6);
    expect(pieces[1].outPoint).toBeCloseTo(16, 6);
  });

  it("returns the same clip object when ranges are empty", () => {
    const clip = { id: "c", inPoint: 0, outPoint: 40, speed: 1, zoom: 1 };
    const result = splitForPunchIns(clip, [], 1.5, () => "x");
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(clip);
  });

  it("clamps a range beyond the end and ignores an empty one", () => {
    let n = 0;
    const makeId = () => `p${++n}`;
    const clip = { id: "c", inPoint: 0, outPoint: 20, speed: 1, zoom: 1 };
    const pieces = splitForPunchIns(clip, [{ start: 15, end: 30 }, { start: 5, end: 5 }], 1.5, makeId);
    expect(pieces).toHaveLength(2);
    expect(pieces[0].outPoint).toBeCloseTo(15, 6);
    expect(pieces[1].inPoint).toBeCloseTo(15, 6);
    expect(pieces[1].outPoint).toBeCloseTo(20, 6);
  });
});
