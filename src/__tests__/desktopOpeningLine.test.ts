import { describe, it, expect } from "vitest";
import { worksLine, openOnWorksLine, namesProduct, nameLine } from "../../desktop/lib/openingLine.mjs";

describe("worksLine", () => {
  it("qualifies a valid works sentence", () => {
    const marked = [
      { n: 1, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
    ];
    const result = worksLine(marked);
    expect(result).not.toBeNull();
    expect(result?.text).toBe("This little air purifier really works to eliminate the litter box odor.");
  });

  it("does not qualify a sentence without a works verb", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "So this Purifier has a little fan and a pre-filter.", allowed: true, canOpen: true },
    ];
    const result = worksLine(marked);
    expect(result).toBeNull();
  });

  it("does not qualify a hedge sentence", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "These are intended to neutralize odors from the purifier.", allowed: true, canOpen: true },
    ];
    const result = worksLine(marked);
    expect(result).toBeNull();
  });

  it("does not qualify a question", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "Does this purifier work?", allowed: true, canOpen: true },
    ];
    const result = worksLine(marked);
    expect(result).toBeNull();
  });
});

describe("openOnWorksLine", () => {
  it("inserts the works sentence as a Hook piece when it is not among existing pieces", () => {
    const marked = [
      { n: 1, start: 26, end: 34, text: "First piece text.", allowed: true, canOpen: true },
      { n: 2, start: 43, end: 52, text: "Second piece text.", allowed: true, canOpen: true },
      { n: 3, start: 62, end: 71, text: "Third piece text.", allowed: true, canOpen: true },
      { n: 4, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 26,
      end: 71,
      words: "First piece text. … Second piece text. … Third piece text.",
      why: "",
      pieces: [
        { start: 26, end: 34, words: "First piece text.", label: "Opening" },
        { start: 43, end: 52, words: "Second piece text.", label: "Why" },
        { start: 62, end: 71, words: "Third piece text.", label: "Ending" },
      ],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    expect(result.pieces.length).toBeGreaterThanOrEqual(2);
    const hookPiece = result.pieces.find((p) => p.label === "Hook");
    expect(hookPiece).toBeDefined();
    expect(hookPiece?.words).toBe("This little air purifier really works to eliminate the litter box odor.");
    // Pieces should be in time order
    for (let i = 1; i < result.pieces.length; i++) {
      expect(result.pieces[i].start).toBeGreaterThanOrEqual(result.pieces[i - 1].end);
    }
    // Total <= 30
    const total = result.pieces.reduce((sum, p) => sum + (p.end - p.start), 0);
    expect(total).toBeLessThanOrEqual(30);
  });

  it("splits a piece that already holds the works sentence plus a following whole sentence", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "Intro.", allowed: true, canOpen: true },
      { n: 2, start: 10, end: 15, text: "The purifier works great.", allowed: true, canOpen: true },
      { n: 3, start: 15, end: 20, text: "It is amazing.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 0,
      end: 20,
      words: "Intro. … The purifier works great. It is amazing.",
      why: "",
      pieces: [
        { start: 0, end: 5, words: "Intro.", label: "Opening" },
        { start: 10, end: 20, words: "The purifier works great. It is amazing.", label: "Proof" },
      ],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    // The hook piece should be just the works sentence
    const hookPiece = result.pieces.find((p) => p.label === "Hook");
    expect(hookPiece).toBeDefined();
    expect(hookPiece?.words).toBe("The purifier works great.");
    // There should be another piece for the following sentence
    const otherPiece = result.pieces.find((p) => p.words === "It is amazing.");
    expect(otherPiece).toBeDefined();
  });

  it("labels the earliest piece as Opening when it is the hook", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "The purifier works great.", allowed: true, canOpen: true },
      { n: 2, start: 10, end: 15, text: "Later stuff.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 0,
      end: 15,
      words: "The purifier works great. … Later stuff.",
      why: "",
      pieces: [
        { start: 0, end: 5, words: "The purifier works great.", label: "Opening" },
        { start: 10, end: 15, words: "Later stuff.", label: "Why" },
      ],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    expect(result.pieces[0].label).toBe("Opening");
    expect(result.pieces.some((p) => p.label === "Hook")).toBe(false);
  });

  it("returns the same object when no qualifying clause exists", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "No product here.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 0,
      end: 5,
      words: "No product here.",
      why: "",
      pieces: [{ start: 0, end: 5, words: "No product here.", label: "Opening" }],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    expect(result).toBe(pick);
  });

  it("splits a piece holding the works sentence and keeps all preceding clauses in one piece", () => {
    const marked = [
      { n: 1, start: 62.0, end: 65.0, text: "honestly I just propped it.", allowed: true, canOpen: true },
      { n: 2, start: 65.1, end: 67.0, text: "I wasn't sure.", allowed: true, canOpen: true },
      { n: 3, start: 67.1, end: 71.0, text: "I was surprised.", allowed: true, canOpen: true },
      { n: 4, start: 71.1, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 62.0,
      end: 71.35,
      words: "honestly I just propped it. I wasn't sure. I was surprised.",
      why: "",
      pieces: [
        { start: 62.0, end: 71.35, words: "honestly I just propped it. I wasn't sure. I was surprised.", label: "Proof" },
      ],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    expect(result.pieces.length).toBe(2);
    
    const firstPiece = result.pieces[0];
    const hookPiece = result.pieces[1];
    
    expect(firstPiece.words).toBe("honestly I just propped it. I wasn't sure. I was surprised.");
    expect(hookPiece.label).toBe("Hook");
    expect(hookPiece.words).toBe("This little air purifier really works to eliminate the litter box odor.");
    
    // They do not overlap
    expect(firstPiece.end).toBeLessThanOrEqual(hookPiece.start);
  });

  it("keeps all whole clauses before the works sentence in one piece", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "First clause.", allowed: true, canOpen: true },
      { n: 2, start: 5, end: 10, text: "Second clause.", allowed: true, canOpen: true },
      { n: 3, start: 10, end: 15, text: "The purifier works great.", allowed: true, canOpen: true },
      { n: 4, start: 15, end: 20, text: "Third clause.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 0,
      end: 20,
      words: "First clause. Second clause. The purifier works great. Third clause.",
      why: "",
      pieces: [
        { start: 0, end: 20, words: "First clause. Second clause. The purifier works great. Third clause.", label: "Proof" },
      ],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    
    // Should have 3 pieces: Before, Hook, After
    expect(result.pieces.length).toBe(3);
    
    const beforePiece = result.pieces[0];
    const hookPiece = result.pieces[1];
    const afterPiece = result.pieces[2];
    
    expect(beforePiece.words).toBe("First clause. Second clause.");
    expect(hookPiece.label).toBe("Hook");
    expect(hookPiece.words).toBe("The purifier works great.");
    expect(afterPiece.words).toBe("Third clause.");
  });
});

