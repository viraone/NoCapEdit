import { describe, it, expect } from "vitest";
import { displayName, pieceNames } from "@/lib/coach/pieceNames";

describe("displayName", () => {
  it("first is always Opening even with label Hook", () => {
    expect(displayName("Hook", "Some words", true, false)).toBe("Opening");
  });

  it("Why maps to How it works", () => {
    expect(displayName("Why", "Some words", false, false)).toBe("How it works");
  });

  it("unnamed fan/pre-filter piece maps to Extra piece", () => {
    expect(displayName(undefined, "So this Purifier has a little fan and then it has a pre-filter.", false, false)).toBe("Extra piece");
  });

  it("unnamed noticeable piece maps to Proof", () => {
    expect(displayName(undefined, "it was extremely noticeable to everyone in the house.", false, false)).toBe("Proof");
  });

  it("unnamed last overall/impressed piece maps to Ending", () => {
    expect(displayName(undefined, "And overall, I was just very impressed by this product.", false, true)).toBe("Ending");
  });

  it("last piece with no label and plain words is Ending", () => {
    expect(displayName(undefined, "so that is it", false, true)).toBe("Ending");
  });

  it("last piece labelled Worry stays Worry", () => {
    expect(displayName("Worry", "Some words", false, true)).toBe("Worry");
  });

  it("last piece labelled Proof stays Proof", () => {
    expect(displayName("Proof", "Some words", false, true)).toBe("Proof");
  });

  it("label Hook not first with works maps to Extra piece", () => {
    expect(displayName("Hook", "This little air purifier really works.", false, false)).toBe("Extra piece");
  });
});

describe("pieceNames", () => {
  it("returns names indexed like pieces, with first in order being Opening", () => {
    const pieces = [
      { words: "This little air purifier really works." },
      { words: "So this Purifier has a little fan and then it has a pre-filter." },
      { words: "And overall, I was just very impressed by this product." },
    ];
    const order = [2, 0, 1];
    const names = pieceNames(pieces, order);
    expect(names[2]).toBe("Opening");
    expect(names[1]).toBe("Ending");
  });

  it("four pieces with labels Opening, Why, Proof, Proof get correct names", () => {
    const pieces = [
      { words: "intro", label: "Opening" },
      { words: "because", label: "Why" },
      { words: "evidence", label: "Proof" },
      { words: "more evidence", label: "Proof" },
    ];
    const order = [0, 1, 2, 3];
    const names = pieceNames(pieces, order);
    expect(names).toEqual(["Opening", "How it works", "Proof", "Proof"]);
  });

  it("single piece is Opening", () => {
    const pieces = [{ words: "just one piece" }];
    const order = [0];
    const names = pieceNames(pieces, order);
    expect(names[0]).toBe("Opening");
  });
});

describe("a piece with no part is never called How it works", () => {
  const gone = "Went over there the other day, smells completely gone.";
  it("a leftover old Opening is an Extra piece, the real Why stays How it works", () => {
    const pieces = [
      { words: "Apparently she got this new type of filter that attaches to the top.", label: "Hook" },
      { words: gone, label: undefined },
      { words: "I can't smell anything on her house anymore.", label: "Proof" },
      { words: "We use 2 .5 pounds of activated carbon, zeolite and ceramic balls.", label: "Why" },
      { words: "It's amazing stuff!", label: "Ending" },
    ];
    expect(pieceNames(pieces, [0, 1, 2, 3, 4])).toEqual(["Opening", "Extra piece", "Proof", "How it works", "Ending"]);
  });
  it("an unlabeled middle piece that says nothing about a result is an Extra piece", () => {
    expect(displayName(undefined, "We went to the store on Tuesday.", false, false)).toBe("Extra piece");
  });
});
