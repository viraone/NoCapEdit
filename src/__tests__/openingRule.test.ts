import { describe, it, expect } from "vitest";
import { openingRule, RuleLine } from "@/lib/coach/openingRule";

describe("openingRule", () => {
  it("returns met true for a good opening", () => {
    const lines: RuleLine[] = [
      { start: 0, end: 2, text: "This little purifier really works." },
    ];
    const result = openingRule(lines);
    expect(result.met).toBe(true);
    expect(result.closest).toEqual([]);
  });

  it("returns met false and correct closest for complex case", () => {
    const lines: RuleLine[] = [
      { start: 0, end: 3, text: "Well, we have two cats." },
      { start: 5, end: 7, text: "Odor has always been" },
      { start: 7, end: 9, text: "a problem here." },
      { start: 10, end: 13, text: "What do you think of the air filter?" },
      { start: 14, end: 20, text: "Now when I use the filter it doesn't smell" },
      { start: 20, end: 28, text: "and I forget the litter." },
    ];
    const result = openingRule(lines);
    expect(result.met).toBe(false);
    expect(result.closest.length).toBe(2);
    
    const first = result.closest[0];
    expect(first.words).toBe("Odor has always been a problem here.");
    expect(first.start).toBe(5);
    expect(first.end).toBe(9);
    expect(first.breaks).toEqual(["does not name the product", "does not say it works"]);

    const second = result.closest[1];
    expect(second.start).toBe(14);
    expect(second.end).toBe(28);
    expect(second.breaks).toEqual([
      "does not say it works",
      "longer than 10 s (14 s)",
    ]);
  });

  it("agrees with the pick card: a line with 'filter' and 'gets rid of' meets the rule", () => {
    const lines: RuleLine[] = [
      { start: 0, end: 3, text: "Well, we have two cats." },
      {
        start: 46,
        end: 52,
        text: "So apparently she got this new type of filter that attaches to the top of the covered litter box, completely gets rid of the smell.",
      },
    ];
    const result = openingRule(lines);
    expect(result.met).toBe(true);
    expect(result.closest).toEqual([]);
  });

  it("returns met false and empty closest for empty input", () => {
    const result = openingRule([]);
    expect(result.met).toBe(false);
    expect(result.closest).toEqual([]);
  });

  it("handles sentences ending in the middle of a caption line", () => {
    const lines: RuleLine[] = [
      {
        start: 0,
        end: 4,
        text: "two boxes. So",
        words: [
          { start: 0, end: 1, text: "two" },
          { start: 1, end: 2, text: "boxes." },
          { start: 3, end: 4, text: "So" },
        ],
      },
      {
        start: 5,
        end: 9,
        text: "odor stays here.",
        words: [
          { start: 5, end: 6, text: "odor" },
          { start: 6, end: 7, text: "stays" },
          { start: 7, end: 9, text: "here." },
        ],
      },
    ];
    const result = openingRule(lines);
    expect(result.met).toBe(false);
    expect(result.closest.length).toBe(1);
    expect(result.closest[0].words).toBe("So odor stays here.");
    expect(result.closest[0].start).toBe(3);
    expect(result.closest[0].end).toBe(9);
  });

  it("sorts candidates by duration first", () => {
    const lines: RuleLine[] = [
      { start: 0, end: 21, text: "The smell was in every single room." },
      { start: 22, end: 26, text: "The smell was bad." },
    ];
    const result = openingRule(lines);
    expect(result.met).toBe(false);
    expect(result.closest[0].start).toBe(22);
    expect(result.closest[1].start).toBe(0);
  });
});
