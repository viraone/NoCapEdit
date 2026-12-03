import { describe, expect, it } from "vitest";
import { coverTimes, wrapTitle } from "@/lib/coach/coverArt";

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
