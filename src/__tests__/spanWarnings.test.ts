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

  it("warns when first line leans back", () => {
    const leanWords: Word[] = [
      { text: "And", start: 0, end: 0.5 },
      { text: "then", start: 0.5, end: 1 },
      { text: "we", start: 1, end: 1.5 },
      { text: "go.", start: 1.5, end: 2 },
    ];
    const span = { start: 0, end: 2 };
    const original = { start: 0.1, end: 2 };
    const warnings = spanWarnings(leanWords, span, original, true);
    expect(warnings).toContain("The first line carries on from something said before, so a new viewer won't follow it");
  });

  it("warns when first line names no subject", () => {
    const noSubjectWords: Word[] = [
      { text: "We", start: 0, end: 0.5 },
      { text: "are", start: 0.5, end: 1 },
      { text: "happy", start: 1, end: 1.5 },
      { text: "here.", start: 1.5, end: 2 },
    ];
    const span = { start: 0, end: 2 };
    const original = { start: 0.1, end: 2 };
    const warnings = spanWarnings(noSubjectWords, span, original, true);
    expect(warnings).toContain("The first line doesn't say what the video is about");
  });
});
