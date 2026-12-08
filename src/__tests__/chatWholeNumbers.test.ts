// @vitest-environment node
import { describe, it, expect } from "vitest";
import { videoNumbers, numberLines, type NumbersInput } from "../lib/coach/wholeNumbers";

function makeInput(overrides: Partial<NumbersInput> = {}): NumbersInput {
  return {
    duration: 10,
    vertical: false,
    pieces: [],
    cues: [],
    captionsShown: false,
    captionsY: 0.5,
    texts: [],
    loudness: null,
    step: 0.5,
    ...overrides,
  };
}

describe("videoNumbers", () => {
  it("returns zeros for empty input", () => {
    const result = videoNumbers(makeInput());
    expect(result.length).toBe(10);
    expect(result.pieceCount).toBe(0);
    expect(result.averagePiece).toBe(0);
    expect(result.longestPiece).toBe(0);
    expect(result.quiet).toEqual([]);
    expect(result.captionPercent).toBeNull();
    expect(result.wordsPerMinute).toBeNull();
    expect(result.hidden).toEqual([]);
    expect(result.soundMeasured).toBe(false);
  });

  it("calculates piece stats correctly", () => {
    const result = videoNumbers(
      makeInput({
        pieces: [
          { start: 0, end: 5 },
          { start: 5, end: 9 },
          { start: 9, end: 10 },
        ],
      })
    );
    expect(result.pieceCount).toBe(3);
    expect(result.averagePiece).toBe(3.3);
    expect(result.longestPiece).toBe(5.0);
  });

  it("detects quiet stretches below threshold", () => {
    // Mean of [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1] = 0.1
    // Threshold = 0.03. All bins are 0.1 which is NOT < 0.03. So no quiet.
    // Let's use a case where some are low.
    // Loudness: [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01] -> mean 0.01, thresh 0.003. None quiet.
    // Let's try: [0.5, 0.5, 0.01, 0.01, 0.01, 0.01, 0.5, 0.5]
    // Mean = (0.5+0.5+0.01*4+0.5+0.5)/8 = (1.0 + 0.04 + 1.0)/8 = 2.04/8 = 0.255
    // Threshold = 0.3 * 0.255 = 0.0765
    // Bins 2,3,4,5 are 0.01 < 0.0765.
    // Step 0.5. Start bin 2 -> 1.0s. End bin 6 -> 3.0s. Duration 2.0s >= 1.5s.
    const result = videoNumbers(
      makeInput({
        loudness: [0.5, 0.5, 0.01, 0.01, 0.01, 0.01, 0.5, 0.5],
        step: 0.5,
      })
    );
    expect(result.quiet).toEqual([{ start: 1.0, end: 3.0 }]);
  });

  it("filters out quiet stretches shorter than 1.5s", () => {
    // Loudness: [0.5, 0.01, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]
    // Mean = (0.5 + 0.01 + 0.5*6)/8 = (1.0 + 0.01 + 3.0)/8 = 4.01/8 = 0.50125
    // Threshold = 0.3 * 0.50125 = 0.150375
    // Bin 1 is 0.01 < 0.150375.
    // Start bin 1 -> 0.5s. End bin 2 -> 1.0s. Duration 0.5s < 1.5s.
    const result = videoNumbers(
      makeInput({
        loudness: [0.5, 0.01, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
        step: 0.5,
      })
    );
    expect(result.quiet).toEqual([]);
  });

  it("clips quiet stretches to duration", () => {
    // Loudness: [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01]
    // Mean 0.01, Thresh 0.003. All quiet.
    // Duration 10. Step 0.5. 8 bins -> 4.0s.
    // Wait, if duration is 10, and we have 8 bins of 0.5s, that's only 4s.
    // Let's make duration 4.
    // To make them quiet, we need values < 0.3 * mean.
    // If mean is 1.0, thresh is 0.3.
    // Let's use [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1] -> mean 0.1, thresh 0.03. 0.1 is not < 0.03.
    // Let's use [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01] -> mean 0.01, thresh 0.003. 0.01 is not < 0.003.
    // We need a mix or a different setup.
    // Let's use [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0] -> mean 0, thresh 0. 0 < 0 is false.
    // Let's use [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5] -> mean 0.5, thresh 0.15. 0.5 is not < 0.15.
    // Let's use [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01] but with a higher mean? No, mean is determined by the array.
    // The condition is `v < threshold`.
    // If all values are equal, `v < 0.3 * v` is `1 < 0.3` which is false.
    // So we need variation.
    // Let's use [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01] is bad.
    // Let's use [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01] with a different step? No.
    // Let's use [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01] and change the test expectation?
    // Or change the input to have some high values to raise the mean.
    // [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 10.0]
    // Mean = (0.07 + 10) / 8 = 1.25875. Thresh = 0.377625.
    // 0.01 < 0.377625 is true.
    // So bins 0-6 are quiet. Bin 7 is not.
    // Quiet span: start 0, end 7 * 0.5 = 3.5.
    // Duration 4. Clipped to 0-3.5. Length 3.5 >= 1.5.
    const result = videoNumbers(
      makeInput({
        duration: 4,
        loudness: [0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 10.0],
        step: 0.5,
      })
    );
    expect(result.quiet).toEqual([{ start: 0, end: 3.5 }]);
  });

  it("calculates caption percent and WPM", () => {
    // Duration 10.
    // Cue 1: 0-5, text "hello world" (2 words)
    // Cue 2: 5-10, text "foo bar baz" (3 words)
    // Union: 0-10. Covered 10s.
    // Percent: 100%.
    // Words: 5. WPM: (5/10)*60 = 30.
    const result = videoNumbers(
      makeInput({
        duration: 10,
        cues: [
          { start: 0, end: 5, text: "hello world" },
          { start: 5, end: 10, text: "foo bar baz" },
        ],
      })
    );
    expect(result.captionPercent).toBe(100);
    expect(result.wordsPerMinute).toBe(30);
  });

  it("handles overlapping cues for caption percent", () => {
    // Duration 10.
    // Cue 1: 0-6, text "a" (1 word)
    // Cue 2: 4-10, text "b" (1 word)
    // Union: 0-10. Covered 10s.
    // Percent: 100%.
    // Words: 2. WPM: (2/10)*60 = 12.
    const result = videoNumbers(
      makeInput({
        duration: 10,
        cues: [
          { start: 0, end: 6, text: "a" },
          { start: 4, end: 10, text: "b" },
        ],
      })
    );
    expect(result.captionPercent).toBe(100);
    expect(result.wordsPerMinute).toBe(12);
  });

  it("returns null for caption stats when no cues", () => {
    const result = videoNumbers(makeInput({ cues: [] }));
    expect(result.captionPercent).toBeNull();
    expect(result.wordsPerMinute).toBeNull();
  });

  it("detects hidden text in vertical video (top)", () => {
    // y=0.1, fontSize=0.1. Top edge = 0.1 - 0.05 = 0.05 < 0.148.
    const result = videoNumbers(
      makeInput({
        vertical: true,
        texts: [{ text: "Title", x: 0.5, y: 0.1, fontSize: 0.1 }],
      })
    );
    expect(result.hidden).toContain('"Title" sits under Instagram\'s top bar');
  });

  it("detects hidden text in vertical video (bottom)", () => {
    // y=0.8, fontSize=0.1. Bottom edge = 0.8 + 0.05 = 0.85 > 0.78.
    const result = videoNumbers(
      makeInput({
        vertical: true,
        texts: [{ text: "Footer", x: 0.5, y: 0.8, fontSize: 0.1 }],
      })
    );
    expect(result.hidden).toContain(
      '"Footer" sits behind Instagram\'s caption and buttons at the bottom'
    );
  });

  it("detects hidden captions in vertical video", () => {
    // captionsY = 0.76. 0.76 + 0.03 = 0.79 > 0.78.
    const result = videoNumbers(
      makeInput({
        vertical: true,
        captionsShown: true,
        captionsY: 0.76,
        cues: [{ start: 0, end: 1, text: "hi" }],
      })
    );
    expect(result.hidden).toContain(
      "The captions sit behind Instagram's caption and buttons at the bottom"
    );
  });

  it("does not detect hidden text in non-vertical video", () => {
    const result = videoNumbers(
      makeInput({
        vertical: false,
        texts: [{ text: "Title", x: 0.5, y: 0.1, fontSize: 0.1 }],
      })
    );
    expect(result.hidden).toEqual([]);
  });

  it("truncates long text in hidden messages", () => {
    const longText = "This is a very long text that should be truncated";
    const result = videoNumbers(
      makeInput({
        vertical: true,
        texts: [{ text: longText, x: 0.5, y: 0.1, fontSize: 0.1 }],
      })
    );
    const expected = `"${longText.slice(0, 30)}" sits under Instagram's top bar`;
    expect(result.hidden).toContain(expected);
  });

  it("deduplicates hidden messages", () => {
    const result = videoNumbers(
      makeInput({
        vertical: true,
        texts: [
          { text: "Dup", x: 0.5, y: 0.1, fontSize: 0.1 },
          { text: "Dup", x: 0.5, y: 0.1, fontSize: 0.1 },
        ],
      })
    );
    expect(result.hidden).toEqual([
      '"Dup" sits under Instagram\'s top bar',
    ]);
  });
});

describe("numberLines", () => {
  it("formats all lines correctly", () => {
    const numbers = {
      length: 52.0,
      pieceCount: 9,
      averagePiece: 5.8,
      longestPiece: 9.1,
      quiet: [{ start: 0, end: 4.5 }],
      captionPercent: 40,
      wordsPerMinute: 150,
      hidden: ["a", "b"],
      soundMeasured: true,
    };
    const lines = numberLines(numbers);
    expect(lines).toEqual([
      { label: "Length", value: "52.0 s" },
      { label: "Pieces", value: "9" },
      { label: "Average piece", value: "5.8 s" },
      { label: "Longest piece", value: "9.1 s" },
      { label: "Quiet stretches", value: "1 (4.5 s)" },
      { label: "Captions cover", value: "40%" },
      { label: "Speaking pace", value: "150 words a minute" },
      { label: "Hidden text", value: "2" },
    ]);
  });

  it("formats empty quiet and hidden", () => {
    const numbers = {
      length: 10.0,
      pieceCount: 0,
      averagePiece: 0,
      longestPiece: 0,
      quiet: [],
      captionPercent: null,
      wordsPerMinute: null,
      hidden: [],
      soundMeasured: true,
    };
    const lines = numberLines(numbers);
    expect(lines).toEqual([
      { label: "Length", value: "10.0 s" },
      { label: "Pieces", value: "0" },
      { label: "Average piece", value: "0.0 s" },
      { label: "Longest piece", value: "0.0 s" },
      { label: "Quiet stretches", value: "none" },
      { label: "Captions cover", value: "no captions" },
      { label: "Speaking pace", value: "no captions" },
      { label: "Hidden text", value: "none" },
    ]);
  });

  it("shows 'not measured' for quiet stretches when sound is not measured", () => {
    const numbers = {
      length: 10.0,
      pieceCount: 0,
      averagePiece: 0,
      longestPiece: 0,
      quiet: [],
      captionPercent: null,
      wordsPerMinute: null,
      hidden: [],
      soundMeasured: false,
    };
    const lines = numberLines(numbers);
    const quietLine = lines.find((l) => l.label === "Quiet stretches");
    expect(quietLine?.value).toBe("not measured");
  });

  it("shows 'none' for quiet stretches when sound is measured but no quiet found", () => {
    const numbers = {
      length: 10.0,
      pieceCount: 0,
      averagePiece: 0,
      longestPiece: 0,
      quiet: [],
      captionPercent: null,
      wordsPerMinute: null,
      hidden: [],
      soundMeasured: true,
    };
    const lines = numberLines(numbers);
    const quietLine = lines.find((l) => l.label === "Quiet stretches");
    expect(quietLine?.value).toBe("none");
  });
});
