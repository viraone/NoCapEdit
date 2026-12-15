import { describe, expect, it } from "vitest";
import { findSetup, setupMessages, parseSetupReply, extendHook } from "../../desktop/lib/hookPick.mjs";

const pieces = [
  { start: 25, end: 34, words: "I put it next to the box", label: "Opening" },
  { start: 42, end: 50, words: "It has a fan and a filter", label: "Why" },
  { start: 65.0, end: 71.0, words: "I wasn't sure how well it would work, but within the first day, I was very surprised by the results.", label: "Hook" },
  { start: 91, end: 95, words: "Everyone in the house noticed", label: "Ending" },
];

const marked = [
  { n: 1, start: 25, end: 34, text: "x", allowed: true, canOpen: true },
  { n: 2, start: 42, end: 50, text: "x", allowed: true, canOpen: true },
  { n: 3, start: 62.0, end: 64.9, text: "Honestly I just propped it on the side of my cat's litter box.", allowed: true, canOpen: true },
  { n: 4, start: 65.0, end: 71.0, text: "I wasn't sure how well it would work, but within the first day, I was very surprised by the results.", allowed: true, canOpen: true },
  { n: 5, start: 91, end: 95, text: "x", allowed: true, canOpen: true },
];

const pick = {
  start: 25,
  end: 95,
  words: "w",
  why: "y",
  pieces,
  checks: [],
  screenWords: "s",
};

describe("findSetup", () => {
  it("returns the setup clause in the example", () => {
    const result = findSetup(pick, 3, marked);
    expect(result).not.toBeNull();
    expect(result?.n).toBe(3);
    expect(result?.start).toBe(62.0);
    expect(result?.end).toBe(64.9);
  });

  it("returns null when canOpen is false", () => {
    const markedNoOpen = marked.map((m) => (m.n === 3 ? { ...m, canOpen: false } : m));
    expect(findSetup(pick, 3, markedNoOpen)).toBeNull();
  });

  it("returns null when the gap is 2 s", () => {
    const markedGap = marked.map((m) => (m.n === 3 ? { ...m, end: 63.0 } : m));
    expect(findSetup(pick, 3, markedGap)).toBeNull();
  });

  it("returns null when another piece overlaps the clause", () => {
    const piecesOverlap = pieces.map((p, i) => (i === 1 ? { ...p, end: 63 } : p));
    const pickOverlap = { ...pick, pieces: piecesOverlap };
    expect(findSetup(pickOverlap, 3, marked)).toBeNull();
  });

  it("returns null when the setup is 7 s long", () => {
    const markedLong = marked.map((m) => (m.n === 3 ? { ...m, start: 57.9, end: 64.9 } : m));
    expect(findSetup(pick, 3, markedLong)).toBeNull();
  });

  it("returns null when adding it would make the piece longer than 10 s", () => {
    const markedFar = marked.map((m) => (m.n === 3 ? { ...m, start: 60.0, end: 64.9 } : m));
    expect(findSetup(pick, 3, markedFar)).toBeNull();
  });
});

describe("setupMessages", () => {
  it("returns two messages with expected content", () => {
    const result = setupMessages("Setup text", "Hook text");
    expect(result).toHaveLength(2);
    expect(result[0].role).toBe("system");
    expect(result[1].role).toBe("user");
    expect(result[1].content).toContain("Setup text");
    expect(result[1].content).toContain("Hook text");
    expect(result[0].content).toContain("Reply ONLY JSON");
  });
});

describe("parseSetupReply", () => {
  it("returns true for valid setup true JSON", () => {
    expect(parseSetupReply('{"setup": true}')).toBe(true);
  });

  it("returns false for setup false JSON", () => {
    expect(parseSetupReply('sure {"setup": false}')).toBe(false);
  });

  it("returns true for string true", () => {
    expect(parseSetupReply('{"setup":"true"}')).toBe(true);
  });

  it("returns false for nonsense", () => {
    expect(parseSetupReply("nonsense")).toBe(false);
  });

  it("returns false for undefined", () => {
    expect(parseSetupReply(undefined)).toBe(false);
  });
});

describe("extendHook", () => {
  it("moves the start, joins the words, keeps the label and does not change the input object", () => {
    const setup = { n: 3, start: 62.0, end: 64.9, text: "Honestly I just propped it on the side of my cat's litter box.", allowed: true, canOpen: true };
    const result = extendHook(pick, 3, setup);
    expect(result).not.toBe(pick);
    expect(result.pieces[2].start).toBe(62.0);
    expect(result.pieces[2].words).toContain("Honestly I just propped it on the side of my cat's litter box.");
    expect(result.pieces[2].words).toContain("I wasn't sure how well it would work");
    expect(result.pieces[2].label).toBe("Hook");
    expect(pick.pieces[2].start).toBe(65.0);
    expect(pick.pieces[2].words).toBe("I wasn't sure how well it would work, but within the first day, I was very surprised by the results.");
  });

  it("returns same object when setup is falsy", () => {
    expect(extendHook(pick, 3, null)).toBe(pick);
    expect(extendHook(pick, 3, undefined)).toBe(pick);
  });

  it("returns same object when piece does not exist", () => {
    const setup = { n: 3, start: 62.0, end: 64.9, text: "x", allowed: true, canOpen: true };
    expect(extendHook(pick, 99, setup)).toBe(pick);
  });
});