describe("namesProduct", () => {
  it("returns true for text naming the product", () => {
    expect(namesProduct("Today we're unboxing the Purified Air Literbox Air Filter.")).toBe(true);
    expect(namesProduct("This little air purifier is here.")).toBe(true);
  });

  it("returns false for text not naming the product", () => {
    expect(namesProduct("It comes in a box.")).toBe(false);
  });
});

describe("nameLine", () => {
  it("returns the earliest qualifying clause when two qualify", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "This little air purifier is here.", allowed: true, canOpen: true },
      { n: 2, start: 6, end: 10, text: "The purifier works great.", allowed: true, canOpen: true },
    ];
    const result = nameLine(marked);
    expect(result).not.toBeNull();
    expect(result?.text).toBe("This little air purifier is here.");
  });

  it("skips a clause that is not allowed", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "This little air purifier is here.", allowed: false, canOpen: true },
    ];
    expect(nameLine(marked)).toBeNull();
  });

  it("skips a clause with canOpen false", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "This little air purifier is here.", allowed: true, canOpen: false },
    ];
    expect(nameLine(marked)).toBeNull();
  });

  it("skips a clause ending with ?", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "Is this the purifier?", allowed: true, canOpen: true },
    ];
    expect(nameLine(marked)).toBeNull();
  });

  it("skips a clause lasting more than 10 seconds", () => {
    const marked = [
      { n: 1, start: 0, end: 11, text: "This little air purifier is here.", allowed: true, canOpen: true },
    ];
    expect(nameLine(marked)).toBeNull();
  });

  it("skips a clause with no product name", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "It comes in a box.", allowed: true, canOpen: true },
    ];
    expect(nameLine(marked)).toBeNull();
  });

  it("returns null when none qualify", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "It comes in a box.", allowed: true, canOpen: true },
      { n: 2, start: 6, end: 10, text: "Another sentence.", allowed: true, canOpen: true },
    ];
    expect(nameLine(marked)).toBeNull();
  });

  it("returns null when marked is not an array", () => {
    expect(nameLine(null as unknown as never)).toBeNull();
    expect(nameLine(undefined as unknown as never)).toBeNull();
  });
});

