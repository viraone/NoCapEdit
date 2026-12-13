import { describe, it, expect } from "vitest";
import { spanWarnings } from "@/lib/coach/spanWarnings";
import type { Word } from "@/lib/coach/editPiece";

const words: Word[] = [
  { text: "Hello", start: 0, end: 0.5 },
  { text: "world.", start: 0.5, end: 1 },
];

describe("spanWarnings", () => {
  it("returns no words warning when span is empty", () => {
    const span = { start: 2, end: 3 };
    const original = { start: 2, end: 3 };
    expect(spanWarnings(words, span, original, true)).toEqual(["No words in this section"]);
  });

  it("warns when a moved end stops mid-sentence, not when it was left alone", () => {
    const original = { start: 0, end: 1 };
    expect(spanWarnings(words, { start: 0, end: 0.5 }, original, false)).toContain("Stops partway through a sentence");
    expect(spanWarnings(words, { start: 0, end: 0.5 }, { start: 0, end: 0.5 }, false)).toEqual([]);
  });
});
