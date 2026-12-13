import { describe, expect, it } from "vitest";
import type { BestPart } from "@/lib/chat/chatBridge";
import { editedPick } from "@/lib/coach/editedPick";
import type { Word, Span } from "@/lib/coach/editPiece";

const words: Word[] = [
  { start: 0.0, end: 0.4, text: "We" },
  { start: 0.5, end: 0.9, text: "tested" },
  { start: 1.0, end: 1.4, text: "it." },
  { start: 1.5, end: 1.9, text: "So" },
  { start: 2.0, end: 2.4, text: "the" },
  { start: 2.5, end: 2.9, text: "air" },
  { start: 3.0, end: 3.4, text: "is" },
  { start: 3.5, end: 3.9, text: "cleaner." },
  { start: 4.0, end: 4.4, text: "The" },
  { start: 4.5, end: 4.9, text: "cat" },
  { start: 5.0, end: 5.4, text: "loves" },
  { start: 5.5, end: 5.9, text: "it." },
  { start: 6.0, end: 6.4, text: "This" },
  { start: 6.5, end: 6.9, text: "is" },
  { start: 7.0, end: 7.4, text: "the" },
  { start: 7.5, end: 7.9, text: "best" },
  { start: 8.0, end: 8.4, text: "one." },
  { start: 8.5, end: 8.9, text: "It" },
  { start: 9.0, end: 9.4, text: "costs" },
  { start: 9.5, end: 9.9, text: "$20." },
];

function original(): BestPart {
  return {
    start: 0,
    end: 5.9,
    why: "why",
    words: "We tested it. … the air is cleaner. … The cat loves it.",
    pieces: [
      { start: 0, end: 1.4, words: "We tested it." },
      { start: 2.0, end: 3.9, words: "the air is cleaner." },
      { start: 4.0, end: 5.9, words: "The cat loves it." },
    ],
    checks: [
      { id: "opening", label: "The opening makes sense on its own", state: "pass", note: "" },
      { id: "claims", label: "No banned words said", state: "pass", note: "" },
      { id: "prices", label: "No prices", state: "pass", note: "" },
      { id: "sentences", label: "No half sentences", state: "pass", note: "" },
      { id: "length", label: "5 to 6 seconds", state: "pass", note: "5 s" },
      { id: "picture", label: "Cat or problem in the first picture", state: "notChecked", note: "The AI reads only the words" },
    ],
  };
}

function spansOf(pick: BestPart) {
  return pick.pieces.map((piece) => ({ start: piece.start, end: piece.end }));
}