describe("openOnWorksLine with explicit line", () => {
  it("uses the provided line as the opening piece when no works sentence exists", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "Today we're unboxing the Purified Air Literbox Air Filter.", allowed: true, canOpen: true },
      { n: 2, start: 10, end: 15, text: "Later stuff.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 0,
      end: 15,
      words: "Today we're unboxing the Purified Air Literbox Air Filter. … Later stuff.",
      why: "",
      pieces: [
        { start: 0, end: 5, words: "Today we're unboxing the Purified Air Literbox Air Filter.", label: "Opening" },
        { start: 10, end: 15, words: "Later stuff.", label: "Why" },
      ],
      checks: [],
      screenWords: "",
    };
    const line = marked[0];
    const result = openOnWorksLine(pick, marked, 30, line);
    expect(result.pieces[0].words).toBe("Today we're unboxing the Purified Air Literbox Air Filter.");
  });

  it("leaves the pick unchanged when called with three arguments on a list with no works sentence", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "Today we're unboxing the Purified Air Literbox Air Filter.", allowed: true, canOpen: true },
      { n: 2, start: 10, end: 15, text: "Later stuff.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 0,
      end: 15,
      words: "Today we're unboxing the Purified Air Literbox Air Filter. … Later stuff.",
      why: "",
      pieces: [
        { start: 0, end: 5, words: "Today we're unboxing the Purified Air Literbox Air Filter.", label: "Opening" },
        { start: 10, end: 15, words: "Later stuff.", label: "Why" },
      ],
      checks: [],
      screenWords: "",
    };
    const result = openOnWorksLine(pick, marked, 30);
    expect(result).toBe(pick);
  });

  it("relabels old Opening pieces to Why when explicit line starts before them", () => {
    const marked = [
      { n: 1, start: 0, end: 5, text: "Today we're unboxing the Purified Air Literbox Air Filter.", allowed: true, canOpen: true },
      { n: 2, start: 49, end: 55, text: "Old opener.", allowed: true, canOpen: true },
      { n: 3, start: 57, end: 61, text: "Why piece.", allowed: true, canOpen: true },
    ];
    const pick = {
      start: 49,
      end: 61,
      words: "Old opener. … Why piece.",
      why: "",
      pieces: [
        { start: 49, end: 55, words: "Old opener.", label: "Opening" },
        { start: 57, end: 61, words: "Why piece.", label: "Why" },
      ],
      checks: [],
      screenWords: "",
    };
    const line = marked[0];
    const result = openOnWorksLine(pick, marked, 30, line);
    expect(result.pieces.map((p) => p.label)).toEqual(["Opening", "Why", "Why"]);
    expect(result.pieces[0].words).toBe("Today we're unboxing the Purified Air Literbox Air Filter.");
  });
});
