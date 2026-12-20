import { describe, expect, it } from "vitest";
import { plainNote, pickFacts, useCoachPick } from "@/lib/coach/pickForChat";
import type { BestPart } from "@/lib/chat/chatBridge";

const pick = (over: Partial<BestPart>): BestPart => ({
  start: 0,
  end: 20,
  why: "",
  words: "",
  pieces: [],
  checks: [],
  ...over,
});

describe("plainNote", () => {
  it("hook: piece N", () => {
    const result = plainNote("hook: piece 2");
    expect(result).toContain("piece 2");
  });

  it("hook starts on its setup line", () => {
    const result = plainNote("hook starts on its setup line");
    expect(result).toBe("The hook was made longer so it starts on the line that sets it up.");
  });

  it("opening: a line that names the product", () => {
    const result = plainNote("opening: a line that names the product");
    expect(result).toContain("The opening neither named the product nor said it works");
  });

  it("story: missing ...", () => {
    const result = plainNote("story: missing Why, Ending -> Why, Ending");
    expect(result).toContain("missing Why, Ending -> Why, Ending");
  });

  it("asked again: ...", () => {
    const result = plainNote("asked again: weak");
    expect(result).toContain("weak");
  });

  it("part lines: ... unchanged", () => {
    const result = plainNote("part lines: opening 1, works 2");
    expect(result).toBe("part lines: opening 1, works 2");
  });

  it("rules off: ... unchanged", () => {
    const result = plainNote("rules off: something");
    expect(result).toBe("rules off: something");
  });

  it("anything else unchanged", () => {
    const result = plainNote("random note");
    expect(result).toBe("random note");
  });
});

describe("pickFacts", () => {
  it("null returns empty string", () => {
    expect(pickFacts(null)).toBe("");
  });

  it("undefined returns empty string", () => {
    expect(pickFacts(undefined)).toBe("");
  });

  it("pick with no pieces returns empty string", () => {
    expect(pickFacts(pick({}))).toBe("");
  });

  it("formats pieces correctly", () => {
    const p = pick({
      pieces: [
        { start: 70, end: 79, label: "Hook", words: "The purifier is a powerful yet quiet unit." },
        { start: 20, end: 26, label: "Why", words: "A fan pulls the air through carbon." },
      ],
      why: "It names the product.",
      notes: ["hook: piece 2", "opening: a line that names the product"],
    });
    const text = pickFacts(p);
    expect(text.startsWith("\nCOACH'S PICK")).toBe(true);
    expect(text).toContain('1. Opening (the hook, played first) 1:10-1:19 "The purifier is a powerful yet quiet unit."');
    expect(text).toContain('DOES NOT MEET THE RULE "The Opening names the product and says it works." It does not say the product works.');
    expect(text).toContain("2. How it works 0:20-0:26");
    expect(text).toContain("The coach's own reason: It names the product.");
    expect(text).toContain("How the coach got there:");
    expect(text).toContain("- The model chose piece 2");
    expect(text.endsWith("\n")).toBe(true);
  });

  it("Hook piece with valid words has no rule violation", () => {
    const p = pick({
      pieces: [
        { start: 0, end: 10, label: "Hook", words: "She got this new filter. Yeah, it works." },
      ],
    });
    const text = pickFacts(p);
    expect(text).not.toContain('DOES NOT MEET THE RULE "The Opening');
  });

  it("cuts long words with ellipsis", () => {
    const longWords = "a".repeat(400);
    const p = pick({
      pieces: [
        { start: 0, end: 10, label: "Hook", words: longWords },
      ],
    });
    const text = pickFacts(p);
    expect(text).toContain("…");
  });

  it("total text never exceeds 2500 chars", () => {
    const pieces = Array.from({ length: 30 }, (_, i) => ({
      start: i * 10,
      end: i * 10 + 9,
      label: "Hook",
      words: "a".repeat(200),
    }));
    const p = pick({ pieces });
    const text = pickFacts(p);
    expect(text.length).toBeLessThanOrEqual(2500);
  });
});

describe("useCoachPick store", () => {
  it("set and remove", () => {
    const pickA = pick({ why: "test" });
    useCoachPick.getState().set("p1", pickA);
    expect(useCoachPick.getState().picks.p1).toBe(pickA);
    useCoachPick.getState().set("p1", null);
    expect("p1" in useCoachPick.getState().picks).toBe(false);
  });
});
