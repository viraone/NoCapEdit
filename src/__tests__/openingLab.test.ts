import { describe, it, expect } from "vitest";
import { firstSeconds, problemWord, payoffSplit } from "@/lib/coach/openingLab";
import type { Word } from "@/lib/coach/editPiece";

describe("firstSeconds", () => {
  it("returns first seconds of play time", () => {
    const parts = [
      { start: 10, end: 12 },
      { start: 20, end: 30 },
    ];
    const result = firstSeconds(parts, 3);
    expect(result).toEqual([
      { start: 10, end: 12 },
      { start: 20, end: 21 },
    ]);
  });
});

describe("problemWord", () => {
  it("finds first problem word", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "Hello" },
      { start: 1, end: 2, text: "world" },
    ];
    const parts = [{ start: 0, end: 2 }];
    expect(problemWord(words, parts)).toBeNull();
  });

  it("finds 'odor' as problem word", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "There" },
      { start: 1, end: 2, text: "is" },
      { start: 2, end: 3, text: "an" },
      { start: 3, end: 4, text: "odor." },
    ];
    const parts = [{ start: 0, end: 4 }];
    const result = problemWord(words, parts);
    expect(result).not.toBeNull();
    expect(result?.word).toBe("odor");
    expect(result?.at).toBe(3.0);
  });
});

describe("payoffSplit", () => {
  it("returns null when no matching sentence", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "Hello" },
      { start: 1, end: 2, text: "world." },
    ];
    const pieces = [
      { start: 0, end: 2, words: "Hello world.", label: "Opening" },
    ];
    const gaps: { start: number; end: number }[] = [];
    expect(payoffSplit(pieces, words, gaps)).toBeNull();
  });

  it("returns null when a piece is already Hook", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "I" },
      { start: 1, end: 2, text: "forget." },
    ];
    const pieces = [
      { start: 0, end: 2, words: "I forget.", label: "Hook" },
    ];
    const gaps: { start: number; end: number }[] = [];
    expect(payoffSplit(pieces, words, gaps)).toBeNull();
  });

  it("splits main test case correctly", () => {
    const words: Word[] = [
      { start: 52.82, end: 53.24, text: "Odor" },
      { start: 53.24, end: 53.70, text: "has" },
      { start: 53.70, end: 54.02, text: "always" },
      { start: 54.02, end: 54.22, text: "been" },
      { start: 54.16, end: 54.54, text: "a" },
      { start: 54.54, end: 55.52, text: "problem" },
      { start: 55.52, end: 55.86, text: "here." },
      { start: 57.18, end: 58.46, text: "And" },
      { start: 58.46, end: 58.74, text: "now" },
      { start: 58.74, end: 58.90, text: "when" },
      { start: 58.90, end: 59.16, text: "I" },
      { start: 59.16, end: 59.36, text: "use" },
      { start: 60.78, end: 61.28, text: "the" },
      { start: 61.28, end: 61.64, text: "filter," },
      { start: 63.46, end: 64.54, text: "I" },
      { start: 64.54, end: 65.18, text: "forget" },
      { start: 65.18, end: 65.84, text: "to" },
      { start: 65.84, end: 66.3, text: "change" },
      { start: 66.3, end: 66.5, text: "the" },
      { start: 66.5, end: 67.0, text: "litter" },
      { start: 67.0, end: 67.5, text: "because" },
      { start: 67.5, end: 67.7, text: "it" },
      { start: 67.7, end: 68.3, text: "doesn't" },
      { start: 68.3, end: 69.0, text: "smell." },
    ];

    const piece = {
      start: 52.24,
      end: 69.95,
      label: "Opening",
      words: "",
      cuts: [
        { start: 55.86, end: 56.46 },
        { start: 59.44, end: 60.3 },
        { start: 62.24, end: 63.02 },
      ],
    };

    const gaps: { start: number; end: number }[] = [];
    const result = payoffSplit([piece], words, gaps);

    expect(result).not.toBeNull();
    if (result) {
      expect(result.pieces.length).toBe(2);
      
      const p0 = result.pieces[0];
      expect(Math.round(p0.start * 100) / 100).toBe(52.24);
      expect(Math.round(p0.end * 100) / 100).toBe(55.86);
      expect(p0.label).toBe("Opening");
      expect(p0.words).toBe("Odor has always been a problem here.");

      const p1 = result.pieces[1];
      expect(Math.round(p1.start * 100) / 100).toBe(63.02);
      expect(Math.round(p1.end * 100) / 100).toBe(69.95);
      expect(p1.label).toBe("Hook");
      expect(p1.words.startsWith("I forget")).toBe(true);

      expect(result.dropped).toBe("And now when I use the filter,");
    }
  });
});
