import { describe, expect, it } from "vitest";
import { storyAskMessages, parseStoryReply, parseClosest } from "../../desktop/lib/storyAsk.mjs";

const clauses = [
  { start: 0, end: 5, text: "It has a fan and a filter.", allowed: true },
  { start: 6, end: 12, text: "Everyone noticed the difference.", allowed: true },
  { start: 13, end: 18, text: "Overall I am impressed.", allowed: true },
];

describe("storyAskMessages", () => {
  it("returns null when missing is empty", () => {
    expect(storyAskMessages(clauses, [], [])).toBeNull();
  });

  it("returns null when every clause is not allowed", () => {
    const notAllowed = clauses.map((c) => ({ ...c, allowed: false }));
    expect(storyAskMessages(notAllowed, [], ["Why"])).toBeNull();
  });

  it("returns null when every clause is too long", () => {
    const tooLong = clauses.map((c) => ({ ...c, end: c.start + 11 }));
    expect(storyAskMessages(tooLong, [], ["Why"])).toBeNull();
  });

  it("returns null when every clause overlaps a piece", () => {
    const pieces = [{ start: 0, end: 20 }];
    expect(storyAskMessages(clauses, pieces, ["Why"])).toBeNull();
  });

  it("keeps time order and numbers candidates from 1", () => {
    const result = storyAskMessages(clauses, [], ["Why", "Proof"]);
    expect(result).not.toBeNull();
    expect(result!.candidates).toHaveLength(3);
    expect(result!.messages[1].content).toContain("1. It has a fan and a filter.");
    expect(result!.messages[1].content).toContain("2. Everyone noticed the difference.");
    expect(result!.messages[1].content).toContain("3. Overall I am impressed.");
  });

  it("lists only qualifying clauses", () => {
    const mixed = [
      { start: 0, end: 5, text: "Good line.", allowed: true },
      { start: 6, end: 12, text: "Not allowed", allowed: false },
      { start: 13, end: 25, text: "Too long.", allowed: true },
      { start: 26, end: 30, text: "No punctuation", allowed: true },
      { start: 31, end: 35, text: "Overlaps piece.", allowed: true },
    ];
    const pieces = [{ start: 30, end: 36 }];
    const result = storyAskMessages(mixed, pieces, ["Why"]);
    expect(result).not.toBeNull();
    expect(result!.candidates).toHaveLength(1);
    expect(result!.candidates[0].text).toBe("Good line.");
  });

  it("system message mentions only missing names' definitions", () => {
    const result = storyAskMessages(clauses, [], ["Ending"]);
    expect(result).not.toBeNull();
    expect(result!.messages[0].content).toContain("Ending");
    expect(result!.messages[0].content).not.toContain("Why =");
    expect(result!.messages[0].content).not.toContain("Proof =");
    expect(result!.messages[0].content).toContain("never a downside, a doubt, a price or a shop-now push");
  });
});

describe("parseStoryReply", () => {
  it("parses plain JSON", () => {
    const result = parseStoryReply('{"Why": 1, "Proof": 2}', clauses, ["Why", "Proof"]);
    expect(result.Why).toBe(clauses[0]);
    expect(result.Proof).toBe(clauses[1]);
  });

  it("parses fenced JSON", () => {
    const result = parseStoryReply('```json\n{"Why": 1}\n```', clauses, ["Why"]);
    expect(result.Why).toBe(clauses[0]);
  });

  it("parses text around JSON", () => {
    const result = parseStoryReply('Sure: {"Why": 2}', clauses, ["Why"]);
    expect(result.Why).toBe(clauses[1]);
  });

  it("ignores null value", () => {
    const result = parseStoryReply('{"Why": null}', clauses, ["Why"]);
    expect(result.Why).toBeUndefined();
  });

  it("ignores out-of-range number", () => {
    const result = parseStoryReply('{"Why": 99}', clauses, ["Why"]);
    expect(result.Why).toBeUndefined();
  });

  it("ignores key not in missing", () => {
    const result = parseStoryReply('{"Proof": 1}', clauses, ["Why"]);
    expect(result.Proof).toBeUndefined();
  });

  it("keeps duplicate number for first section in order", () => {
    const result = parseStoryReply('{"Why": 1, "Proof": 1}', clauses, ["Why", "Proof"]);
    expect(result.Why).toBe(clauses[0]);
    expect(result.Proof).toBeUndefined();
  });

  it("returns {} for junk text", () => {
    expect(parseStoryReply("no json here", clauses, ["Why"])).toEqual({});
  });

  it("accepts string number", () => {
    const result = parseStoryReply('{"Why": "2"}', clauses, ["Why"]);
    expect(result.Why).toBe(clauses[1]);
  });

  it("still finds Proof when closest is present", () => {
    const result = parseStoryReply('{"Proof": 2, "closest": {"Why": {"line": 1, "lacks": "x"}}}', clauses, ["Proof"]);
    expect(result.Proof).toBe(clauses[1]);
  });
});

describe("parseClosest", () => {
  it("reads object entry", () => {
    const result = parseClosest('{"closest":{"Why":{"line":1,"lacks":"x"}}}', clauses, ["Why"]);
    expect(result.Why).toEqual({ start: 0, end: 5, words: "It has a fan and a filter.", lacks: "x" });
  });

  it("reads bare number entry", () => {
    const result = parseClosest('{"closest":{"Why":1}}', clauses, ["Why"]);
    expect(result.Why).toEqual({ start: 0, end: 5, words: "It has a fan and a filter.", lacks: "" });
  });

  it("ignores part not in missing", () => {
    const result = parseClosest('{"closest":{"Why":{"line":1,"lacks":"x"}}}', clauses, ["Proof"]);
    expect(result.Why).toBeUndefined();
  });

  it("ignores out-of-range line", () => {
    const result = parseClosest('{"closest":{"Why":{"line":99,"lacks":"x"}}}', clauses, ["Why"]);
    expect(result.Why).toBeUndefined();
  });

  it("returns {} for bad JSON", () => {
    expect(parseClosest("no json here", clauses, ["Why"])).toEqual({});
  });
});
