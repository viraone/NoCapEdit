import { describe, it, expect } from "vitest";
import { closestFor, addPart, aboutSomeoneElse, looksLikeInterviewer } from "@/lib/coach/closestLine";
import type { RuleLine } from "@/lib/coach/openingRule";

describe("closestFor", () => {
  const lines: RuleLine[] = [
    { start: 37, end: 39, text: "We have three cats." },
    { start: 47, end: 49, text: "So this is being used for three cats." },
    { start: 50, end: 52, text: "We have two litter boxes." },
  ];

  it("picks the 'used' sentence for Why when pieces overlap the first sentence", () => {
    const pieces = [{ start: 38, end: 39.5 }];
    const result = closestFor("Why", lines, pieces);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("So this is being used for three cats.");
  });

  it("picks the 'boxes' sentence for Why when the 'used' sentence is already in pieces", () => {
    const pieces = [
      { start: 38, end: 39.5 },
      { start: 47, end: 49 },
    ];
    const result = closestFor("Why", lines, pieces);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("We have two litter boxes.");
  });

  it("returns the given line unchanged if it does not overlap", () => {
    const pieces = [{ start: 38, end: 39.5 }];
    const given = {
      start: 47,
      end: 49,
      words: "So this is being used for three cats.",
      lacks: "test",
    };
    const result = closestFor("Why", lines, pieces, given);
    expect(result).toBe(given);
  });
});

describe("aboutSomeoneElse", () => {
  it("returns true for a line starting with two names", () => {
    expect(aboutSomeoneElse("Nora and Sam have purchased and used a filter for Pickles's litter box.")).toBe(true);
  });

  it("returns false for a line with first-person words", () => {
    expect(aboutSomeoneElse("Today we are at Pickles's home.")).toBe(false);
  });

  it("returns false for a neutral line", () => {
    expect(aboutSomeoneElse("So this is being used for three cats.")).toBe(false);
  });

  it("returns false for It's", () => {
    expect(aboutSomeoneElse("It's used on the box.")).toBe(false);
  });
});

describe("closestFor Ending", () => {
  it("prefers the last verdict line and sets lacks to empty string", () => {
    const lines: RuleLine[] = [
      { start: 10, end: 12, text: "And overall, I was just very impressed by this product." },
      { start: 13, end: 15, text: "To learn more, please visit us at PurifiedAir.com." },
    ];
    const result = closestFor("Ending", lines, []);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("And overall, I was just very impressed by this product.");
    expect(result?.lacks).toBe("");
  });

  it("falls back to last candidate with lacks 'may not be a verdict' when no verdict found", () => {
    const lines: RuleLine[] = [
      { start: 10, end: 12, text: "To learn more, please visit us at PurifiedAir.com." },
    ];
    const result = closestFor("Ending", lines, []);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("To learn more, please visit us at PurifiedAir.com.");
    expect(result?.lacks).toBe("may not be a verdict");
  });
});

describe("closestFor Proof", () => {
  it("chooses line with 'noticeable' over other lines", () => {
    const lines: RuleLine[] = [
      { start: 10, end: 12, text: "My friend has three cats." },
      { start: 13, end: 15, text: "It was extremely noticeable to everyone in the house." },
    ];
    const result = closestFor("Proof", lines, []);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("It was extremely noticeable to everyone in the house.");
  });
});

describe("closestFor", () => {
  const lines: RuleLine[] = [
    { start: 37, end: 39, text: "We have three cats." },
    { start: 47, end: 49, text: "So this is being used for three cats." },
    { start: 50, end: 52, text: "We have two litter boxes." },
  ];

  it("picks the 'used' sentence for Why when pieces overlap the first sentence", () => {
    const pieces = [{ start: 38, end: 39.5 }];
    const result = closestFor("Why", lines, pieces);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("So this is being used for three cats.");
  });

  it("picks the 'boxes' sentence for Why when the 'used' sentence is already in pieces", () => {
    const pieces = [
      { start: 38, end: 39.5 },
      { start: 47, end: 49 },
    ];
    const result = closestFor("Why", lines, pieces);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("We have two litter boxes.");
  });

  it("returns the given line unchanged if it does not overlap", () => {
    const pieces = [{ start: 38, end: 39.5 }];
    const given = {
      start: 47,
      end: 49,
      words: "So this is being used for three cats.",
      lacks: "test",
    };
    const result = closestFor("Why", lines, pieces, given);
    expect(result).toBe(given);
  });

  it("ignores a given line that is about someone else", () => {
    const linesWithIntro: RuleLine[] = [
      { start: 0, end: 2, text: "Nora and Sam have purchased and used a filter for Pickles's litter box." },
      { start: 10, end: 12, text: "It is used for three cats." },
    ];
    const given = {
      start: 0,
      end: 2,
      words: "Nora and Sam have purchased and used a filter for Pickles's litter box.",
      lacks: "test",
    };
    const result = closestFor("Why", linesWithIntro, [], given);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("It is used for three cats.");
  });
});

describe("looksLikeInterviewer", () => {
  it("returns true for intro with names and cat", () => {
    expect(looksLikeInterviewer("We're in the home of Nora and Sam and their cat Pickles, but Nora and Sam have purchased a filter.")).toBe(true);
  });

  it("returns true for 'I'm here with'", () => {
    expect(looksLikeInterviewer("I'm here with Nora today.")).toBe(true);
  });

  it("returns false for a normal statement", () => {
    expect(looksLikeInterviewer("Odor has always been a problem here. And now when I use the filter, I forget to change the litter.")).toBe(false);
  });
});

describe("addPart", () => {
  it("puts 'Why' between Hook and Proof", () => {
    const pieces = [
      { start: 0, end: 1, words: "hook", label: "Hook" },
      { start: 10, end: 11, words: "proof", label: "Proof" },
    ];
    const line = { start: 5, end: 6, words: "why", lacks: "" };
    const result = addPart(pieces, line, "Why");
    expect(result.map((p) => p.label)).toEqual(["Hook", "Why", "Proof"]);
  });

  it("sets closest to the line's lacks when lacks is non-empty", () => {
    const pieces: { start: number; end: number; words: string; label?: string; closest?: string }[] = [
      { start: 0, end: 1, words: "hook", label: "Hook" },
    ];
    const line = { start: 5, end: 6, words: "why", lacks: "says where or how it is used, not how it works" };
    const result = addPart(pieces, line, "Why");
    expect(result[1].closest).toBe("says where or how it is used, not how it works");
  });
});
