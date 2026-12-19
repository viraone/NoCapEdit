import { describe, it, expect } from "vitest";
import { offIds, rulesOffNote, withRulesOff } from "../../desktop/lib/rulesOff.mjs";

describe("offIds", () => {
  it("returns known ids, no duplicates", () => {
    expect(offIds(["interviewer", "opening", "interviewer"])).toEqual(["interviewer", "opening"]);
  });

  it("drops unknown ids", () => {
    expect(offIds(["interviewer", "unknown", "long"])).toEqual(["interviewer", "long"]);
  });

  it("returns [] for non-array", () => {
    expect(offIds("not an array")).toEqual([]);
    expect(offIds(null)).toEqual([]);
    expect(offIds(undefined)).toEqual([]);
    expect(offIds(123)).toEqual([]);
  });

  it("returns [] for empty array", () => {
    expect(offIds([])).toEqual([]);
  });
});

describe("rulesOffNote", () => {
  it("returns empty string for empty array", () => {
    expect(rulesOffNote([])).toBe("");
  });

  it("returns note for known ids", () => {
    const note = rulesOffNote(["interviewer", "opening"]);
    expect(note).toContain("The creator has switched OFF these rules");
    expect(note).toContain("- You may use lines spoken by the interviewer, including their introduction.");
    expect(note).toContain("- The Opening does not have to name the product or say it works.");
  });
});

describe("withRulesOff", () => {
  it("appends to the system message only", () => {
    const messages = [
      { role: "system", content: "Base system prompt" },
      { role: "user", content: "User message" },
    ];
    const result = withRulesOff(messages, ["long"]);
    expect(result[0].content).toContain("Base system prompt");
    expect(result[0].content).toContain("Pieces may be longer than 10 seconds.");
    expect(result[1].content).toBe("User message");
  });

  it("does not mutate input", () => {
    const messages = [
      { role: "system", content: "Base system prompt" },
      { role: "user", content: "User message" },
    ];
    const originalContent = messages[0].content;
    withRulesOff(messages, ["long"]);
    expect(messages[0].content).toBe(originalContent);
  });

  it("returns unchanged when ids is empty", () => {
    const messages = [
      { role: "system", content: "Base system prompt" },
      { role: "user", content: "User message" },
    ];
    const result = withRulesOff(messages, []);
    expect(result).toBe(messages);
  });
});
