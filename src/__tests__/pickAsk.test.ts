import { describe, expect, it, beforeEach } from "vitest";
import { usePickAsk, heardFacts, findOpening } from "@/lib/coach/pickAsk";

const LINES = [
  { start: 40, end: 45.5, text: "My friend has three cats." },
  { start: 47, end: 50, text: "She got this new kind of filter" },
  { start: 50.2, end: 53, text: "and it completely gets rid of the smell." },
  { start: 59, end: 61, text: "Yeah, it works." },
  { start: 70, end: 79, text: "The filter is powerful yet quiet." },
];

const TWO = {
  start: 47,
  end: 53,
  words: "She got this new kind of filter and it completely gets rid of the smell.",
};

describe("findOpening", () => {
  it("the line that starts nearest wins over one that only contains the time", () => {
    const lines = [
      { start: 40, end: 47.2, text: "A long line that ends late." },
      { start: 47.6, end: 50, text: "She got this new kind of filter." },
    ];
    expect(findOpening(lines, { at: "0:47" })).toEqual({ start: 47.6, end: 50, words: "She got this new kind of filter." });
    expect(findOpening(lines, { at: "0:44" })).toEqual({ start: 40, end: 47.2, words: "A long line that ends late." });
  });

  it("at 0:47 finds the line", () => {
    expect(findOpening(LINES, { at: "0:47" })).toEqual({
      start: 47,
      end: 50,
      words: "She got this new kind of filter",
    });
  });

  it("at 46 finds the line", () => {
    expect(findOpening(LINES, { at: 46 })).toEqual({
      start: 47,
      end: 50,
      words: "She got this new kind of filter",
    });
  });

  it("at 0:48 finds the line", () => {
    expect(findOpening(LINES, { at: "0:48" })).toEqual({
      start: 47,
      end: 50,
      words: "She got this new kind of filter",
    });
  });

  it("at 0:47 to 0:53 finds two lines", () => {
    expect(findOpening(LINES, { at: "0:47", to: "0:53" })).toEqual(TWO);
  });

  it("at 0:47 with words finds two lines", () => {
    expect(
      findOpening(LINES, {
        at: "0:47",
        words: "She got this new kind of filter and it completely gets rid of the smell.",
      })
    ).toEqual(TWO);
  });

  it("words only finds two lines", () => {
    expect(
      findOpening(LINES, {
        words: "she got this new kind of filter, and it completely gets rid of the smell",
      })
    ).toEqual(TWO);
  });

  it("words powerful yet quiet finds the last line", () => {
    expect(findOpening(LINES, { words: "powerful yet quiet" })).toEqual({
      start: 70,
      end: 79,
      words: "The filter is powerful yet quiet.",
    });
  });

  it("at 0:30 is refused", () => {
    expect(findOpening(LINES, { at: "0:30" })).toEqual({
      refused: "No line of the video starts at 0:30.",
    });
  });

  it("unknown words are refused", () => {
    expect(findOpening(LINES, { words: "nothing like this is said" })).toEqual({
      refused: "No line of the video says that.",
    });
  });

  it("empty entry is refused", () => {
    expect(findOpening(LINES, {})).toEqual({
      refused: "It suggested something that is not possible here yet.",
    });
  });

  it("no lines is refused", () => {
    expect(findOpening([], { at: 47 })).toEqual({
      refused: "The coach has not listened to this video yet.",
    });
  });

  it("too long line is refused", () => {
    expect(
      findOpening([{ start: 0, end: 20, text: "One very long line that never stops." }], { at: 0 })
    ).toEqual({
      refused: "That line is 20 s long, too long for an Opening.",
    });
  });
});

describe("heardFacts", () => {
  it("hasCaptions true returns empty", () => {
    expect(heardFacts(LINES, true)).toBe("");
  });

  it("empty lines returns empty", () => {
    expect(heardFacts([], false)).toBe("");
  });

  it("undefined lines returns empty", () => {
    expect(heardFacts(undefined, false)).toBe("");
  });

  it("contains WHAT IS SAID and lines", () => {
    const text = heardFacts(LINES, false);
    expect(text).toContain("WHAT IS SAID");
    expect(text).toContain("0:47 She got this new kind of filter");
    expect(text).toContain("1:10 The filter is powerful yet quiet.");
  });

  it("truncates long input", () => {
    const many = Array.from({ length: 400 }, (_, i) => ({
      start: i * 3,
      end: i * 3 + 2,
      text: "x".repeat(60),
    }));
    const text = heardFacts(many, false);
    expect(text.length).toBeLessThanOrEqual(6100);
    expect(text.endsWith("(the rest is left out)\n")).toBe(true);
  });
});

describe("usePickAsk store", () => {
  beforeEach(() => {
    usePickAsk.setState({ lines: {}, ask: null });
  });

  it("setLines stores and removes", () => {
    usePickAsk.getState().setLines("p1", LINES);
    expect(usePickAsk.getState().lines.p1).toHaveLength(5);
    usePickAsk.getState().setLines("p1", []);
    expect("p1" in usePickAsk.getState().lines).toBe(false);
  });

  it("request and take", () => {
    usePickAsk.getState().request({ projectId: "p1", start: 47, end: 50, words: "x" }, 1000);
    expect(usePickAsk.getState().take("p2", 1500)).toBeNull();
    expect(usePickAsk.getState().ask).not.toBeNull();
    expect(usePickAsk.getState().take("p1", 1500)).toEqual({
      projectId: "p1",
      start: 47,
      end: 50,
      words: "x",
      at: 1000,
    });
    expect(usePickAsk.getState().take("p1", 1600)).toBeNull();
  });

  it("stale ask is dropped", () => {
    usePickAsk.getState().request({ projectId: "p1", start: 47, end: 50, words: "x" }, 1000);
    expect(usePickAsk.getState().take("p1", 12000)).toBeNull();
    expect(usePickAsk.getState().ask).toBeNull();
  });

  it("forget clears ask", () => {
    usePickAsk.getState().request({ projectId: "p1", start: 47, end: 50, words: "x" }, 1000);
    usePickAsk.getState().forget();
    expect(usePickAsk.getState().ask).toBeNull();
  });
});