describe("editedPick", () => {
  it("returns the original when every edge is within 0.01 s", () => {
    const pick = original();
    const spans = spansOf(pick).map((span) => ({ start: span.start + 0.005, end: span.end - 0.005 }));
    expect(editedPick(pick, spans, words, { min: 5, max: 6 })).toBe(pick);
  });

  it("rebuilds words, keeps untouched pieces and never mutates the original", () => {
    const pick = original();
    const spans = spansOf(pick);
    spans[1] = { start: 1.5, end: 3.9 };
    const result = editedPick(pick, spans, words, { min: 5, max: 6 });

    expect(result.pieces[1]).not.toBe(pick.pieces[1]);
    expect(result.pieces[1].words).toBe("So the air is cleaner.");
    expect(result.pieces[0]).toBe(pick.pieces[0]);
    expect(result.pieces[2]).toBe(pick.pieces[2]);
    expect(result.words).toBe("We tested it. … So the air is cleaner. … The cat loves it.");
    expect(result.start).toBe(0);
    expect(result.end).toBe(5.9);
    expect(result.checks.find((c) => c.id === "length")).toEqual({
      id: "length",
      label: "5 to 6 seconds",
      state: "pass",
      note: "6 s",
    });
    expect(result.checks.find((c) => c.id === "opening")).toBe(pick.checks[0]);
    expect(result.checks.find((c) => c.id === "picture")).toBe(pick.checks[5]);

    expect(pick.pieces[1]).toEqual({ start: 2.0, end: 3.9, words: "the air is cleaner." });
    expect(pick.start).toBe(0);
  });

  it("flags a moved start that lands mid-sentence", () => {
    const pick = original();
    const spans = spansOf(pick);
    spans[1] = { start: 2.5, end: 3.9 };
    const result = editedPick(pick, spans, words, { min: 5, max: 6 });
    expect(result.checks.find((c) => c.id === "sentences")).toEqual({
      id: "sentences",
      label: "No half sentences",
      state: "check",
      note: "A piece starts or ends partway through a sentence",
    });
  });

  it("flags a moved end that lands mid-sentence and keeps a fine end quiet", () => {
    const pick = original();
    const spans = spansOf(pick);
    spans[1] = { start: 2.0, end: 2.9 };
    expect(editedPick(pick, spans, words, { min: 5, max: 6 }).checks.find((c) => c.id === "sentences")!.state).toBe("check");

    spans[1] = { start: 2.0, end: 5.9 };
    expect(editedPick(pick, spans, words, { min: 5, max: 6 }).checks.find((c) => c.id === "sentences")!.state).toBe("pass");
  });

  it("keeps the original half-sentence check when no moved edge is bad", () => {
    const pick = original();
    pick.checks[3] = { id: "sentences", label: "No half sentences", state: "check", note: "A piece starts or ends partway through a sentence" };
    const spans = spansOf(pick);
    spans[1] = { start: 1.5, end: 3.9 };
    expect(editedPick(pick, spans, words, { min: 5, max: 6 }).checks.find((c) => c.id === "sentences")!.state).toBe("check");
  });

  it("re-checks banned words, prices and length over the whole pick", () => {
    const pick = original();
    const spans = spansOf(pick);
    spans[2] = { start: 4.0, end: 9.9 };
    const result = editedPick(pick, spans, words, { min: 5, max: 6 });

    expect(result.pieces[2].words).toContain("best");
    expect(result.checks.find((c) => c.id === "claims")!.state).toBe("fail");
    expect(result.checks.find((c) => c.id === "prices")!.state).toBe("fail");
    expect(result.checks.find((c) => c.id === "length")).toEqual({
      id: "length",
      label: "5 to 6 seconds",
      state: "fail",
      note: "9 s",
    });
  });

  it("re-does the opening as pointing back, not about the subject, or pass", () => {
    const pick = original();
    pick.start = 0;
    pick.end = 9.9;
    pick.pieces = [{ start: 0, end: 9.9, words: "We tested it. So the air is cleaner. The cat loves it. This is the best one. It costs $20." }];

    const back = editedPick(pick, [{ start: 2.5, end: 9.9 }], words, { min: 1, max: 20 });
    expect(back.checks.find((c) => c.id === "opening")).toEqual({
      id: "opening",
      label: "The opening makes sense on its own",
      state: "fail",
      note: "It points back to something",
    });

    const vague = editedPick(pick, [{ start: 2.0, end: 3.9 }], words, { min: 1, max: 20 });
    expect(vague.checks.find((c) => c.id === "opening")).toEqual({
      id: "opening",
      label: "The opening makes sense on its own",
      state: "fail",
      note: "It does not say what it is about",
    });

    const good = editedPick(pick, [{ start: 4.0, end: 9.9 }], words, { min: 1, max: 20 });
    expect(good.checks.find((c) => c.id === "opening")).toEqual({
      id: "opening",
      label: "The opening makes sense on its own",
      state: "pass",
      note: "",
    });
  });

  it("a cut removes its words from the piece's words", () => {
    const pick = original();
    const spans: Span[] = spansOf(pick);
    spans[1] = { start: 2.0, end: 3.9, cuts: [{ start: 2.5, end: 2.9 }] };
    const result = editedPick(pick, spans, words, { min: 5, max: 6 });
    expect(result.pieces[1].words).toBe("The is cleaner.");
    expect(result.pieces[1].cuts).toEqual([{ start: 2.5, end: 2.9 }]);
  });
});
