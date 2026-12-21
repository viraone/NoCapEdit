import { describe, expect, it } from "vitest";
import { applyHook } from "../../desktop/lib/hookPick.mjs";
import { lineAsOpening } from "@/lib/coach/lineAsOpening";
import { addPart, type Closest } from "@/lib/coach/closestLine";
import { pieceNames } from "@/lib/coach/pieceNames";
import { statesResult } from "@/lib/coach/statesResult";
import { applyDragToPieces, dragBandEdge } from "@/lib/coach/timelineBands";

interface Piece {
  start: number;
  end: number;
  words: string;
  label?: string;
  cuts?: { start: number; end: number }[];
}

function check(pieces: Piece[]): string[] {
  const names = pieceNames(pieces, pieces.map((_, i) => i));
  const problems: string[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const name = names[i];
    const piece = pieces[i];
    const isLast = i === pieces.length - 1;

    if (name === "How it works" && piece.label !== "Why") {
      problems.push(`Piece ${i} named "How it works" but label is "${piece.label}"`);
    }
    if (name === "Proof") {
      const isResult = statesResult(piece.words);
      if (piece.label !== "Proof" && !isLast && !isResult) {
        problems.push(`Piece ${i} named "Proof" but label is "${piece.label}", not last, and not a result`);
      }
    }
    if (name === "Ending") {
      if (piece.label !== "Ending" && !isLast) {
        problems.push(`Piece ${i} named "Ending" but label is "${piece.label}" and not last`);
      }
    }
    if (name === "Opening" && i !== 0) {
      problems.push(`Piece ${i} named "Opening" but is not the first piece`);
    }
  }
  return problems;
}

const basePick: Piece[] = [
  { start: 10, end: 16, words: "Yeah, it really is. I don't know what she does.", label: "Opening" },
  { start: 20, end: 28, words: "We use 2.5 pounds of activated carbon and zeolite.", label: "Why" },
  { start: 40, end: 42, words: "I can't smell anything in her house anymore.", label: "Proof" },
  { start: 50, end: 54, words: "Overall I am very impressed by it.", label: "Ending" },
];

describe("labels survive steps", () => {
  it("base pick passes check", () => {
    const copy = JSON.parse(JSON.stringify(basePick));
    expect(check(copy)).toEqual([]);
  });

  it("after applyHook passes check", () => {
    const copy = JSON.parse(JSON.stringify(basePick));
    const pick = { pieces: copy };
    // Hook is piece 2 (index 1), which is "Why"
    // Marked needs to match piece 2 start (20) within 0.3s
    const marked = [
      {
        n: 2,
        start: 20,
        end: 28,
        text: "We use 2.5 pounds of activated carbon and zeolite.",
        allowed: true,
        canOpen: true,
      },
    ];
    const result = applyHook(pick, 2, marked);
    expect(check(result.pieces)).toEqual([]);
  });

  it("after lineAsOpening passes check", () => {
    const copy = JSON.parse(JSON.stringify(basePick));
    const line = {
      start: 5,
      end: 8,
      words: "Went over there the other day, smells completely gone.",
    };
    // openingIndex is 0 (the first piece)
    const result = lineAsOpening(copy, 0, line);
    expect(check(result)).toEqual([]);
  });

  it("after addPart passes check", () => {
    const copy = JSON.parse(JSON.stringify(basePick));
    const line: Closest = {
      start: 60,
      end: 63,
      words: "Overall it is amazing stuff.",
      lacks: "",
    };
    const result = addPart(copy, line, "Ending");
    expect(check(result)).toEqual([]);
  });

  it("after dragBandEdge + applyDragToPieces passes check", () => {
    const copy = JSON.parse(JSON.stringify(basePick));
    const spans = copy.map((p: Piece) => ({ start: p.start, end: p.end }));
    const nextSpans = dragBandEdge(spans, 1, "end", 32, 60, []);
    const result = applyDragToPieces(copy, nextSpans) as Piece[];
    expect(check(result)).toEqual([]);
  });
});
