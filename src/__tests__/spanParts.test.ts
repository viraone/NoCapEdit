import { describe, it, expect } from "vitest";
import { partsOf, lengthOf, addCut, removeCutAt, splitParts, dragEdge, zoomView } from "@/lib/coach/spanParts";
import { wordsIn, type Span, type Word } from "@/lib/coach/editPiece";

describe("partsOf", () => {
  it("returns the whole span when no cuts", () => {
    const span: Span = { start: 1, end: 5 };
    expect(partsOf(span)).toEqual([{ start: 1, end: 5 }]);
  });

  it("splits around a single cut", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 3, end: 4 }] };
    const parts = partsOf(span);
    expect(parts).toHaveLength(2);
    expect(parts[0].start).toBeCloseTo(0);
    expect(parts[0].end).toBeCloseTo(3);
    expect(parts[1].start).toBeCloseTo(4);
    expect(parts[1].end).toBeCloseTo(10);
  });

  it("merges overlapping cuts", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }, { start: 3, end: 6 }] };
    const parts = partsOf(span);
    expect(parts).toHaveLength(2);
    expect(parts[0].start).toBeCloseTo(0);
    expect(parts[0].end).toBeCloseTo(2);
    expect(parts[1].start).toBeCloseTo(6);
    expect(parts[1].end).toBeCloseTo(10);
  });

  it("clips cuts to span boundaries", () => {
    const span: Span = { start: 2, end: 8, cuts: [{ start: 0, end: 3 }, { start: 7, end: 12 }] };
    const parts = partsOf(span);
    expect(parts).toHaveLength(1);
    expect(parts[0].start).toBeCloseTo(3);
    expect(parts[0].end).toBeCloseTo(7);
  });

  it("drops parts shorter than 0.05s", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 0, end: 0.03 }, { start: 5, end: 5.02 }] };
    const parts = partsOf(span);
    // First cut is clipped and too small, second cut too small
    expect(parts).toHaveLength(1);
    expect(parts[0].start).toBeCloseTo(0);
    expect(parts[0].end).toBeCloseTo(10);
  });
});

describe("lengthOf", () => {
  it("returns full length with no cuts", () => {
    const span: Span = { start: 1, end: 5 };
    expect(lengthOf(span)).toBeCloseTo(4);
  });

  it("subtracts cut lengths", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }, { start: 6, end: 7 }] };
    expect(lengthOf(span)).toBeCloseTo(7);
  });
});

describe("addCut", () => {
  it("adds a middle cut", () => {
    const span: Span = { start: 0, end: 10 };
    const result = addCut(span, { start: 3, end: 4 });
    expect(result.cuts).toBeDefined();
    expect(result.cuts!.length).toBe(1);
    expect(result.cuts![0].start).toBeCloseTo(3);
    expect(result.cuts![0].end).toBeCloseTo(4);
  });

  it("moves start forward when cut reaches start", () => {
    const span: Span = { start: 0, end: 10 };
    const result = addCut(span, { start: 0, end: 2 });
    expect(result.start).toBeCloseTo(2);
    expect(result.end).toBeCloseTo(10);
    expect(result.cuts).toBeUndefined();
  });

  it("moves end back when cut reaches end", () => {
    const span: Span = { start: 0, end: 10 };
    const result = addCut(span, { start: 8, end: 10 });
    expect(result.start).toBeCloseTo(0);
    expect(result.end).toBeCloseTo(8);
    expect(result.cuts).toBeUndefined();
  });

  it("merges overlapping cuts", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }] };
    const result = addCut(span, { start: 3, end: 6 });
    expect(result.cuts).toBeDefined();
    expect(result.cuts!.length).toBe(1);
    expect(result.cuts![0].start).toBeCloseTo(2);
    expect(result.cuts![0].end).toBeCloseTo(6);
  });

  it("returns same object if less than 0.3s remains", () => {
    const span: Span = { start: 0, end: 0.5 };
    const result = addCut(span, { start: 0.1, end: 0.4 });
    expect(result).toBe(span);
  });

  it("removes cuts key when no cuts remain", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 3, end: 4 }] };
    const result = addCut(span, { start: 0, end: 3 });
    // Cut reaches start, moves start to 3, remaining cut at 3-4 is clipped away
    expect(result.cuts).toBeUndefined();
  });
});

describe("removeCutAt", () => {
  it("removes the cut containing t", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }, { start: 6, end: 8 }] };
    const result = removeCutAt(span, 3);
    expect(result.cuts).toBeDefined();
    expect(result.cuts!.length).toBe(1);
    expect(result.cuts![0].start).toBeCloseTo(6);
  });

  it("returns same object when no cut contains t", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }] };
    const result = removeCutAt(span, 5);
    expect(result).toBe(span);
  });

  it("returns same object when no cuts exist", () => {
    const span: Span = { start: 0, end: 10 };
    const result = removeCutAt(span, 5);
    expect(result).toBe(span);
  });

  it("removes cuts key when last cut is removed", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }] };
    const result = removeCutAt(span, 3);
    expect(result.cuts).toBeUndefined();
  });
});

