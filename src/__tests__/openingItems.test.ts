import { describe, it, expect } from "vitest";
import { openingItems } from "@/lib/coach/openingItems";
import type { Word } from "@/lib/coach/editPiece";
import type { Part } from "@/lib/coach/openingLab";

function makeWord(text: string, start: number, end: number): Word {
  return { text, start, end };
}

function makePiece(start: number, end: number, words: string, label?: string, cuts?: Part[]) {
  return { start, end, words, label, cuts };
}

describe("openingItems", () => {
  it("first item is 'now' with pieces null", () => {
    const words: Word[] = [
      makeWord("Hello", 0, 0.5),
      makeWord("world", 0.5, 1.0),
    ];
    const pieces = [makePiece(0, 2, "Hello world")];
    const gaps: Part[] = [];
    const items = openingItems(pieces, words, gaps, false, []);
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items[0].id).toBe("now");
    expect(items[0].pieces).toBeNull();
    expect(items[0].badge).toBe("Now");
    expect(items[0].title).toBe("Your opening now");
  });

  it("payoff item present when hookFirst is true and payoffSplit matches", () => {
    // Need a piece where a sentence after the first one contains a match for payoffSplit
    // payoffSplit looks for sentences with "forget", "doesn't smell", etc.
    // It skips if any piece has label "Hook".
    // The matching sentence must not be the first sentence of the first piece's first word.
    
    const words: Word[] = [
      makeWord("I", 0, 0.2),
      makeWord("love", 0.2, 0.5),
      makeWord("it.", 0.5, 0.8),
      makeWord("I", 1.0, 1.2),
      makeWord("forget", 1.2, 1.6),
      makeWord("to", 1.6, 1.8),
      makeWord("change", 1.8, 2.2),
      makeWord("it.", 2.2, 2.5),
    ];
    const pieces = [makePiece(0, 3, "I love it. I forget to change it.")];
    const gaps: Part[] = [];
    
    const itemsTrue = openingItems(pieces, words, gaps, true, []);
    const hasPayoff = itemsTrue.some((i) => i.id === "payoff");
    expect(hasPayoff).toBe(true);

    const payoffItem = itemsTrue.find((i) => i.id === "payoff");
    expect(payoffItem?.badge).toBe("Option 1");
    expect(payoffItem?.title).toBe("Start with the result");
    expect(payoffItem?.line).toBe("I forget to change it.");

    const itemsFalse = openingItems(pieces, words, gaps, false, []);
    const hasPayoffFalse = itemsFalse.some((i) => i.id === "payoff");
    expect(hasPayoffFalse).toBe(false);
  });

  it("at most 4 items", () => {
    const words: Word[] = [
      makeWord("Hello", 0, 0.5),
      makeWord("world", 0.5, 1.0),
    ];
    const pieces = [makePiece(0, 2, "Hello world")];
    const gaps: Part[] = [];
    const items = openingItems(pieces, words, gaps, true, []);
    expect(items.length).toBeLessThanOrEqual(4);
  });

  it("line is truncated but opening.words holds every word when first sentence is longer than 14 words", () => {
    const words: Word[] = [];
    for (let i = 0; i < 20; i++) {
      const text = i === 19 ? "end." : `word${i}`;
      words.push(makeWord(text, i * 0.5, (i + 1) * 0.5));
    }
    const pieces = [makePiece(0, 10, "long sentence")];
    const gaps: Part[] = [];
    const items = openingItems(pieces, words, gaps, false, []);
    const item = items[0];
    expect(item.line.endsWith("…")).toBe(true);
    expect(item.opening.words).toBe(words.map((w) => w.text).join(" "));
  });

  it("opening.end - opening.start is the whole piece length even when longer than 3s", () => {
    const words: Word[] = [
      makeWord("Start", 0, 0.5),
      makeWord("here.", 0.5, 1.0),
    ];
    const pieces = [makePiece(0, 5, "Start here.")];
    const gaps: Part[] = [];
    const items = openingItems(pieces, words, gaps, false, []);
    const item = items[0];
    expect(item.opening.end - item.opening.start).toBe(5);
  });
});
