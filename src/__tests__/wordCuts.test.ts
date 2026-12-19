import { describe, it, expect } from "vitest";
import type { Span, Word } from "@/lib/coach/editPiece";
import { wordStates, takeOut, putBack, startAt } from "@/lib/coach/wordCuts";

function makeLevels(
  duration: number,
  perSecond: number,
  loudRanges: { start: number; end: number }[]
): number[] {
  const count = Math.ceil(duration * perSecond);
  const levels: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / perSecond;
    let level = 0.05;
    for (const r of loudRanges) {
      if (t >= r.start && t < r.end) {
        level = 1.0;
        break;
      }
    }
    levels.push(level);
  }
  return levels;
}

describe("wordStates", () => {
  it("marks words clean when levels are loud during speech and quiet elsewhere", () => {
    const perSecond = 50;
    const words: Word[] = [
      { start: 1.0, end: 1.5, text: "hello" },
      { start: 2.0, end: 2.5, text: "world" },
    ];
    const piece: Span = { start: 0.5, end: 3.0 };
    const levels = makeLevels(3.0, perSecond, [
      { start: 1.0, end: 1.5 },
      { start: 2.0, end: 2.5 },
    ]);

    const states = wordStates(words, piece, levels, perSecond);
    expect(states.length).toBe(2);
    expect(states[0].clean).toBe(true);
    expect(states[1].clean).toBe(true);
    expect(states[0].cut.start).toBeGreaterThanOrEqual(1.0 - 0.1);
    expect(states[0].cut.start).toBeLessThanOrEqual(1.0);
  });

  it("marks words not clean when all levels are 1.0", () => {
    const perSecond = 50;
    const words: Word[] = [{ start: 1.0, end: 1.5, text: "hello" }];
    const piece: Span = { start: 0.5, end: 3.0 };
    const levels = makeLevels(3.0, perSecond, [{ start: 0, end: 3.0 }]);

    const states = wordStates(words, piece, levels, perSecond);
    expect(states.length).toBe(1);
    expect(states[0].clean).toBe(false);
  });

  it("gives a cut at least 0.2 long for a short word", () => {
    const perSecond = 50;
    const words: Word[] = [{ start: 1.0, end: 1.05, text: "a" }];
    const piece: Span = { start: 0.5, end: 3.0 };
    const levels = makeLevels(3.0, perSecond, [{ start: 1.0, end: 1.05 }]);

    const states = wordStates(words, piece, levels, perSecond);
    expect(states.length).toBe(1);
    const cutLen = states[0].cut.end - states[0].cut.start;
    expect(cutLen).toBeGreaterThanOrEqual(0.199);
  });
});

describe("takeOut and putBack", () => {
  it("takeOut then putBack of a middle word returns a span without cuts", () => {
    const perSecond = 50;
    const words: Word[] = [
      { start: 1.0, end: 1.5, text: "one" },
      { start: 2.0, end: 2.5, text: "two" },
      { start: 3.0, end: 3.5, text: "three" },
    ];
    const piece: Span = { start: 0.5, end: 4.0 };
    const levels = makeLevels(4.0, perSecond, [
      { start: 1.0, end: 1.5 },
      { start: 2.0, end: 2.5 },
      { start: 3.0, end: 3.5 },
    ]);

    const states = wordStates(words, piece, levels, perSecond);
    const middle = states[1];
    const removed = takeOut(piece, middle);
    expect(removed.cuts).toBeDefined();
    expect(removed.cuts!.length).toBeGreaterThan(0);

    const restored = putBack(removed, middle);
    expect(restored.cuts).toBeUndefined();
  });
});

describe("startAt", () => {
  it("trims a straddling cut", () => {
    const perSecond = 50;
    const words: Word[] = [
      { start: 1.0, end: 1.5, text: "one" },
      { start: 2.0, end: 2.5, text: "two" },
    ];
    const piece: Span = {
      start: 0.5,
      end: 4.0,
      cuts: [{ start: 0.8, end: 2.8 }],
    };
    const levels = makeLevels(4.0, perSecond, [
      { start: 1.0, end: 1.5 },
      { start: 2.0, end: 2.5 },
    ]);

    const states = wordStates(words, piece, levels, perSecond);
    const first = states[0];
    const result = startAt(piece, first);

    expect(result.start).toBe(first.cut.start);
    expect(result.end).toBe(piece.end);
    expect(result.cuts).toBeDefined();
    expect(result.cuts!.length).toBe(1);
    expect(result.cuts![0].start).toBe(first.cut.start);
    expect(result.cuts![0].end).toBe(2.8);
  });
});
