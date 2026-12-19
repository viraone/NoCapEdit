import { describe, it, expect } from "vitest";
import { mapBars, barOwner, dragEdge } from "@/lib/coach/videoMap";
import type { Span } from "@/lib/coach/editPiece";

describe("mapBars", () => {
  it("returns count zeros for empty levels", () => {
    expect(mapBars([], 3)).toEqual([0, 0, 0]);
  });

  it("returns count zeros for all-zero levels", () => {
    expect(mapBars([0, 0, 0], 2)).toEqual([0, 0]);
  });

  it("maps levels to buckets", () => {
    const levels = [1, 2, 3, 4];
    const result = mapBars(levels, 2);
    expect(result).toEqual([0.5, 1]);
  });

  it("handles uneven buckets", () => {
    const levels = [1, 2, 3, 4, 5];
    const result = mapBars(levels, 2);
    expect(result).toEqual([0.4, 1]);
  });
});

describe("barOwner", () => {
  const spans: Span[] = [
    { start: 0, end: 10 },
    { start: 10, end: 20, cuts: [{ start: 12, end: 15 }] },
  ];

  it("finds span containing middle", () => {
    const res = barOwner(spans, 2, 8);
    expect(res).toEqual({ index: 0, cut: false });
  });

  it("detects cut", () => {
    const res = barOwner(spans, 11, 16);
    expect(res).toEqual({ index: 1, cut: true });
  });

  it("returns null if no span contains middle", () => {
    const res = barOwner(spans, 20, 25);
    expect(res).toBeNull();
  });
});

describe("dragEdge", () => {
  const gaps: { start: number; end: number }[] = [];

  it("drags start edge", () => {
    const spans: Span[] = [
      { start: 5, end: 10 },
      { start: 15, end: 20 },
    ];
    const result = dragEdge(spans, 0, "start", 6, 30, gaps);
    expect(result[0].start).toBe(6);
    expect(result[0].end).toBe(10);
    expect(result[1].start).toBe(15);
  });

  it("drags end edge", () => {
    const spans: Span[] = [
      { start: 5, end: 10 },
      { start: 15, end: 20 },
    ];
    const result = dragEdge(spans, 0, "end", 12, 30, gaps);
    expect(result[0].start).toBe(5);
    expect(result[0].end).toBe(12);
  });

  it("clips cuts", () => {
    const spans: Span[] = [
      { start: 0, end: 10, cuts: [{ start: 2, end: 8 }] },
    ];
    const result = dragEdge(spans, 0, "end", 5, 30, gaps);
    expect(result[0].end).toBe(5);
    expect(result[0].cuts).toEqual([{ start: 2, end: 5 }]);
  });

  it("removes empty cuts", () => {
    const spans: Span[] = [
      { start: 0, end: 10, cuts: [{ start: 2, end: 8 }] },
    ];
    const result = dragEdge(spans, 0, "start", 9, 30, gaps);
    expect(result[0].start).toBe(9);
    expect(result[0].cuts).toBeUndefined();
  });
});
