import { describe, expect, it } from "vitest";
import { holdTitle, openingStart, titleAtStart } from "@/lib/coach/hookRules";

describe("openingStart", () => {
  it("returns null for empty cues", () => {
    expect(openingStart([])).toBeNull();
  });

  it("returns null when no cue has a letter or digit", () => {
    expect(openingStart([{ start: 0, text: "..." }])).toBeNull();
    expect(openingStart([{ start: 0, text: "!!!" }])).toBeNull();
  });

  it("picks the cue with the smallest start that has a letter/digit", () => {
    const result = openingStart([
      { start: 5, text: "Hello" },
      { start: 1, text: "World" },
      { start: 3, text: "Foo" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "World" });
  });

  it("ignores cues without letters/digits when finding smallest start", () => {
    const result = openingStart([
      { start: 0, text: "..." },
      { start: 1, text: "Hello" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "Hello" });
  });

  it("extracts first word with letter/digit and strips punctuation", () => {
    const result = openingStart([
      { start: 0, text: "know, it's a PC" },
      { start: 1, text: "comedy. It's important" },
      { start: 3, text: "But I don't" },
    ]);
    expect(result).toEqual({ kind: "midSentence", word: "know" });
  });

  it("strips leading punctuation from word", () => {
    const result = openingStart([{ start: 0, text: "\"Huckleberry Finn\"" }]);
    expect(result).toEqual({ kind: "ok", word: "Huckleberry" });
  });

  it("detects filler words", () => {
    const fillers = ["um", "uh", "er", "erm", "and", "but", "so", "or", "because", "cause", "'cause"];
    for (const filler of fillers) {
      const result = openingStart([{ start: 0, text: `${filler} I got a job` }]);
      const expectedWord = filler === "'cause" ? "cause" : filler;
      expect(result).toEqual({ kind: "filler", word: expectedWord });
    }
  });

  it("filler detection is case-insensitive", () => {
    const result = openingStart([{ start: 0, text: "So I got a job" }]);
    expect(result).toEqual({ kind: "filler", word: "So" });
  });

  it("filler wins over midSentence", () => {
    // "so" is filler, and text starts with lowercase, and another cue starts with capital
    const result = openingStart([
      { start: 0, text: "so I got a job" },
      { start: 1, text: "But then" },
    ]);
    expect(result).toEqual({ kind: "filler", word: "so" });
  });

  it("detects midSentence when text starts with ...", () => {
    const result = openingStart([{ start: 0, text: "...hello there" }]);
    expect(result).toEqual({ kind: "midSentence", word: "hello" });
  });

  it("detects midSentence when text starts with ellipsis character", () => {
    const result = openingStart([{ start: 0, text: "\u2026hello there" }]);
    expect(result).toEqual({ kind: "midSentence", word: "hello" });
  });

  it("detects midSentence when word is lowercase, no capital, and some cue starts with capital", () => {
    const result = openingStart([
      { start: 0, text: "know, it's a PC" },
      { start: 1, text: "comedy. It's important" },
      { start: 3, text: "But I don't" },
    ]);
    expect(result).toEqual({ kind: "midSentence", word: "know" });
  });

  it("returns ok when word is lowercase but no cue starts with capital", () => {
    const result = openingStart([
      { start: 0, text: "hello there" },
      { start: 1, text: "my friends" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "hello" });
  });

  it("returns ok when word starts with capital", () => {
    const result = openingStart([{ start: 0, text: "A lot of parents" }]);
    expect(result).toEqual({ kind: "ok", word: "A" });
  });

  it("returns ok for word with capital somewhere (like iPhone)", () => {
    const result = openingStart([
      { start: 0, text: "iPhone is great" },
      { start: 1, text: "But then" },
    ]);
    expect(result).toEqual({ kind: "ok", word: "iPhone" });
  });

  it("returns ok for uncased script like Japanese", () => {
    const result = openingStart([{ start: 0, text: "こんにちは 123" }]);
    expect(result).toEqual({ kind: "ok", word: "こんにちは" });
  });

  it("handles accented characters correctly", () => {
    const result = openingStart([{ start: 0, text: "¿Qué pasa?" }]);
    expect(result).toEqual({ kind: "ok", word: "Qué" });
  });

  it("detects midSentence for accented lowercase word with capital cue", () => {
    const result = openingStart([
      { start: 0, text: "étais là" },
      { start: 1, text: "Oui" },
    ]);
    expect(result).toEqual({ kind: "midSentence", word: "étais" });
  });

  it("returns ok for digit-starting word", () => {
    const result = openingStart([{ start: 0, text: "3D printing" }]);
    expect(result).toEqual({ kind: "ok", word: "3D" });
  });

  it("handles cues with only punctuation before first word", () => {
    const result = openingStart([{ start: 0, text: "... Hello world" }]);
    expect(result).toEqual({ kind: "midSentence", word: "Hello" });
  });

  it("midSentence via ellipsis even if word starts with capital", () => {
    const result = openingStart([{ start: 0, text: "...Hello world" }]);
    expect(result).toEqual({ kind: "midSentence", word: "Hello" });
  });
});

describe("titleAtStart", () => {
  it("returns none for empty texts", () => {
    expect(titleAtStart([], 60)).toEqual({ kind: "none", at: 0 });
  });

  it("returns none for blank texts", () => {
    expect(titleAtStart([{ start: 0, end: 5, text: "   " }], 60)).toEqual({ kind: "none", at: 0 });
  });

  it("returns ok for single title covering enough time", () => {
    expect(titleAtStart([{ start: 0, end: 5, text: "A" }], 60)).toEqual({ kind: "ok", at: 5 });
  });

  it("returns late if no title starts at 0", () => {
    expect(titleAtStart([{ start: 2, end: 8, text: "A" }], 60)).toEqual({ kind: "late", at: 2 });
  });

  it("returns short if coverage is insufficient", () => {
    expect(titleAtStart([{ start: 0, end: 1.5, text: "A" }], 60)).toEqual({ kind: "short", at: 1.5 });
  });

  it("returns ok for back-to-back titles", () => {
    expect(titleAtStart([{ start: 0, end: 1.5, text: "A" }, { start: 1.5, end: 4, text: "B" }], 60)).toEqual({ kind: "ok", at: 4 });
  });

  it("returns ok for short video where coverage meets duration", () => {
    expect(titleAtStart([{ start: 0, end: 2, text: "A" }], 2)).toEqual({ kind: "ok", at: 2 });
  });

  it("handles unordered inputs correctly", () => {
    expect(titleAtStart([{ start: 1.5, end: 4, text: "B" }, { start: 0, end: 1.5, text: "A" }], 60)).toEqual({ kind: "ok", at: 4 });
  });

  it("ignores blank texts in coverage calculation", () => {
    expect(titleAtStart([{ start: 0, end: 1, text: "A" }, { start: 1, end: 2, text: "  " }, { start: 2, end: 4, text: "B" }], 60)).toEqual({ kind: "short", at: 1 });
  });
});

describe("holdTitle", () => {
  it("extends end to 3 when shorter", () => {
    expect(
      holdTitle([{ id: "1", start: 0, end: 1.5, text: "A" }], 60)
    ).toEqual({ id: "1", start: 0, end: 3 });
  });

  it("moves start to 0 and keeps end when later", () => {
    expect(
      holdTitle([{ id: "1", start: 4, end: 9, text: "A" }], 60)
    ).toEqual({ id: "1", start: 0, end: 9 });
  });

  it("caps end at duration when duration is smaller than 3", () => {
    expect(
      holdTitle([{ id: "1", start: 0, end: 1, text: "A" }], 2)
    ).toEqual({ id: "1", start: 0, end: 2 });
  });

  it("returns null when only blank texts", () => {
    expect(
      holdTitle([{ id: "1", start: 0, end: 5, text: "   " }], 60)
    ).toBeNull();
  });
});
