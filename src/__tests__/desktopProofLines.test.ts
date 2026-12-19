import { describe, it, expect } from "vitest";
import { proofMessages, parseProofReply } from "../../desktop/lib/proofLines.mjs";

describe("proofMessages", () => {
  it("builds system and user messages with numbered lines", () => {
    const lines = [
      { start: 0, end: 1, text: "Hello" },
      { start: 1, end: 2, text: "World" },
    ];
    const msgs = proofMessages(lines);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[1].content).toBe("1. Hello\n2. World");
  });
});

describe("parseProofReply", () => {
  const lines = [
    { start: 0, end: 1, text: "One" },
    { start: 1, end: 2, text: "Two" },
    { start: 2, end: 3, text: "Three" },
    { start: 3, end: 4, text: "Four" },
  ];

  it("parses a range and a single number", () => {
    const content = '{"proof": [[1, 2], 3]}';
    const result = parseProofReply(content, lines);
    expect(result).toEqual([
      { start: 0, end: 2, words: "One Two" },
      { start: 2, end: 3, words: "Three" },
    ]);
  });

  it("drops out of range entries", () => {
    const content = '{"proof": [[1, 5], [0, 1], [2, 2]]}';
    const result = parseProofReply(content, lines);
    expect(result).toEqual([
      { start: 1, end: 2, words: "Two" },
    ]);
  });

  it("returns [] for empty proof array", () => {
    const content = '{"proof": []}';
    const result = parseProofReply(content, lines);
    expect(result).toEqual([]);
  });

  it("returns null for bad JSON", () => {
    const content = 'not json';
    const result = parseProofReply(content, lines);
    expect(result).toBeNull();
  });
});
