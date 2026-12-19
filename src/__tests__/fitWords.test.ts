import { describe, it, expect } from "vitest";
import { fitWords } from "@/lib/coach/fitWords";

describe("fitWords", () => {
  it("moves a word whose middle is in the cut to the nearest part", () => {
    const before = { start: 10, end: 20 };
    const after = { start: 10, end: 20, cuts: [{ start: 14.8, end: 18 }] };
    
    const cues = [
      {
        start: 10,
        end: 20,
        text: "hello world",
        words: [
          { start: 14.4, end: 16.4, text: "hello" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    
    expect(result).not.toBe(cues);
    expect(result[0]).not.toBe(cues[0]);
    expect(result[0].words![0].start).toBe(14.4);
    expect(result[0].words![0].end).toBe(14.8);
    expect(result[0].start).toBe(14.4);
    expect(result[0].end).toBe(14.8);
  });

  it("adjusts short words near the end of a part", () => {
    const before = { start: 80, end: 83.6 };
    const after = { start: 80, end: 82.9 };
    
    const cues = [
      {
        start: 80,
        end: 83.6,
        text: "hello",
        words: [
          { start: 82.8, end: 83.57, text: "hello" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    
    expect(result[0].words![0].start).toBe(82.7);
    expect(result[0].words![0].end).toBe(82.9);
  });

  it("leaves words outside before untouched", () => {
    const before = { start: 10, end: 20 };
    const after = { start: 10, end: 20, cuts: [{ start: 14.8, end: 18 }] };
    
    const cues = [
      {
        start: 5,
        end: 8,
        text: "outside",
        words: [
          { start: 5, end: 8, text: "outside" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    expect(result).toBe(cues);
  });

  it("returns same array if nothing changed", () => {
    const before = { start: 10, end: 20 };
    const after = { start: 10, end: 20 };
    
    const cues = [
      {
        start: 10,
        end: 20,
        text: "hello",
        words: [
          { start: 10, end: 12, text: "hello" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    expect(result).toBe(cues);
  });

  it("adjusts non-belonging word near start edge", () => {
    const before = { start: 52.82, end: 70 };
    const after = { start: 52.24, end: 70 };
    
    const cues = [
      {
        start: 51.12,
        end: 52.42,
        text: "boxes.",
        words: [
          { start: 51.12, end: 52.42, text: "boxes." }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    
    expect(result[0].words![0].end).toBe(52.23);
    expect(result[0].words![0].start).toBe(51.12);
  });

  it("leaves word with middle inside after untouched", () => {
    const before = { start: 52.82, end: 70 };
    const after = { start: 52.24, end: 70 };
    
    const cues = [
      {
        start: 52.44,
        end: 52.82,
        text: "test",
        words: [
          { start: 52.44, end: 52.82, text: "test" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    expect(result).toBe(cues);
  });

  it("does not move anything if before equals after", () => {
    const before = { start: 52.82, end: 70 };
    const after = { start: 52.82, end: 70 };
    
    const cues = [
      {
        start: 51.12,
        end: 52.42,
        text: "boxes.",
        words: [
          { start: 51.12, end: 52.42, text: "boxes." }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    expect(result).toBe(cues);
  });

  it("lengthens a short word inside a kept part when after differs from before", () => {
    const before = { start: 52.82, end: 70.15 };
    const after = { start: 52.24, end: 69.95, cuts: [{ start: 55.86, end: 56.46 }] };
    
    const cues = [
      {
        start: 59.16,
        end: 59.21,
        text: "use",
        words: [
          { start: 59.16, end: 59.21, text: "use" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    
    expect(result[0].words![0].start).toBe(59.16);
    expect(result[0].words![0].end).toBe(59.36);
  });

  it("leaves a short word untouched if before equals after", () => {
    const before = { start: 52.24, end: 69.95, cuts: [{ start: 55.86, end: 56.46 }] };
    const after = { start: 52.24, end: 69.95, cuts: [{ start: 55.86, end: 56.46 }] };
    
    const cues = [
      {
        start: 59.16,
        end: 59.21,
        text: "use",
        words: [
          { start: 59.16, end: 59.21, text: "use" }
        ]
      }
    ];

    const result = fitWords(cues, before, after);
    expect(result).toBe(cues);
  });
});
