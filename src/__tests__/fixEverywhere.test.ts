import { describe, it, expect } from "vitest";
import { wordFixes, findFixHits, applyFixHits } from "@/lib/captions/fixEverywhere";
import type { CaptionCue } from "@/lib/models/project";

function cue(id: string, start: number, end: number, text: string, words?: { text: string; start: number; end: number }[]): CaptionCue {
  return { id, start, end, text, words };
}

describe("wordFixes", () => {
  it("detects a single word change", () => {
    expect(wordFixes("Ann and Joe Smit", "Ann and Joe Smith")).toEqual([
      { from: "Smit", to: "Smith" },
    ]);
  });

  it("drops stopword changes", () => {
    expect(wordFixes("go to the park", "go too the park")).toEqual([]);
  });

  it("keeps a case-differing change when longer than 3 chars", () => {
    expect(wordFixes("the favorit song", "the favorite song")).toEqual([
      { from: "favorit", to: "favorite" },
    ]);
  });

  it("detects a multi-word merge", () => {
    expect(wordFixes("we love lit er box", "we love litter box")).toEqual([
      { from: "lit er", to: "litter" },
    ]);
  });
});

describe("findFixHits", () => {
  it("finds one hit, skipping the skip cue", () => {
    const cues: CaptionCue[] = [
      cue("c1", 0, 1, "Hello Smit, world"),
      cue("c2", 1, 2, "Smitten is fun"),
      cue("c3", 2, 3, "Smit here"),
    ];
    const hits = findFixHits(cues, "c3", [{ from: "Smit", to: "Smith" }], "text");
    expect(hits.length).toBe(1);
    expect(hits[0].cueId).toBe("c1");
    expect(hits[0].fixed).toBe("Hello Smith, world");
  });

  it("replaces a multi-word fix preserving punctuation", () => {
    const cues: CaptionCue[] = [cue("c1", 0, 1, "we love lit er box, too")];
    const hits = findFixHits(cues, "", [{ from: "lit er", to: "litter" }], "text");
    expect(hits.length).toBe(1);
    expect(hits[0].fixed).toBe("we love litter box, too");
  });
});

describe("applyFixHits", () => {
  it("updates text and matching words, keeping start/end", () => {
    const words = [
      { text: "Hello", start: 0, end: 0.5 },
      { text: "Smit,", start: 0.5, end: 1 },
      { text: "world", start: 1, end: 1.5 },
    ];
    const cues: CaptionCue[] = [cue("c1", 0, 1.5, "Hello Smit, world", words)];
    const hits = findFixHits(cues, "", [{ from: "Smit", to: "Smith" }], "text");
    applyFixHits(cues, hits, "text");
    expect(cues[0].text).toBe("Hello Smith, world");
    expect(cues[0].words![1].text).toBe("Smith,");
    expect(cues[0].words![1].start).toBe(0.5);
    expect(cues[0].words![1].end).toBe(1);
  });
});
