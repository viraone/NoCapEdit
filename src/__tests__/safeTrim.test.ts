import { describe, it, expect } from "vitest";
import { clipWords, safeEdge, type SourceWord } from "@/lib/edit/safeTrim";
import type { CaptionCue } from "@/lib/models/project";

describe("clipWords", () => {
  it("converts timeline words to source seconds and filters by range", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 3.8,
        end: 4.6,
        text: "sealed. To",
        words: [
          { text: "sealed.", start: 3.8, end: 4.2 },
          { text: "To", start: 4.3, end: 4.6 },
        ],
      },
    ];
    const clipStart = 0;
    const clip = { inPoint: 10, outPoint: 15, speed: 1 };
    const result = clipWords(cues, clipStart, clip);
    expect(result).toEqual([
      { text: "sealed.", from: 13.8, to: 14.2 },
      { text: "To", from: 14.3, to: 14.6 },
    ]);
  });

  it("handles speed 2", () => {
    const cues: CaptionCue[] = [
      {
        id: "1",
        start: 1.0,
        end: 2.0,
        text: "hello",
        words: [{ text: "hello", start: 1.0, end: 2.0 }],
      },
    ];
    const clipStart = 0;
    const clip = { inPoint: 5, outPoint: 15, speed: 2 };
    // timeline range: 0 to (15-5)/2 = 5. mid=1.5 is in range.
    // source from = 5 + (1.0 - 0) * 2 = 7
    // source to = 5 + (2.0 - 0) * 2 = 9
    const result = clipWords(cues, clipStart, clip);
    expect(result).toEqual([{ text: "hello", from: 7, to: 9 }]);
  });
});

describe("safeEdge", () => {
  const words: SourceWord[] = [
    { text: "sealed.", from: 13.8, to: 14.2 },
    { text: "To", from: 14.3, to: 14.6 },
  ];

  it("snaps out edge to nearest candidate within reach", () => {
    const result = safeEdge(14.15, "out", words, 15);
    expect(result.time).toBeCloseTo(14.23);
    expect(result.cuts).toBeNull();
  });

  it("returns cuts text when out edge lands inside a word and no snap", () => {
    const result = safeEdge(14.0, "out", words, 15, 0.1);
    expect(result.time).toBe(14.0);
    expect(result.cuts).toBe("sealed.");
  });

  it("leaves outward out edge unchanged", () => {
    const result = safeEdge(16, "out", words, 15);
    expect(result.time).toBe(16);
    expect(result.cuts).toBeNull();
  });

  it("snaps in edge to nearest candidate within reach", () => {
    // original = 13.5, time = 13.75 (inward, since 13.75 > 13.5)
    // candidates for "in": word.from - 0.03, clamped to >= original
    // word1: 13.8 - 0.03 = 13.77, max(13.77, 13.5) = 13.77
    // word2: 14.3 - 0.03 = 14.27, max(14.27, 13.5) = 14.27
    // nearest to 13.75 is 13.77, dist = 0.02 <= 0.2
    const result = safeEdge(13.75, "in", words, 13.5);
    expect(result.time).toBeCloseTo(13.77);
    expect(result.cuts).toBeNull();
  });

  it("leaves outward in edge unchanged", () => {
    const result = safeEdge(13.0, "in", words, 13.5);
    expect(result.time).toBe(13.0);
    expect(result.cuts).toBeNull();
  });
});
