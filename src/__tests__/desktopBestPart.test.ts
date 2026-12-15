import { describe, it, expect } from "vitest";
import { validBestPartAsk, bestPartMessages, parseBestPartReply, sentenceLines } from "../../desktop/lib/bestPart.mjs";

const LINES = [
  { start: 0.0, end: 2.0, text: "Hello there." },
  { start: 2.0, end: 4.0, text: "This product is great." },
  { start: 4.0, end: 6.0, text: "It works well." },
  { start: 6.0, end: 8.0, text: "Buy it now." },
];

const ASK = { lines: LINES, min: 1, max: 10, about: "A product demo" };

describe("validBestPartAsk", () => {
  it("accepts a valid ask", () => {
    expect(validBestPartAsk(ASK)).toBe(true);
  });

  it("rejects empty lines", () => {
    expect(validBestPartAsk({ lines: [], min: 1, max: 10, about: "x" })).toBe(false);
  });

  it("rejects min > max", () => {
    expect(validBestPartAsk({ lines: LINES, min: 5, max: 2, about: "x" })).toBe(false);
  });

  it("rejects non-object", () => {
    expect(validBestPartAsk(null)).toBe(false);
    expect(validBestPartAsk("x")).toBe(false);
  });

  it("rejects bad line fields", () => {
    expect(validBestPartAsk({ lines: [{ start: -1, end: 2, text: "x" }], min: 1, max: 10, about: "x" })).toBe(false);
    expect(validBestPartAsk({ lines: [{ start: 0, end: 0, text: "x" }], min: 1, max: 10, about: "x" })).toBe(false);
    expect(validBestPartAsk({ lines: [{ start: 0, end: 2, text: "x".repeat(501) }], min: 1, max: 10, about: "x" })).toBe(false);
  });

  it("rejects bad min/max", () => {
    expect(validBestPartAsk({ lines: LINES, min: 0, max: 10, about: "x" })).toBe(false);
    expect(validBestPartAsk({ lines: LINES, min: 1, max: 601, about: "x" })).toBe(false);
  });

  it("rejects about too long", () => {
    expect(validBestPartAsk({ lines: LINES, min: 1, max: 10, about: "x".repeat(601) })).toBe(false);
  });

  it("accepts a valid ask with scenes", () => {
    expect(validBestPartAsk({ ...ASK, scenes: [{ time: 12, shows: "Hands open the purifier", tags: ["product_in_use", "filter"] }] })).toBe(true);
  });

  it("rejects scenes that is not an array", () => {
    expect(validBestPartAsk({ ...ASK, scenes: "x" })).toBe(false);
  });

  it("rejects a scene with negative time", () => {
    expect(validBestPartAsk({ ...ASK, scenes: [{ time: -1, shows: "a", tags: [] }] })).toBe(false);
  });

  it("rejects a scene without tags", () => {
    expect(validBestPartAsk({ ...ASK, scenes: [{ time: 1, shows: "a" }] })).toBe(false);
  });

  it("rejects more than 40 scenes", () => {
    const scenes = Array.from({ length: 41 }, (_, i) => ({ time: i, shows: "a", tags: [] }));
    expect(validBestPartAsk({ ...ASK, scenes })).toBe(false);
  });

  it("accepts an empty scenes array", () => {
    expect(validBestPartAsk({ ...ASK, scenes: [] })).toBe(true);
  });
});

describe("sentenceLines", () => {
  it("merges two fragments into one sentence", () => {
    const lines = [
      { start: 0, end: 2, text: "Hello" },
      { start: 2, end: 4, text: "there." },
    ];
    const result = sentenceLines(lines);
    expect(result.length).toBe(1);
    expect(result[0].text).toBe("Hello there.");
    expect(result[0].start).toBe(0);
    expect(result[0].end).toBe(4);
  });

  it("splits when adding next fragment exceeds 25s", () => {
    const lines = [
      { start: 0, end: 10, text: "First part." },
      { start: 10, end: 26, text: "Second part." },
    ];
    const result = sentenceLines(lines);
    expect(result.length).toBe(2);
    expect(result[0].text).toBe("First part.");
    expect(result[1].text).toBe("Second part.");
  });

  it("splits fragments at internal sentence boundaries", () => {
    const lines = [
      { start: 0, end: 2, text: "I put it on the" },
      { start: 2, end: 4, text: "litter box. I wasn't" },
      { start: 4, end: 5, text: "sure." },
    ];
    const result = sentenceLines(lines);
    expect(result.length).toBe(2);
    expect(result[0].text).toBe("I put it on the litter box.");
    expect(result[1].text).toBe("I wasn't sure.");
    expect(result[1].start).toBeGreaterThan(2);
    expect(result[1].start).toBeLessThan(4);
  });
});

