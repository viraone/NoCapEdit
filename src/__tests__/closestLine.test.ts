import { describe, it, expect } from "vitest";
import { closestFor, addPart, aboutSomeoneElse } from "@/lib/coach/closestLine";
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
    expect(aboutSomeoneElse("Helen and Bill have purchased and used a filter for Trudy's litter box.")).toBe(true);
  });

  it("returns false for a line with first-person words", () => {
    expect(aboutSomeoneElse("Today we are at Trudy's home.")).toBe(false);
  });

  it("returns false for a neutral line", () => {
    expect(aboutSomeoneElse("So this is being used for three cats.")).toBe(false);
  });

  it("returns false for It's", () => {
    expect(aboutSomeoneElse("It's used on the box.")).toBe(false);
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
      { start: 0, end: 2, text: "Helen and Bill have purchased and used a filter for Trudy's litter box." },
      { start: 10, end: 12, text: "It is used for three cats." },
    ];
    const given = {
      start: 0,
      end: 2,
      words: "Helen and Bill have purchased and used a filter for Trudy's litter box.",
      lacks: "test",
    };
    const result = closestFor("Why", linesWithIntro, [], given);
    expect(result).not.toBeNull();
    expect(result?.words).toBe("It is used for three cats.");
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
});
