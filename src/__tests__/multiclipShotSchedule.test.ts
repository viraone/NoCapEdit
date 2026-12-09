import { describe, it, expect } from "vitest";
import { baseSchedule, overlayLaughs } from "@/lib/multiclip/shotSchedule";

describe("baseSchedule", () => {
  it("schedules main and cutaway slots for a 100s span with 1 cutaway", () => {
    const result = baseSchedule({ start: 0, end: 100 }, 30, 7, 1);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 37, slot: 0 },
      { start: 37, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 0 },
      { start: 74, end: 100, slot: -1 },
    ]);
  });

  it("cycles through multiple cutaway angles", () => {
    const result = baseSchedule({ start: 0, end: 100 }, 30, 7, 2);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 37, slot: 0 },
      { start: 37, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 1 },
      { start: 74, end: 100, slot: -1 },
    ]);
  });

  it("removes a short trailing cutaway and extends the previous slot", () => {
    const result = baseSchedule({ start: 0, end: 32 }, 30, 7, 1);
    expect(result).toEqual([{ start: 0, end: 32, slot: -1 }]);
  });

  it("removes a short trailing main slot and extends the cutaway", () => {
    const result = baseSchedule({ start: 0, end: 39 }, 30, 7, 1);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 39, slot: 0 },
    ]);
  });

  it("returns a single main slot when varietyCount is 0", () => {
    const result = baseSchedule({ start: 0, end: 100 }, 30, 7, 0);
    expect(result).toEqual([{ start: 0, end: 100, slot: -1 }]);
  });

  it("returns an empty array for an empty span", () => {
    const result = baseSchedule({ start: 0, end: 0 }, 30, 7, 1);
    expect(result).toEqual([]);
  });

  it("handles a span starting at a non-zero offset", () => {
    const result = baseSchedule({ start: 100, end: 160 }, 30, 7, 1);
    expect(result).toEqual([
      { start: 100, end: 130, slot: -1 },
      { start: 130, end: 137, slot: 0 },
      { start: 137, end: 160, slot: -1 },
    ]);
  });
});

describe("overlayLaughs", () => {
  const S = [
    { start: 0, end: 30, slot: -1 },
    { start: 30, end: 37, slot: 0 },
    { start: 37, end: 67, slot: -1 },
    { start: 67, end: 74, slot: 0 },
    { start: 74, end: 100, slot: -1 },
  ];

  it("overlays a laugh within a slot", () => {
    const result = overlayLaughs(S, [{ start: 40, end: 50 }]);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 37, slot: 0 },
      { start: 37, end: 40, slot: -1 },
      { start: 40, end: 50, slot: -2 },
      { start: 50, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 0 },
      { start: 74, end: 100, slot: -1 },
    ]);
  });

  it("ignores a laugh shorter than minSeconds", () => {
    const result = overlayLaughs(S, [{ start: 40, end: 43 }]);
    expect(result).toEqual(S);
  });

  it("handles a laugh crossing slot boundaries", () => {
    const result = overlayLaughs(S, [{ start: 25, end: 45 }]);
    expect(result).toEqual([
      { start: 0, end: 25, slot: -1 },
      { start: 25, end: 45, slot: -2 },
      { start: 45, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 0 },
      { start: 74, end: 100, slot: -1 },
    ]);
  });

  it("clamps a laugh extending beyond total end", () => {
    const result = overlayLaughs(S, [{ start: 90, end: 120 }]);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 37, slot: 0 },
      { start: 37, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 0 },
      { start: 74, end: 90, slot: -1 },
      { start: 90, end: 100, slot: -2 },
    ]);
  });

  it("ignores a clamped laugh that becomes too short", () => {
    const result = overlayLaughs(S, [{ start: 97, end: 130 }]);
    expect(result).toEqual(S);
  });

  it("merges overlapping laughs", () => {
    const result = overlayLaughs(S, [
      { start: 40, end: 48 },
      { start: 45, end: 52 },
    ]);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 37, slot: 0 },
      { start: 37, end: 40, slot: -1 },
      { start: 40, end: 52, slot: -2 },
      { start: 52, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 0 },
      { start: 74, end: 100, slot: -1 },
    ]);
  });

  it("returns empty array for empty slots", () => {
    const result = overlayLaughs([], [{ start: 10, end: 20 }]);
    expect(result).toEqual([]);
  });

  it("overlays a laugh exactly over a cutaway slot", () => {
    const result = overlayLaughs(S, [{ start: 30, end: 37 }]);
    expect(result).toEqual([
      { start: 0, end: 30, slot: -1 },
      { start: 30, end: 37, slot: -2 },
      { start: 37, end: 67, slot: -1 },
      { start: 67, end: 74, slot: 0 },
      { start: 74, end: 100, slot: -1 },
    ]);
  });
});
