import { describe, it, expect } from "vitest";
import { ensureStory } from "../../desktop/lib/storyAdd.mjs";

type Out = { pieces: { start: number; end: number; words: string; label?: string }[] };

const marked = [
  { n: 1, start: 26, end: 34, text: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media.", allowed: true, canOpen: true },
  { n: 2, start: 43, end: 50.6, text: "And altogether these are intended to neutralize both ammonia and fecal odors.", allowed: true, canOpen: true },
  { n: 3, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
  { n: 4, start: 91, end: 93, text: "It sounds a bit dramatic to talk about it,", allowed: true, canOpen: true },
  { n: 5, start: 93.1, end: 95.5, text: "but it was extremely noticeable to everyone in the house.", allowed: true, canOpen: true },
  { n: 6, start: 98, end: 101, text: "And overall, I was just very impressed by this product.", allowed: true, canOpen: true },
];

describe("ensureStory", () => {
  it("a) adds Why, Proof, Ending around Hook", () => {
    const pick = {
      pieces: [
        { start: 26, end: 34, words: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media." },
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 26,
      end: 75.6,
      words: "",
      checks: [{ id: "length", label: "Length", state: "fail", note: "" }]
    };
    
    const result = ensureStory(pick, marked, 30) as unknown as Out;
    
    const labels = result.pieces.map(p => p.label);
    expect(labels).toEqual(["Why", "Hook", "Proof", "Ending"]);
    
    const total = result.pieces.reduce((sum, p) => sum + (p.end - p.start), 0);
    expect(total).toBeLessThanOrEqual(30);
    
    const proofPiece = result.pieces.find(p => p.label === "Proof");
    expect(proofPiece).toBeDefined();
    expect(proofPiece!.words).toContain("noticeable");
    expect(proofPiece!.words).toContain("everyone");
  });

  it("b) drops overlapping piece when adding Proof", () => {
    const pick = {
      pieces: [
        { start: 26, end: 34, words: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media." },
        { start: 43, end: 50.6, words: "And altogether these are intended to neutralize both ammonia and fecal odors." },
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 26,
      end: 75.6,
      words: "",
      checks: [{ id: "length", label: "Length", state: "fail", note: "" }]
    };
    
    const result = ensureStory(pick, marked, 25) as unknown as Out;
    
    const labels = result.pieces.map(p => p.label);
    expect(labels).toEqual(["Why", "Hook", "Proof", "Ending"]);
    
    // The 43-50.6 piece should be gone
    const has43 = result.pieces.some(p => p.start >= 43 && p.end <= 50.6);
    expect(has43).toBe(false);
  });

  it("c) returns same object if no story found", () => {
    const openingOnlyMarked = [
      { n: 1, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true }
    ];
    
    const pick = {
      pieces: [
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 70.9,
      end: 75.6,
      words: "",
      checks: []
    };
    
    const result = ensureStory(pick, openingOnlyMarked, 30);
    expect(result).toBe(pick);
  });

  it("d) adds Why first and labels opening Hook when opening is not first", () => {
    const markedForD = [
      { n: 1, start: 26, end: 34, text: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media.", allowed: true, canOpen: true },
      { n: 2, start: 43, end: 50.6, text: "And altogether these are intended to neutralize both ammonia and fecal odors.", allowed: true, canOpen: true },
      { n: 3, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
      { n: 4, start: 91, end: 93, text: "It sounds a bit dramatic to talk about it,", allowed: true, canOpen: true },
      { n: 5, start: 93.1, end: 95.5, text: "but it was extremely noticeable to everyone in the house.", allowed: true, canOpen: true },
      { n: 6, start: 98, end: 101, text: "And overall, I was just very impressed by this product.", allowed: true, canOpen: true },
    ];

    const pick = {
      pieces: [
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Opening" }
      ],
      start: 70.9,
      end: 75.6,
      words: "",
      checks: [{ id: "length", label: "Length", state: "fail", note: "" }]
    };

    const result = ensureStory(pick, markedForD, 30) as unknown as Out;

    const whyPiece = result.pieces.find(p => p.label === "Why");
    expect(whyPiece).toBeDefined();
    // The Why piece comes from marked clause 26-34, padded by 0.15 on each side
    expect(whyPiece!.start).toBeCloseTo(25.85, 2);
    expect(whyPiece!.end).toBeCloseTo(34.15, 2);
    expect(whyPiece!.start).toBeLessThan(70.9);
    
    const openingPiece = result.pieces.find(p => p.start === 70.9 && p.end === 75.6);
    expect(openingPiece).toBeDefined();
    expect(openingPiece!.label).toBe("Hook");
    
    // Check order: Why piece is first in time
    expect(result.pieces[0].label).toBe("Why");
  });

  it("e) adds Proof and Ending from fill when findStory finds nothing", () => {
    const openingOnlyMarked = [
      { n: 1, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true }
    ];
    
    const pick = {
      pieces: [
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 70.9,
      end: 75.6,
      words: "",
      checks: []
    };

    const proofClause = { start: 80, end: 85, text: "It was extremely noticeable to everyone.", allowed: true };
    const endingClause = { start: 90, end: 95, text: "Overall, I was just very impressed.", allowed: true };

    const result = ensureStory(pick, openingOnlyMarked, 30, { Proof: proofClause, Ending: endingClause }) as unknown as Out;
    
    const labels = result.pieces.map(p => p.label);
    expect(labels).toEqual(["Hook", "Proof", "Ending"]);
    
    const proofPiece = result.pieces.find(p => p.label === "Proof");
    expect(proofPiece).toBeDefined();
    expect(proofPiece!.words).toContain("noticeable");
    
    const endingPiece = result.pieces.find(p => p.label === "Ending");
    expect(endingPiece).toBeDefined();
    expect(endingPiece!.words).toContain("impressed");
  });

  it("f) does not replace a found section with a fill clause", () => {
    const markedForF = [
      { n: 1, start: 26, end: 34, text: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media.", allowed: true, canOpen: true },
      { n: 2, start: 43, end: 50.6, text: "And altogether these are intended to neutralize both ammonia and fecal odors.", allowed: true, canOpen: true },
      { n: 3, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true },
      { n: 4, start: 91, end: 93, text: "It sounds a bit dramatic to talk about it,", allowed: true, canOpen: true },
      { n: 5, start: 93.1, end: 95.5, text: "but it was extremely noticeable to everyone in the house.", allowed: true, canOpen: true },
      { n: 6, start: 98, end: 101, text: "And overall, I was just very impressed by this product.", allowed: true, canOpen: true },
    ];

    const pick = {
      pieces: [
        { start: 26, end: 34, words: "So this Purifier has a little fan and then it has a pre -filter and then it has a little pack of odor filtration media." },
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 26,
      end: 75.6,
      words: "",
      checks: [{ id: "length", label: "Length", state: "fail", note: "" }]
    };

    const fillProof = { start: 100, end: 105, text: "Fill proof text.", allowed: true };
    
    const result = ensureStory(pick, markedForF, 30, { Proof: fillProof }) as unknown as Out;
    
    const proofPiece = result.pieces.find(p => p.label === "Proof");
    expect(proofPiece).toBeDefined();
    // Should contain text from marked clause 5 (93.1-95.5), not the fill clause
    expect(proofPiece!.words).toContain("noticeable");
    expect(proofPiece!.words).not.toContain("Fill proof text");
  });

  it("g) returns pick unchanged if fill is empty or undefined and nothing found", () => {
    const openingOnlyMarked = [
      { n: 1, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true }
    ];
    
    const pick = {
      pieces: [
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 70.9,
      end: 75.6,
      words: "",
      checks: []
    };
    
    const result1 = ensureStory(pick, openingOnlyMarked, 30, {});
    expect(result1).toBe(pick);

    const result2 = ensureStory(pick, openingOnlyMarked, 30, undefined);
    expect(result2).toBe(pick);
  });

  it("h) drops Ending if it starts before Proof", () => {
    const openingOnlyMarked = [
      { n: 1, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true }
    ];
    
    const pick = {
      pieces: [
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 70.9,
      end: 75.6,
      words: "",
      checks: []
    };

    const proofClause = { start: 120, end: 125, text: "Proof text.", allowed: true };
    const endingClause = { start: 100, end: 105, text: "Ending text.", allowed: true };

    const result = ensureStory(pick, openingOnlyMarked, 30, { Proof: proofClause, Ending: endingClause }) as unknown as Out;
    
    const labels = result.pieces.map(p => p.label);
    expect(labels).toContain("Proof");
    expect(labels).not.toContain("Ending");
  });

  it("i) keeps both Proof and Ending if Proof starts before Ending", () => {
    const openingOnlyMarked = [
      { n: 1, start: 70.9, end: 75.6, text: "This little air purifier really works to eliminate the litter box odor.", allowed: true, canOpen: true }
    ];
    
    const pick = {
      pieces: [
        { start: 70.9, end: 75.6, words: "This little air purifier really works to eliminate the litter box odor.", label: "Hook" }
      ],
      start: 70.9,
      end: 75.6,
      words: "",
      checks: []
    };

    const proofClause = { start: 100, end: 105, text: "Proof text.", allowed: true };
    const endingClause = { start: 120, end: 125, text: "Ending text.", allowed: true };

    const result = ensureStory(pick, openingOnlyMarked, 30, { Proof: proofClause, Ending: endingClause }) as unknown as Out;
    
    const labels = result.pieces.map(p => p.label);
    expect(labels).toContain("Proof");
    expect(labels).toContain("Ending");
  });
});
