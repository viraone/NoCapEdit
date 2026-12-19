import { describe, it, expect } from "vitest";
import { brokenRules } from "@/lib/coach/ruleCheck";

describe("brokenRules", () => {
  it("returns interviewer, opening, long in order for a long interviewer Opening", () => {
    const piece = {
      words: "We're here with John and Jane. They bought a thing.",
      seconds: 12,
      label: "Opening",
    };
    const result = brokenRules(piece);
    expect(result.map((b) => b.id)).toEqual(["interviewer", "opening", "long"]);
  });

  it("drops long when off includes long", () => {
    const piece = {
      words: "We're here with John and Jane. They bought a thing.",
      seconds: 12,
      label: "Opening",
    };
    const result = brokenRules(piece, ["long"]);
    expect(result.map((b) => b.id)).toEqual(["interviewer", "opening"]);
  });

  it("keeps price even when off includes price", () => {
    const piece = {
      words: "It costs $10.",
      seconds: 5,
    };
    const result = brokenRules(piece, ["price"]);
    expect(result.map((b) => b.id)).toContain("price");
  });

  it("returns empty for valid Hook", () => {
    const piece = {
      words: "This filter works.",
      seconds: 3,
      label: "Hook",
    };
    const result = brokenRules(piece);
    expect(result).toEqual([]);
  });

  it("returns health for asthma", () => {
    const piece = {
      words: "It helps with asthma.",
      seconds: 5,
    };
    const result = brokenRules(piece);
    expect(result.map((b) => b.id)).toContain("health");
  });
});
