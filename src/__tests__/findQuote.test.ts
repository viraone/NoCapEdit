import { describe, it, expect } from "vitest";
import { quotesIn, findQuote, type SourceWord } from "@/lib/coach/findQuote";

function makeWords(texts: string[]): SourceWord[] {
  return texts.map((text, i) => ({ text, start: i, end: i + 1 }));
}

describe("quotesIn", () => {
  it("extracts straight-quoted text with 3+ tokens", () => {
    const msg = 'She says "Honestly, I just propped it on the side." and then "completely eradicated".';
    const result = quotesIn(msg);
    expect(result).toEqual(["Honestly, I just propped it on the side."]);
  });

  it("extracts curly-quoted text with 3+ tokens", () => {
    const msg = 'He said \u201cI really love this product\u201d and \u201cshort\u201d.';
    const result = quotesIn(msg);
    expect(result).toEqual(["I really love this product"]);
  });

  it("ignores quotes with fewer than 3 tokens", () => {
    const msg = 'He said "two words" and "three words here".';
    const result = quotesIn(msg);
    expect(result).toEqual(["three words here"]);
  });

  it("handles mixed straight and curly quotes", () => {
    const msg = 'A "first quote here" and \u201csecond quote here\u201d.';
    const result = quotesIn(msg);
    expect(result).toEqual(["first quote here", "second quote here"]);
  });

  it("returns empty array when no valid quotes", () => {
    const msg = 'No quotes here.';
    expect(quotesIn(msg)).toEqual([]);
  });

  it("handles the spec example", () => {
    const msg = 'She says "Honestly, I just propped it on the side." and then \u201ccompletely eradicated\u201d. Then "...coming from your cat\'s litter box."';
    const result = quotesIn(msg);
    expect(result).toEqual([
      "Honestly, I just propped it on the side.",
      "...coming from your cat's litter box.",
    ]);
  });
});

describe("findQuote", () => {
  const words = makeWords([
    "This", "little", "air", "purifier", "really", "works", ".",
    "Honestly,", "I", "just", "propped", "it", "on", "the", "side",
    "of", "my", "cat's", "litter", "box.",
  ]);

  it("finds an exact match", () => {
    const result = findQuote(words, "I just propped it on the side");
    expect(result).toEqual({ first: 8, last: 14 });
  });

  it("finds a match with punctuation in quote", () => {
    const result = findQuote(words, "...my cat's litter box.");
    expect(result).toEqual({ first: 16, last: 19 });
  });

  it("returns null for a quote with fewer than 3 tokens", () => {
    const result = findQuote(words, "just propped");
    expect(result).toBeNull();
  });

  it("returns null when nothing matches", () => {
    const result = findQuote(words, "just propped them");
    expect(result).toBeNull();
  });

  it("near match: purrified matches purified", () => {
    const w = makeWords(["the", "purrified", "air", "system", "works"]);
    const result = findQuote(w, "the purified air system");
    expect(result).toEqual({ first: 0, last: 3 });
  });

  it("near match: litter matches glitter", () => {
    const w = makeWords(["the", "glitter", "box", "is", "here"]);
    const result = findQuote(w, "the litter box");
    expect(result).toEqual({ first: 0, last: 2 });
  });

  it("exact beats near even when near comes first", () => {
    const w = makeWords(["purrified", "air", "system", "purified", "air", "system"]);
    const result = findQuote(w, "purified air system");
    expect(result).toEqual({ first: 3, last: 5 });
  });

  it("skips words whose token is empty", () => {
    const w = makeWords(["hello", "-", "world", "test"]);
    const result = findQuote(w, "hello world test");
    expect(result).toEqual({ first: 0, last: 3 });
  });

  it("returns null for a 2-word quote", () => {
    const result = findQuote(words, "just propped");
    expect(result).toBeNull();
  });
});
