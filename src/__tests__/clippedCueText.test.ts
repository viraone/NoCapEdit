import { describe, expect, it } from "vitest";
import { cuesForRange } from "@/lib/edit/reelMaker";
import type { CaptionCue } from "@/lib/models/project";

const S: CaptionCue = {
  id: "s",
  start: 0,
  end: 4,
  text: "one two three four",
  words: [
    { text: "one", start: 0, end: 1 },
    { text: "two", start: 1, end: 2 },
    { text: "three", start: 2, end: 3 },
    { text: "four", start: 3, end: 4 },
  ],
};

describe("cuesForRange", () => {
  it("clips to the first half", () => {
    const out = cuesForRange([S], 0, 2);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("one two");
    expect(out[0].words).toHaveLength(2);
  });

  it("clips to the second half and shifts times", () => {
    const out = cuesForRange([S], 2, 4);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("three four");
    expect(out[0].words).toEqual([
      { text: "three", start: 0, end: 1 },
      { text: "four", start: 1, end: 2 },
    ]);
  });

  it("drops translatedText when the text changes", () => {
    const t = { ...S, translatedText: "uno" };
    const out1 = cuesForRange([t], 0, 2);
    expect(out1).toHaveLength(1);
    expect(out1[0].translatedText).toBeUndefined();

    const out2 = cuesForRange([t], 0, 4);
    expect(out2).toHaveLength(1);
    expect(out2[0].translatedText).toBe("uno");
  });

  it("leaves out a cue whose words all fall outside", () => {
    const cue: CaptionCue = {
      id: "c",
      start: 0,
      end: 3,
      text: "one",
      words: [{ text: "one", start: 0, end: 1 }],
    };
    const out = cuesForRange([cue], 1.5, 3);
    expect(out).toHaveLength(0);
  });

  it("keeps a cue without words unchanged", () => {
    const cue: CaptionCue = {
      id: "c",
      start: 0,
      end: 4,
      text: "no words here",
    };
    const out = cuesForRange([cue], 0, 2);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("no words here");
    expect(out[0].words).toBeUndefined();
  });

  it("keeps text when word count mismatches", () => {
    const cue: CaptionCue = {
      ...S,
      text: "They fired me",
    };
    const out = cuesForRange([cue], 0, 3);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("They fired me");
  });
});
