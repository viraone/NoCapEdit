import { describe, it, expect } from "vitest";
import {
  worthChecking,
  MISSED_SYSTEM,
  missedMessages,
  parseMissed,
  validMissedAsk
} from "../../desktop/lib/missedAsks.mjs";

describe("worthChecking", () => {
  it("returns false for non-strings", () => {
    expect(worthChecking(null)).toBe(false);
    expect(worthChecking(undefined)).toBe(false);
    expect(worthChecking(123)).toBe(false);
    expect(worthChecking({})).toBe(false);
  });

  it("returns true when trimmed length >= 400", () => {
    const msg = "a".repeat(400);
    expect(worthChecking(msg)).toBe(true);
  });

  it("returns false when trimmed length < 400 and lines < 5", () => {
    const msg = "short message";
    expect(worthChecking(msg)).toBe(false);
  });

  it("returns true when 5 or more non-empty lines", () => {
    const msg = "line1\nline2\nline3\nline4\nline5";
    expect(worthChecking(msg)).toBe(true);
  });

  it("ignores empty lines when counting", () => {
    const msg = "line1\n\nline2\n\nline3\n\nline4\n\nline5";
    expect(worthChecking(msg)).toBe(true);
  });

  it("returns false for 4 non-empty lines", () => {
    const msg = "line1\nline2\nline3\nline4";
    expect(worthChecking(msg)).toBe(false);
  });
});

describe("MISSED_SYSTEM", () => {
  it("is a string", () => {
    expect(typeof MISSED_SYSTEM).toBe("string");
  });

  it("contains key phrases", () => {
    expect(MISSED_SYSTEM).toContain("video producer");
    expect(MISSED_SYSTEM).toContain("JSON array");
    expect(MISSED_SYSTEM).toContain("Already reported");
  });

  it("covers bring back words facts", () => {
    expect(MISSED_SYSTEM).toContain("Bring back the words cut off at the start");
    expect(MISSED_SYSTEM).toContain("Bring back the words cut out at <time>");
    expect(MISSED_SYSTEM).toContain("Bring back the words cut off at the end");
  });

  it("covers cut by words removing captions", () => {
    expect(MISSED_SYSTEM).toContain("Cut the part ...");
    expect(MISSED_SYSTEM).toContain("Cut from ... to ...");
    expect(MISSED_SYSTEM).toContain("removes the captions of every word in that part");
  });

  it("covers vertical video bars", () => {
    expect(MISSED_SYSTEM).toContain("vertical video");
    expect(MISSED_SYSTEM).toContain("dark bars above and below it");
    expect(MISSED_SYSTEM).toContain("banner at the top");
    expect(MISSED_SYSTEM).toContain("captions low on the screen");
  });

  it("covers producer choice", () => {
    expect(MISSED_SYSTEM).toContain("either A or B");
    expect(MISSED_SYSTEM).toContain("the other one is not missing");
  });
});

describe("missedMessages", () => {
  it("builds system and user messages without refused", () => {
    const result = missedMessages("Make it pop", ["Cut silence"], undefined);
    expect(result).toHaveLength(2);
    expect(result[0].role).toBe("system");
    expect(result[0].content).toBe(MISSED_SYSTEM);
    expect(result[1].role).toBe("user");
    expect(result[1].content).toContain("The producer asked:\nMake it pop");
    expect(result[1].content).toContain("Steps in the plan:\n- Cut silence");
    expect(result[1].content).not.toContain("Already reported");
  });

  it("includes refused when provided", () => {
    const result = missedMessages("Ask", ["Step"], ["Nope"]);
    expect(result[1].content).toContain("Already reported:\n- Nope");
  });

  it("does not include refused section when empty array", () => {
    const result = missedMessages("Ask", ["Step"], []);
    expect(result[1].content).not.toContain("Already reported");
  });

  it("joins multiple steps with newlines", () => {
    const result = missedMessages("Ask", ["Step1", "Step2"], undefined);
    expect(result[1].content).toContain("- Step1\n- Step2");
  });
});

