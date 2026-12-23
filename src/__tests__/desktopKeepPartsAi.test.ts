import { describe, it, expect } from "vitest";
import {
  PARTS_MAX_TOKENS,
  PARTS_SYSTEM,
  validPartsAsk,
  partsMessages,
  parsePartsReply,
  trimMessages
} from "../../desktop/lib/keepPartsAi.mjs";

describe("keepPartsAi", () => {
  it("exports constants", () => {
    expect(PARTS_MAX_TOKENS).toBe(600);
    expect(typeof PARTS_SYSTEM).toBe("string");
  });

  describe("validPartsAsk", () => {
    const goodAsk = {
      sentences: [
        { n: 1, start: 0, end: 2.5, text: "Hello" },
        { n: 2, start: 2.5, end: 5.0, text: "World" }
      ],
      parts: ["Intro"],
      leaveOut: ["Outro"]
    };

    it("returns true for a good ask", () => {
      expect(validPartsAsk(goodAsk)).toBe(true);
    });

    it("returns false for no parts", () => {
      const ask = { ...goodAsk, parts: [] };
      expect(validPartsAsk(ask)).toBe(false);
    });

    it("returns false for a non-string part", () => {
      const ask = { ...goodAsk, parts: [123] };
      expect(validPartsAsk(ask)).toBe(false);
    });

    it("returns false for 401 sentences", () => {
      const sentences = Array.from({ length: 401 }, (_, i) => ({
        n: i + 1,
        start: i,
        end: i + 1,
        text: "test"
      }));
      const ask = { ...goodAsk, sentences };
      expect(validPartsAsk(ask)).toBe(false);
    });

    it("returns false for a target that is a string", () => {
      const ask = { ...goodAsk, target: "10" };
      expect(validPartsAsk(ask)).toBe(false);
    });

    it("returns true with a good again", () => {
      const ask = {
        ...goodAsk,
        again: {
          picks: [{ part: 1, first: 1, last: 2 }],
          total: 10
        }
      };
      expect(validPartsAsk(ask)).toBe(true);
    });

    it("returns false when again.total is a string", () => {
      const ask = {
        ...goodAsk,
        again: {
          picks: [{ part: 1, first: 1, last: 2 }],
          total: "10"
        }
      };
      expect(validPartsAsk(ask)).toBe(false);
    });

    it("returns false when again.picks has an item without last", () => {
      const ask = {
        ...goodAsk,
        again: {
          picks: [{ part: 1, first: 1 }],
          total: 10
        }
      };
      expect(validPartsAsk(ask)).toBe(false);
    });
  });

  describe("partsMessages", () => {
    const ask = {
      sentences: [
        { n: 1, start: 65.2, end: 67.9, text: "Hello world" },
        { n: 2, start: 8.3, end: 10.0, text: "Test" }
      ],
      parts: ["Part 1", "Part 2"],
      leaveOut: ["Item 1"],
      target: 10.4
    };

    it("formats messages correctly", () => {
      const msgs = partsMessages(ask);
      expect(msgs[0].role).toBe("system");
      expect(msgs[0].content).toBe(PARTS_SYSTEM);
      expect(msgs[1].role).toBe("user");
      
      const content = msgs[1].content;
      expect(content).toContain("Sentences:");
      expect(content).toContain("1. [1:05, 2.7 s] Hello world");
      expect(content).toContain("2. [0:08, 1.7 s] Test");
      
      expect(content).toContain("Parts to keep:");
      expect(content).toContain("1. Part 1");
      expect(content).toContain("2. Part 2");
      
      expect(content).toContain("Leave out:");
      expect(content).toContain("- Item 1");
      
      expect(content).toContain("Target length: about 10 seconds in all.");
    });

    it("handles empty leaveOut", () => {
      const askNoLeave = { ...ask, leaveOut: [] };
      const msgs = partsMessages(askNoLeave);
      expect(msgs[1].content).toContain("Leave out: nothing named.");
    });

    it("handles missing target", () => {
      const askNoTarget = { ...ask, target: undefined };
      const msgs = partsMessages(askNoTarget);
      expect(msgs[1].content).not.toContain("Target length:");
    });
  });

  describe("trimMessages", () => {
    const ask = {
      sentences: [
        { n: 1, start: 0, end: 2.5, text: "Hello" },
        { n: 2, start: 2.5, end: 5.0, text: "World" }
      ],
      parts: ["Intro"],
      leaveOut: [],
      target: 45,
      again: {
        picks: [{ part: 1, first: 1, last: 3 }],
        total: 57.2
      }
    };

    it("adds trim instructions to user message", () => {
      const msgs = trimMessages(ask);
      const content = msgs[1].content;
      expect(content.endsWith("Reply with only the JSON array.")).toBe(true);
      expect(content).toContain('Your first answer was: [{"part":1,"first":1,"last":3}]');
      expect(content).toContain("add up to 57 seconds");
      expect(content).toContain("about 45 seconds");
    });

    it("equals partsMessages when no again", () => {
      const askNoAgain = { ...ask, again: undefined };
      expect(trimMessages(askNoAgain)).toEqual(partsMessages(askNoAgain));
    });
  });

  describe("parsePartsReply", () => {
    it("parses valid reply", () => {
      const reply = '[{"part":1,"first":3,"last":5},{"part":2,"none":true}]';
      const res = parsePartsReply(reply, 2, 10);
      expect(res).toEqual({
        picks: [{ part: 1, first: 3, last: 5 }],
        none: [2]
      });
    });

    it("parses reply in fence", () => {
      const reply = 'Here you go:\n```json\n[{"part":1,"first":2,"last":2}]\n```';
      const res = parsePartsReply(reply, 3, 10);
      expect(res).toEqual({
        picks: [{ part: 1, first: 2, last: 2 }],
        none: [2, 3]
      });
    });

    it("ignores invalid items", () => {
      const reply = '[{"part":1,"first":0,"last":5},{"part":2,"first":1,"last":11},{"part":3,"first":6,"last":4}]';
      const res = parsePartsReply(reply, 3, 10);
      expect(res).toEqual({
        picks: [],
        none: [1, 2, 3]
      });
    });

    it("returns null for non-string", () => {
      expect(parsePartsReply(123, 2, 10)).toBeNull();
    });

    it("returns null for no array", () => {
      expect(parsePartsReply("sorry", 2, 10)).toBeNull();
    });
  });
});
