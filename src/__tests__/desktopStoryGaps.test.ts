import { describe, expect, it } from "vitest";
import { storyGaps, againMessages, betterPick, pieceNumbers } from "../../desktop/lib/storyGaps.mjs";

const lines = [
  { n: 1, start: 5, end: 9, text: "The purified air is a bit different.", allowed: true, canOpen: true },
  { n: 2, start: 10, end: 25, text: "It looks like a takeout box.", allowed: true, canOpen: false },
  { n: 3, start: 26, end: 33, text: "This purifier has a little fan.", allowed: true, canOpen: true },
  { n: 4, start: 34, end: 43, text: "This is a bag of activated carbon.", allowed: true, canOpen: true },
  { n: 5, start: 65, end: 71, text: "I was very surprised by the results.", allowed: true, canOpen: true },
];
const scenes = [
  { time: 7, shows: "Purifier on a litter box", tags: ["product_still"] },
  { time: 17, shows: "Hands opening the unit", tags: ["product_in_use"] },
  { time: 29, shows: "Hand on the vent", tags: ["product_in_use"] },
  { time: 38, shows: "Hand holding the filter", tags: ["product_in_use", "filter"] },
  { time: 68, shows: "Woman talking", tags: ["face"] },
];

describe("storyGaps", () => {
  it("A: returns opens and filter gaps", () => {
    const result = storyGaps([{ start: 5, end: 9 }, { start: 65, end: 71 }], lines, scenes);
    expect(result).toEqual([
      {
        id: "opens",
        note: "The first piece (at 0:05) does not show the product being handled. Start on one of these lines instead and keep only lines after it: 3, 4. The opening line must still name the subject and make sense to someone who has seen nothing else.",
      },
      {
        id: "filter",
        note: "No piece shows the filter. Keep one of these lines: 4.",
      },
    ]);
  });

  it("B: first piece is the one with smallest start even if out of order", () => {
    const result = storyGaps([{ start: 65, end: 71 }, { start: 5, end: 9 }, { start: 34, end: 43 }], lines, scenes);
    expect(result.map((g) => g.id)).toEqual(["opens"]);
  });

  it("C: no gaps when first piece has product_in_use and filter is covered", () => {
    const result = storyGaps([{ start: 26, end: 33 }, { start: 34, end: 43 }, { start: 65, end: 71 }], lines, scenes);
    expect(result).toEqual([]);
  });

  it("D: no gaps when first piece has filter (and product_in_use)", () => {
    const result = storyGaps([{ start: 34, end: 43 }], lines, scenes);
    expect(result).toEqual([]);
  });

  it("E: returns [] for empty or missing inputs", () => {
    expect(storyGaps([], lines, scenes)).toEqual([]);
    expect(storyGaps([{ start: 5, end: 9 }], [], scenes)).toEqual([]);
    expect(storyGaps([{ start: 5, end: 9 }], lines, undefined as unknown as { time: number; shows: string; tags: string[] }[])).toEqual([]);
  });

  it("F: no gaps when no line can open with wanted tags", () => {
    const lines2 = lines.map((l) => (l.n === 3 || l.n === 4 ? { ...l, canOpen: false } : l));
    const result = storyGaps([{ start: 5, end: 9 }, { start: 34, end: 43 }], lines2, scenes);
    expect(result).toEqual([]);
  });

  it("F2: a filter line that is not allowed is not offered", () => {
    const lines3 = lines.map((l) => (l.n === 4 ? { ...l, allowed: false } : l));
    const result = storyGaps([{ start: 26, end: 33 }], lines3, scenes);
    expect(result).toEqual([]);
  });
});

describe("againMessages", () => {
  it("G: appends to last user message and does not mutate input", () => {
    const messages = [
      { role: "system", content: "S" },
      { role: "user", content: "U" },
    ];
    const gaps = [
      { id: "filter" as const, note: "N1" },
      { id: "opens" as const, note: "N2" },
    ];
    const result = againMessages(messages, gaps);
    expect(result).toEqual([
      { role: "system", content: "S" },
      {
        role: "user",
        content:
          "U\n\nYour first pick had these problems:\n- N1\n- N2\nPick again and fix them. Change only what is needed: keep your other pieces when they still fit, keep a piece that states the result, and keep each piece under 10 seconds. Every other rule and the JSON format stay the same.",
      },
    ]);
    expect(messages[1].content).toBe("U");
  });

  it("G2: includes line numbers when pieces and lines are provided", () => {
    const messages = [
      { role: "system", content: "S" },
      { role: "user", content: "U" },
    ];
    const gaps = [
      { id: "filter" as const, note: "N1" },
      { id: "opens" as const, note: "N2" },
    ];
    const pieces = [{ start: 5, end: 9 }, { start: 65, end: 71 }];
    const result = againMessages(messages, gaps, pieces, lines);
    expect(result).toEqual([
      { role: "system", content: "S" },
      {
        role: "user",
        content:
          "U\n\nYour first pick had these problems:\n- N1\n- N2\nYour first pick used these lines: 1 | 5.\nPick again and fix them. Change only what is needed: keep your other pieces when they still fit, keep a piece that states the result, and keep each piece under 10 seconds. Every other rule and the JSON format stay the same.",
      },
    ]);
    expect(messages[1].content).toBe("U");
  });
});

describe("pieceNumbers", () => {
  it("returns correct line ranges", () => {
    expect(
      pieceNumbers([{ start: 65, end: 71 }, { start: 5, end: 9 }, { start: 26, end: 43 }], lines)
    ).toBe("1 | 3-4 | 5");
  });

  it("returns empty string when no overlap", () => {
    expect(pieceNumbers([{ start: 100, end: 110 }], lines)).toBe("");
  });

  it("returns empty string when pieces is undefined", () => {
    expect(pieceNumbers(undefined as unknown as { start: number; end: number }[], lines)).toBe("");
  });
});

describe("betterPick", () => {
  it("a second pick that drops pieces is not better", () => {
    const first = { pieces: [{ start: 5, end: 9 }, { start: 34, end: 43 }, { start: 65, end: 71 }], checks: [] };
    const two = { pieces: [{ start: 26, end: 33 }, { start: 34, end: 43 }], checks: [] };
    const three = { pieces: [{ start: 26, end: 33 }, { start: 34, end: 43 }, { start: 65, end: 71 }], checks: [] };
    expect(betterPick(first, two, lines, scenes)).toBe(false);
    expect(betterPick(first, three, lines, scenes)).toBe(true);
  });

  it("H: returns true when second has fewer gaps and no more fails", () => {
    const first = { pieces: [{ start: 5, end: 9 }, { start: 65, end: 71 }], checks: [] };
    const second = { pieces: [{ start: 26, end: 33 }, { start: 34, end: 43 }], checks: [] };
    expect(betterPick(first, second, lines, scenes)).toBe(true);
  });

  it("H: returns false when second has more fails", () => {
    const first = { pieces: [{ start: 5, end: 9 }, { start: 65, end: 71 }], checks: [] };
    const second = { pieces: [{ start: 26, end: 33 }, { start: 34, end: 43 }], checks: [{ state: "fail" }] };
    expect(betterPick(first, second, lines, scenes)).toBe(false);
  });

  it("H: returns false when second is equal to first", () => {
    const first = { pieces: [{ start: 5, end: 9 }, { start: 65, end: 71 }], checks: [] };
    const second = { pieces: [{ start: 5, end: 9 }, { start: 65, end: 71 }], checks: [] };
    expect(betterPick(first, second, lines, scenes)).toBe(false);
  });
});