describe("splitParts", () => {
  it("splits parts at marks inside them", () => {
    const span: Span = { start: 0, end: 10 };
    const parts = splitParts(span, [3, 7]);
    expect(parts).toHaveLength(3);
    expect(parts[0].start).toBeCloseTo(0);
    expect(parts[0].end).toBeCloseTo(3);
    expect(parts[1].start).toBeCloseTo(3);
    expect(parts[1].end).toBeCloseTo(7);
    expect(parts[2].start).toBeCloseTo(7);
    expect(parts[2].end).toBeCloseTo(10);
  });

  it("ignores marks too close to part boundaries", () => {
    const span: Span = { start: 0, end: 10 };
    const parts = splitParts(span, [0.02, 9.98]);
    expect(parts).toHaveLength(1);
    expect(parts[0].start).toBeCloseTo(0);
    expect(parts[0].end).toBeCloseTo(10);
  });

  it("splits around cuts and marks", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 4, end: 5 }] };
    const parts = splitParts(span, [2, 7]);
    expect(parts).toHaveLength(4);
    expect(parts[0].start).toBeCloseTo(0);
    expect(parts[0].end).toBeCloseTo(2);
    expect(parts[1].start).toBeCloseTo(2);
    expect(parts[1].end).toBeCloseTo(4);
    expect(parts[2].start).toBeCloseTo(5);
    expect(parts[2].end).toBeCloseTo(7);
    expect(parts[3].start).toBeCloseTo(7);
    expect(parts[3].end).toBeCloseTo(10);
  });
});

describe("dragEdge", () => {
  it("drags start edge", () => {
    const span: Span = { start: 0, end: 10 };
    const result = dragEdge(span, "start", 3, 0, 10);
    expect(result.start).toBeCloseTo(3);
    expect(result.end).toBeCloseTo(10);
  });

  it("clamps start to lo", () => {
    const span: Span = { start: 5, end: 10 };
    const result = dragEdge(span, "start", 2, 4, 10);
    expect(result.start).toBeCloseTo(4);
  });

  it("clamps start to end - 0.3", () => {
    const span: Span = { start: 0, end: 5 };
    const result = dragEdge(span, "start", 4.9, 0, 10);
    expect(result.start).toBeCloseTo(4.7);
  });

  it("drags end edge", () => {
    const span: Span = { start: 0, end: 10 };
    const result = dragEdge(span, "end", 7, 0, 10);
    expect(result.start).toBeCloseTo(0);
    expect(result.end).toBeCloseTo(7);
  });

  it("clamps end to hi", () => {
    const span: Span = { start: 0, end: 5 };
    const result = dragEdge(span, "end", 8, 0, 6);
    expect(result.end).toBeCloseTo(6);
  });

  it("clamps end to start + 0.3", () => {
    const span: Span = { start: 5, end: 10 };
    const result = dragEdge(span, "end", 5.1, 0, 10);
    expect(result.end).toBeCloseTo(5.3);
  });

  it("clips cuts to new span", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 2, end: 4 }, { start: 7, end: 9 }] };
    const result = dragEdge(span, "start", 3, 0, 10);
    expect(result.cuts).toBeDefined();
    expect(result.cuts!.length).toBe(2);
    expect(result.cuts![0].start).toBeCloseTo(3);
    expect(result.cuts![0].end).toBeCloseTo(4);
    expect(result.cuts![1].start).toBeCloseTo(7);
    expect(result.cuts![1].end).toBeCloseTo(9);
  });

  it("removes cuts key when all cuts are clipped away", () => {
    const span: Span = { start: 0, end: 10, cuts: [{ start: 1, end: 2 }] };
    const result = dragEdge(span, "start", 3, 0, 10);
    expect(result.cuts).toBeUndefined();
  });
});

describe("zoomView", () => {
  it("returns base when width >= base length", () => {
    const base = { start: 0, end: 10 };
    const result = zoomView(base, 5, 10);
    expect(result.start).toBeCloseTo(0);
    expect(result.end).toBeCloseTo(10);
  });

  it("centers window on center", () => {
    const base = { start: 0, end: 20 };
    const result = zoomView(base, 10, 4);
    expect(result.start).toBeCloseTo(8);
    expect(result.end).toBeCloseTo(12);
  });

  it("shifts window to stay inside base (left edge)", () => {
    const base = { start: 0, end: 20 };
    const result = zoomView(base, 1, 4);
    expect(result.start).toBeCloseTo(0);
    expect(result.end).toBeCloseTo(4);
  });

  it("shifts window to stay inside base (right edge)", () => {
    const base = { start: 0, end: 20 };
    const result = zoomView(base, 19, 4);
    expect(result.start).toBeCloseTo(16);
    expect(result.end).toBeCloseTo(20);
  });
});

describe("wordsIn with cuts", () => {
  it("excludes words whose middle is inside a cut", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "hello" },
      { start: 2, end: 3, text: "world" },
      { start: 4, end: 5, text: "foo" },
    ];
    const span: Span = { start: 0, end: 6, cuts: [{ start: 1.5, end: 3.5 }] };
    const result = wordsIn(words, span);
    expect(result).toHaveLength(2);
    expect(result[0].text).toBe("hello");
    expect(result[1].text).toBe("foo");
  });

  it("includes words whose middle is outside cuts", () => {
    const words: Word[] = [
      { start: 0, end: 1, text: "a" },
      { start: 2, end: 3, text: "b" },
    ];
    const span: Span = { start: 0, end: 5, cuts: [{ start: 1.5, end: 1.8 }] };
    const result = wordsIn(words, span);
    expect(result).toHaveLength(2);
  });
});
