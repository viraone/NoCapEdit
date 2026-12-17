import { describe, it, expect } from "vitest";
import { describeAdd } from "@/lib/coach/addLabel";
import type { AddPlan, ReelPiece } from "@/lib/coach/addPlan";
import type { SourceWord } from "@/lib/coach/findQuote";

const pieces: ReelPiece[] = [
  { start: 0, end: 5.46, inPoint: 71.24, outPoint: 76.7 },
  { start: 5.46, end: 13.65, inPoint: 25.66, outPoint: 33.85 },
  { start: 13.65, end: 21.14, inPoint: 42.69, outPoint: 50.18 },
  { start: 21.14, end: 26.22, inPoint: 85.32, outPoint: 90.4 },
];

const words: SourceWord[] = [
  { text: "Overall,", start: 85.4, end: 85.8 },
  { text: "if", start: 85.8, end: 85.9 },
  { text: "you", start: 85.9, end: 86 },
  { text: "are", start: 86, end: 86.1 },
  { text: "interested", start: 86.1, end: 86.5 },
];

function plan(over: Partial<Extract<AddPlan, { ok: true }>>): Extract<AddPlan, { ok: true }> {
  return {
    ok: true,
    start: 57.59,
    end: 71.12,
    at: 21.14,
    after: "your cat's litter box.",
    text: "x",
    words: [],
    missing: [],
    price: false,
    ...over,
  };
}

describe("describeAdd", () => {
  it("between two scenes", () => {
    const r = describeAdd(plan({}), pieces, words);
    expect(r.goes).toBe("Goes in at 0:21 of your reel, after “your cat's litter box” and before “Overall, if you are”.");
    expect(r.result).toBe("Your reel goes from 0:26 to about 0:39.");
    expect(r.from).toBe("From 0:57 in your full video.");
  });

  it("after the last piece", () => {
    const r = describeAdd(plan({ at: 26.22 }), pieces, words);
    expect(r.goes).toBe("Goes in at the very end of your reel (0:26), after “your cat's litter box”.");
  });

  it("at the very start", () => {
    const r = describeAdd(plan({ at: 0, after: "" }), pieces, words);
    expect(r.goes).toBe("Goes in at the very start of your reel, before everything.");
  });

  it("inside a piece", () => {
    const r = describeAdd(plan({ at: 10, after: "" }), pieces, words);
    expect(r.goes).toBe("Goes in at 0:10 of your reel, in the middle of clip 2.");
  });

  it("next scene with no words", () => {
    const r = describeAdd(plan({ at: 5.46, after: "" }), pieces, words);
    expect(r.goes).toBe("Goes in at 0:05 of your reel, after clip 1 and before clip 2.");
  });
});
