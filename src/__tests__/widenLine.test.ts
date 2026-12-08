import { describe, expect, it } from "vitest";
import { widenLine, type CaptionCue } from "@/lib/coach/widenLine";

describe("widenLine", () => {
  it("widens backwards to include 'I am' from previous cue", () => {
    const cues: CaptionCue[] = [
      { start: 10, end: 11, text: "but I am a" },
      { start: 11, end: 12.25, text: "mom to a 14 year" },
      { start: 12.25, end: 13, text: "old Asian boy" },
    ];
    const line = { start: 11, end: 13, text: "mom to a 14 year old Asian boy" };
    const sentence = "I am a mom to a 14 year old Asian boy";
    const result = widenLine(cues, line, sentence);
    expect(result.start).toBeCloseTo(10.25, 2);
    expect(result.end).toBeCloseTo(13, 2);
    expect(result.text).toBe("I am a mom to a 14 year old Asian boy");
  });

  it("handles apostrophe in 'I'm'", () => {
    const cues: CaptionCue[] = [
      { start: 10, end: 11, text: "but I'm a" },
      { start: 11, end: 12.25, text: "mom to a 14 year" },
      { start: 12.25, end: 13, text: "old Asian boy" },
    ];
    const line = { start: 11, end: 13, text: "mom to a 14 year old Asian boy" };
    const sentence = "I am a mom to a 14 year old Asian boy";
    const result = widenLine(cues, line, sentence);
    expect(result.start).toBeCloseTo(10 + 1 / 3, 2);
    expect(result.end).toBeCloseTo(13, 2);
    expect(result.text.startsWith("I'm a mom")).toBe(true);
  });

  it("widens forwards to include 'he is' from next cue", () => {
    const cues: CaptionCue[] = [
      { start: 10, end: 11, text: "but I am a" },
      { start: 11, end: 12.25, text: "mom to a 14 year" },
      { start: 12.25, end: 13, text: "old Asian boy" },
      { start: 13, end: 14.5, text: "he is great" },
    ];
    const line = { start: 11, end: 13, text: "mom to a 14 year old Asian boy" };
    const sentence = "I am a mom to a 14 year old Asian boy he is";
    const result = widenLine(cues, line, sentence);
    expect(result.start).toBeCloseTo(10.25, 2);
    expect(result.end).toBeCloseTo(14, 2);
    expect(result.text.endsWith("boy he is")).toBe(true);
  });

  it("returns line unchanged if already fully inside", () => {
    const cues: CaptionCue[] = [
      { start: 10, end: 11, text: "but I am a" },
      { start: 11, end: 12.25, text: "mom to a 14 year" },
      { start: 12.25, end: 13, text: "old Asian boy" },
    ];
    const line = { start: 10, end: 13, text: "but I am a mom to a 14 year old Asian boy" };
    const sentence = "I am a mom to a 14 year old Asian boy";
    const result = widenLine(cues, line, sentence);
    expect(result).toEqual(line);
  });
});
