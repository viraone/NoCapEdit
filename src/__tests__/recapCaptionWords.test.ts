import { describe, it, expect } from "vitest";
import { currentWords } from "@/lib/recap/captionWords";
import type { CaptionCue } from "@/lib/models/project";

const makeCue = (id: string, text: string, start: number, end: number, words?: { text: string; start: number; end: number }[]): CaptionCue => ({
  id,
  text,
  start,
  end,
  words,
} as CaptionCue);

describe("currentWords", () => {
  it("keeps timings and shows new text when word count matches", () => {
    const originalWords = [
      { text: "Hello", start: 1.0, end: 1.5 },
      { text: "world", start: 1.5, end: 2.0 },
    ];
    const cue = makeCue("1", "Hello world", 1.0, 2.0, originalWords);
    const editedCue = { ...cue, text: "Hi there" };
    
    const result = currentWords([editedCue]);
    
    expect(result[0].words).toHaveLength(2);
    expect(result[0].words![0].text).toBe("Hi");
    expect(result[0].words![0].start).toBe(1.0);
    expect(result[0].words![0].end).toBe(1.5);
    expect(result[0].words![1].text).toBe("there");
    expect(result[0].words![1].start).toBe(1.5);
    expect(result[0].words![1].end).toBe(2.0);
  });

  it("spreads new words over cue duration when count differs", () => {
    const originalWords = [
      { text: "Hello", start: 1.0, end: 1.5 },
      { text: "world", start: 1.5, end: 2.0 },
    ];
    const cue = makeCue("1", "Hello world", 1.0, 2.0, originalWords);
    const editedCue = { ...cue, text: "One two three" };
    
    const result = currentWords([editedCue]);
    
    expect(result[0].words).toHaveLength(3);
    expect(result[0].words![0].text).toBe("One");
    expect(result[0].words![1].text).toBe("two");
    expect(result[0].words![2].text).toBe("three");
    
    // Check they stay inside start/end
    expect(result[0].words![0].start).toBeGreaterThanOrEqual(cue.start);
    expect(result[0].words![2].end).toBeLessThanOrEqual(cue.end);
  });

  it("has no words for an emptied caption", () => {
    const cue = makeCue("1", "Hello world", 1.0, 2.0, [
      { text: "Hello", start: 1.0, end: 1.5 },
      { text: "world", start: 1.5, end: 2.0 },
    ]);
    const editedCue = { ...cue, text: "" };
    
    const result = currentWords([editedCue]);
    
    expect(result[0].words).toHaveLength(0);
  });

  it("does not modify the input", () => {
    const originalWords = [
      { text: "Hello", start: 1.0, end: 1.5 },
      { text: "world", start: 1.5, end: 2.0 },
    ];
    const cue = makeCue("1", "Hello world", 1.0, 2.0, originalWords);
    const input = [cue];
    
    currentWords(input);
    
    expect(input[0].text).toBe("Hello world");
    expect(input[0].words).toBe(originalWords);
    expect(input[0].words![0].text).toBe("Hello");
  });
});
