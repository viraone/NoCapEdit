import { describe, it, expect } from "vitest";
import { wordSwaps, swapWords, Swap } from "@/lib/coach/captionFix";

describe("wordSwaps", () => {
  it("returns empty array if heard is empty or null", () => {
    expect(wordSwaps("hello world", "")).toEqual([]);
    expect(wordSwaps("hello world", null)).toEqual([]);
    expect(wordSwaps("hello world", undefined)).toEqual([]);
  });

  it("returns empty array if no matching words", () => {
    expect(wordSwaps("hello world", "foo bar")).toEqual([]);
  });

  it("detects a single swap", () => {
    const caption = "it gets really worrible without stinking.";
    const heard = "it gets really horrible without stinking.";
    const result = wordSwaps(caption, heard);
    expect(result).toEqual([{ from: "worrible", to: "horrible" }]);
  });

  it("ignores missing words (1-for-0)", () => {
    const caption = "Odor has always been";
    const heard = "has always been";
    const result = wordSwaps(caption, heard);
    expect(result).toEqual([]);
  });

  it("ignores extra words (0-for-1)", () => {
    const caption = "I smell it now";
    const heard = "I smell it, now";
    // Note: "it," normalizes to "it", "now" normalizes to "now".
    // Caption: ["I", "smell", "it", "now"]
    // Heard: ["I", "smell", "it,", "now"] -> ["I", "smell", "it", "now"]
    // These are identical after normalization.
    // So no swaps.
    const result = wordSwaps(caption, heard);
    expect(result).toEqual([]);
  });
  
  it("ignores 2-for-1 differences", () => {
    const caption = "a b c d";
    const heard = "a x d";
    // Matches: a, d.
    // Gap caption: b, c (2 words). Gap heard: x (1 word).
    // Not 1-for-1.
    const result = wordSwaps(caption, heard);
    expect(result).toEqual([]);
  });

  it("returns empty if more than 3 swaps", () => {
    const caption = "a b c d e f g h";
    const heard = "a x c y e z g w";
    // Matches: a, c, e, g.
    // Gaps: b->x, d->y, f->z, h->w. 4 swaps.
    const result = wordSwaps(caption, heard);
    expect(result).toEqual([]);
  });
});

describe("swapWords", () => {
  it("replaces word in cue with words", () => {
    const cues = [
      {
        start: 0,
        end: 10,
        text: "hello worrible world",
        words: [
          { start: 0, end: 2, text: "hello" },
          { start: 2, end: 4, text: "worrible" },
          { start: 4, end: 6, text: "world" },
        ],
      },
    ];
    const span = { start: 2, end: 4 };
    const swaps: Swap[] = [{ from: "worrible", to: "horrible" }];
    
    const result = swapWords(cues, span, swaps);
    
    expect(result).not.toBe(cues);
    expect(result[0]).not.toBe(cues[0]);
    expect(result[0].text).toBe("hello horrible world");
    expect(result[0].words![1].text).toBe("horrible");
    expect(result[0].words![0].text).toBe("hello");
  });

  it("keeps punctuation and capitalization", () => {
    const cues = [
      {
        start: 0,
        end: 10,
        text: "Hello, Worrible!",
        words: [
          { start: 0, end: 2, text: "Hello," },
          { start: 2, end: 4, text: "Worrible!" },
        ],
      },
    ];
    const span = { start: 2, end: 4 };
    const swaps: Swap[] = [{ from: "worrible", to: "horrible" }];
    
    const result = swapWords(cues, span, swaps);
    
    expect(result[0].text).toBe("Hello, Horrible!");
    expect(result[0].words![1].text).toBe("Horrible!");
  });

  it("replaces word in cue without words if overlapping span", () => {
    const cues = [
      {
        start: 0,
        end: 10,
        text: "hello worrible world",
      },
    ];
    const span = { start: 2, end: 4 };
    const swaps: Swap[] = [{ from: "worrible", to: "horrible" }];
    
    const result = swapWords(cues, span, swaps);
    
    expect(result[0].text).toBe("hello horrible world");
  });

  it("returns same array if nothing changed", () => {
    const cues = [
      {
        start: 0,
        end: 10,
        text: "hello world",
        words: [
          { start: 0, end: 2, text: "hello" },
          { start: 2, end: 4, text: "world" },
        ],
      },
    ];
    const span = { start: 2, end: 4 };
    const swaps: Swap[] = [{ from: "foo", to: "bar" }];
    
    const result = swapWords(cues, span, swaps);
    
    expect(result).toBe(cues);
  });
});
