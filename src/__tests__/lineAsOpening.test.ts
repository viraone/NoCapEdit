import { describe, it, expect } from "vitest";
import { lineAsOpening } from "@/lib/coach/lineAsOpening";

describe("lineAsOpening", () => {
  it("handles basic case with cuts and same object check", () => {
    const A = { start: 38, end: 42, words: "A" };
    const B = { start: 52, end: 70, words: "B", cuts: [{ start: 55, end: 56 }, { start: 63, end: 64 }] };
    const C = { start: 81, end: 83, words: "C" };
    const pieces = [A, B, C];
    const openingIndex = 0;
    const line = { start: 52, end: 57, words: "x" };

    const result = lineAsOpening(pieces, openingIndex, line);

    expect(result).toHaveLength(3);
    
    // First piece is the hook
    expect(result[0]).toEqual({
      start: 52,
      end: 57,
      words: "x",
      label: "Hook",
      cuts: undefined,
    });

    // Second piece is B modified
    expect(result[1]).toEqual({
      start: 57,
      end: 70,
      words: "B",
      cuts: [{ start: 63, end: 64 }],
    });

    // Third piece is C, same object
    expect(result[2]).toBe(C);
  });

  it("handles non-overlapping pieces returning same objects", () => {
    const A = { start: 38, end: 42, words: "A" };
    const B = { start: 52, end: 70, words: "B" };
    const C = { start: 81, end: 83, words: "C" };
    const pieces = [A, B, C];
    const openingIndex = 0;
    const line = { start: 20, end: 24, words: "x" };

    const result = lineAsOpening(pieces, openingIndex, line);

    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({
      start: 20,
      end: 24,
      words: "x",
      label: "Hook",
      cuts: undefined,
    });
    expect(result[1]).toBe(B);
    expect(result[2]).toBe(C);
  });

  it("drops piece fully inside line", () => {
    const A = { start: 38, end: 42, words: "A" };
    const B = { start: 10, end: 12, words: "B" };
    const C = { start: 81, end: 83, words: "C" };
    const pieces = [A, B, C];
    const openingIndex = 0;
    const line = { start: 9, end: 14, words: "x" };

    const result = lineAsOpening(pieces, openingIndex, line);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      start: 9,
      end: 14,
      words: "x",
      label: "Hook",
      cuts: undefined,
    });
    expect(result[1]).toBe(C);
  });
});
