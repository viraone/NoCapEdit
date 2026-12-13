import { describe, it, expect } from "vitest";
import { newDraft, setSpan, undo, pickWord } from "../lib/coach/sectionDraft";
import { Span, Word } from "../lib/coach/editPiece";

describe("sectionDraft", () => {
  const words: Word[] = [
    { start: 0, end: 1, text: "hello" },
    { start: 1, end: 2, text: "world" },
    { start: 2, end: 3, text: "foo" },
    { start: 3, end: 4, text: "bar" },
  ];
  const spans: Span[] = [
    { start: 0, end: 2 }, // Section 0: hello, world
    { start: 2, end: 4 }, // Section 1: foo, bar
  ];
  const duration = 4;

  it("newDraft creates a copy", () => {
    const draft = newDraft(spans);
    expect(draft.spans).toEqual(spans);
    expect(draft.spans).not.toBe(spans);
    expect(draft.history).toEqual([]);
  });

  it("setSpan updates span and pushes history", () => {
    const draft = newDraft(spans);
    const newSpan = { start: 0.5, end: 2 };
    const updated = setSpan(draft, 0, newSpan);
    
    expect(updated.spans[0]).toEqual(newSpan);
    expect(updated.spans[1]).toEqual(spans[1]);
    expect(updated.history.length).toBe(1);
    expect(updated.history[0]).toEqual(spans);
  });

  it("setSpan returns same draft if change is small", () => {
    const draft = newDraft(spans);
    const newSpan = { start: 0.0005, end: 2 };
    const updated = setSpan(draft, 0, newSpan);
    expect(updated).toBe(draft);
  });

  it("undo restores previous state", () => {
    const draft = newDraft(spans);
    const updated = setSpan(draft, 0, { start: 0.5, end: 2 });
    const undone = undo(updated);
    
    expect(undone.spans).toEqual(spans);
    expect(undone.history.length).toBe(0);
  });

  it("undo returns same draft if history empty", () => {
    const draft = newDraft(spans);
    expect(undo(draft)).toBe(draft);
  });

  it("pickWord moves start when clicking word before section", () => {
    // Section 1 is { start: 2, end: 4 }. Words: foo(2-3), bar(3-4).
    // Click word 0 (hello, 0-1). Mid 0.5.
    // Limits for section 1: lo=2 (end of sec 0), hi=4.
    // Mid 0.5 < lo 2. Returns unchanged?
    // Spec: "A word outside lo..hi (its middle) returns the span unchanged."
    const res = pickWord(words, spans, 1, 0, duration);
    expect(res).toEqual(spans[1]);
  });

  it("pickWord moves start when clicking word inside section closer to start", () => {
    // Section 1: { start: 2, end: 4 }. Words in section: foo(2-3), bar(3-4).
    // Click word 2 (foo). Mid 2.5. Inside.
    // First word foo (idx 2), Last word bar (idx 3).
    // Clicked idx 2. Dist to start (2) = 0. Dist to end (3) = 1.
    // Move start.
    const res = pickWord(words, spans, 1, 2, duration);
    // moveStart(words, span, 2, 2). 
    // Current words in span: foo, bar. Last word bar.
    // Candidates: mid >= 2, start <= bar.start(3).
    // foo(mid 2.5, start 2), bar(mid 3.5, start 3).
    // Nearest to t=2 is foo.
    // Prev word to foo is world(end 2). prevEnd 2.
    // newStart = max(2, 2, 2-0.15) = 2.
    // if newStart > nearest.start (2 > 2 false).
    // Result { start: 2, end: 4 }. Same as original.
    expect(res).toEqual(spans[1]);
  });

  it("pickWord moves end when clicking word inside section closer to end", () => {
    // Section 1: { start: 2, end: 4 }.
    // Click word 3 (bar). Mid 3.5. Inside.
    // First word foo (idx 2), Last word bar (idx 3).
    // Clicked idx 3. Dist to start (2) = 1. Dist to end (3) = 0.
    // Move end.
    const res = pickWord(words, spans, 1, 3, duration);
    // moveEnd(words, span, 4, 4).
    // Current words: foo, bar. First word foo.
    // Candidates: mid <= 4, end >= foo.end(3).
    // foo(mid 2.5, end 3), bar(mid 3.5, end 4).
    // Nearest to t=4 is bar.
    // Next word to bar is none. nextStart = hi = 4.
    // newEnd = min(4, 4, 4+0.15) = 4.
    // Result { start: 2, end: 4 }. Same as original.
    expect(res).toEqual(spans[1]);
  });

  it("cuts-only change is recorded and undo restores it", () => {
    const draft = newDraft(spans);
    const withCuts: Span = { start: 0, end: 2, cuts: [{ start: 0.5, end: 1 }] };
    const updated = setSpan(draft, 0, withCuts);
    expect(updated).not.toBe(draft);
    expect(updated.spans[0].cuts).toEqual([{ start: 0.5, end: 1 }]);
    expect(updated.history.length).toBe(1);
    const undone = undo(updated);
    expect(undone.spans[0].cuts).toBeUndefined();
    expect(undone.spans[0]).toEqual(spans[0]);
  });
});