describe("parseMissed", () => {
  it("returns null for non-strings", () => {
    expect(parseMissed(null)).toBeNull();
    expect(parseMissed(123)).toBeNull();
    expect(parseMissed({})).toBeNull();
  });

  it("returns null when no brackets", () => {
    expect(parseMissed("no brackets here")).toBeNull();
  });

  it("returns null for bad JSON", () => {
    expect(parseMissed("[bad json]")).toBeNull();
  });

  it("returns null when parsed is not an array", () => {
    expect(parseMissed('{"asked":"a","why":"b"}')).toBeNull();
  });

  it("returns empty array for empty JSON array", () => {
    expect(parseMissed("[]")).toEqual([]);
  });

  it("extracts valid items", () => {
    const input = '[{"asked":"Zoom in","why":"App cannot zoom"}]';
    const result = parseMissed(input);
    expect(result).toEqual([{ asked: "Zoom in", why: "App cannot zoom" }]);
  });

  it("handles text around JSON array", () => {
    const input = 'Here is the result:\n```json\n[{"asked":"A","why":"B"}]\n```\nDone.';
    const result = parseMissed(input);
    expect(result).toEqual([{ asked: "A", why: "B" }]);
  });

  it("filters out items with missing or empty asked/why", () => {
    const input = '[{"asked":"A","why":"B"},{"asked":"","why":"C"},{"asked":"D","why":""},{"asked":"E"}]';
    const result = parseMissed(input);
    expect(result).toEqual([{ asked: "A", why: "B" }]);
  });

  it("returns null when array has items but none usable", () => {
    const input = '[{"asked":"","why":"B"},{"asked":"A","why":""}]';
    expect(parseMissed(input)).toBeNull();
  });

  it("trims and truncates asked to 160 chars", () => {
    const longAsked = "x".repeat(200);
    const input = `[{"asked":"  ${longAsked}  ","why":"B"}]`;
    const result = parseMissed(input);
    expect(result).not.toBeNull();
    expect(result![0].asked).toHaveLength(160);
    expect(result![0].asked).toBe("x".repeat(160));
  });

  it("trims and truncates why to 200 chars", () => {
    const longWhy = "y".repeat(250);
    const input = `[{"asked":"A","why":"  ${longWhy}  "}]`;
    const result = parseMissed(input);
    expect(result).not.toBeNull();
    expect(result![0].why).toHaveLength(200);
    expect(result![0].why).toBe("y".repeat(200));
  });

  it("limits to 12 items", () => {
    const items = Array.from({ length: 15 }, (_, i) => ({
      asked: `asked${i}`,
      why: `why${i}`
    }));
    const input = JSON.stringify(items);
    const result = parseMissed(input);
    expect(result).toHaveLength(12);
  });
});

describe("validMissedAsk", () => {
  it("returns true for a good ask", () => {
    const ask = {
      message: "Make it pop",
      steps: ["Cut silence", "Add captions"],
      refused: ["No zoom"]
    };
    expect(validMissedAsk(ask)).toBe(true);
  });

  it("returns false when message is missing", () => {
    const ask = {
      steps: ["Step"]
    };
    expect(validMissedAsk(ask)).toBe(false);
  });

  it("returns false when steps is empty", () => {
    const ask = {
      message: "Make it pop",
      steps: []
    };
    expect(validMissedAsk(ask)).toBe(false);
  });

  it("returns false when a step is not a string", () => {
    const ask = {
      message: "Make it pop",
      steps: ["Good", 123]
    };
    expect(validMissedAsk(ask)).toBe(false);
  });

  it("returns false when there are too many steps", () => {
    const steps = Array.from({ length: 41 }, (_, i) => `Step ${i}`);
    const ask = {
      message: "Make it pop",
      steps
    };
    expect(validMissedAsk(ask)).toBe(false);
  });

  it("returns false when refused is not an array", () => {
    const ask = {
      message: "Make it pop",
      steps: ["Step"],
      refused: "Nope"
    };
    expect(validMissedAsk(ask)).toBe(false);
  });
});