describe("bestPartMessages", () => {
  it("builds system and user messages", () => {
    const msgs = bestPartMessages(ASK);
    expect(msgs[0].role).toBe("system");
    expect(msgs[1].role).toBe("user");
    expect(msgs[0].content).toContain("1");
    expect(msgs[0].content).toContain("10");
    expect(msgs[1].content).toContain("What the video is about: A product demo");
    expect(msgs[1].content).toContain("1 | 0.0-2.0 | Hello there.");
    expect(msgs[1].content).toContain("4 | 6.0-8.0 | Buy it now.");
  });

  it("marks risky claims with [CLAIM]", () => {
    const lines = [
      { start: 0, end: 2, text: "This is the best." },
      { start: 2, end: 4, text: "It cures asthma." },
    ];
    const ask = { lines, min: 1, max: 10, about: "x" };
    const msgs = bestPartMessages(ask);
    expect(msgs[1].content).toContain("[CLAIM]");
    expect(msgs[1].content).toContain("This is the best. [CLAIM]");
    expect(msgs[1].content).toContain("It cures asthma. [CLAIM]");
  });

  it("system message contains new cat/smell focus sentences", () => {
    const msgs = bestPartMessages(ASK);
    expect(msgs[0].content).toContain("not mainly about the product");
    expect(msgs[0].content).toContain("something happens");
  });
});

describe("parseBestPartReply", () => {
  it("parses a good reply", () => {
    const r = parseBestPartReply('{"first":1,"last":2,"why":"Strong start"}', ASK);
    expect(r).not.toBeNull();
    expect(r?.start).toBe(0);
    expect(r?.end).toBe(4);
    expect(r?.why).toBe("Strong start");
    expect(r?.words).toBe("Hello there. This product is great.");
  });

  it("parses a reply inside a code fence", () => {
    const r = parseBestPartReply('```json\n{"first":2,"last":3,"why":"Good"}\n```', ASK);
    expect(r).not.toBeNull();
    expect(r?.words).toBe("This product is great. It works well.");
  });

  it("shortens a too-long span", () => {
    const ask = { lines: LINES, min: 1, max: 2, about: "x" };
    const r = parseBestPartReply('{"first":1,"last":4,"why":"x"}', ask);
    expect(r).not.toBeNull();
    expect(r?.words).toBe("Hello there.");
    expect(r?.end).toBe(2);
  });

  it("extends a too-short span", () => {
    const ask = { lines: LINES, min: 4, max: 10, about: "x" };
    const r = parseBestPartReply('{"first":1,"last":1,"why":"x"}', ask);
    expect(r).not.toBeNull();
    expect(r?.words).toBe("Hello there. This product is great.");
  });

  it("returns null when impossible", () => {
    const ask = { lines: LINES, min: 20, max: 30, about: "x" };
    expect(parseBestPartReply('{"first":1,"last":1,"why":"x"}', ask)).toBeNull();
  });

  it("returns null for out-of-range numbers", () => {
    expect(parseBestPartReply('{"first":0,"last":2,"why":"x"}', ASK)).toBeNull();
    expect(parseBestPartReply('{"first":1,"last":5,"why":"x"}', ASK)).toBeNull();
    expect(parseBestPartReply('{"first":3,"last":2,"why":"x"}', ASK)).toBeNull();
  });

  it("does not overlap neighbour lines when padding", () => {
    const lines = [
      { start: 0.0, end: 2.0, text: "a." },
      { start: 2.0, end: 4.0, text: "b." },
      { start: 4.0, end: 6.0, text: "c." },
    ];
    const ask = { lines, min: 1, max: 10, about: "x" };
    const r = parseBestPartReply('{"first":2,"last":2,"why":"x"}', ask);
    expect(r).not.toBeNull();
    expect(r?.start).toBe(2.0);
    expect(r?.end).toBe(4);
  });

  it("returns null for bad JSON", () => {
    expect(parseBestPartReply("not json", ASK)).toBeNull();
    expect(parseBestPartReply(null, ASK)).toBeNull();
  });
});
