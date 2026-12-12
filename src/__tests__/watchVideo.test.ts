import { describe, it, expect } from "vitest";
import {
  spreadTimes,
  transcriptText,
  lengthRange,
  watchedLine,
} from "@/lib/coach/watchVideo";

describe("spreadTimes", () => {
  it("returns [] for duration <= 0", () => {
    expect(spreadTimes(0)).toEqual([]);
    expect(spreadTimes(-1)).toEqual([]);
  });
  it("returns [0] for duration < 2", () => {
    expect(spreadTimes(1)).toEqual([0]);
  });
  it("returns evenly spaced times rounded to 1 decimal", () => {
    const result = spreadTimes(10, 5);
    expect(result.length).toBeLessThanOrEqual(5);
    expect(result[0]).toBe(0.5);
    expect(result[result.length - 1]).toBe(9.5);
  });
});

describe("transcriptText", () => {
  it("formats cues correctly", () => {
    const cues = [
      { start: 0, text: "Hello" },
      { start: 65, text: "World" },
    ];
    const result = transcriptText(cues);
    expect(result).toBe("[0:00] Hello\n[1:05] World");
  });
  it("truncates long transcripts with ...", () => {
    const cues = Array.from({ length: 50 }, (_, i) => ({
      start: i * 10,
      text: `Line ${i}`,
    }));
    const max = 300;
    const result = transcriptText(cues, max);
    expect(result.length).toBeLessThanOrEqual(max);
    expect(result.startsWith("[0:00] Line 0")).toBe(true);
    expect(result.endsWith("[8:10] Line 49")).toBe(true);
    expect(result).toContain("...");
  });
});

describe("lengthRange", () => {
  it("returns correct ranges", () => {
    expect(lengthRange("cat")).toEqual({ min: 7, max: 15 });
    expect(lengthRange("review")).toEqual({ min: 15, max: 30 });
    expect(lengthRange(undefined)).toEqual({ min: 7, max: 30 });
  });
});

describe("watchedLine", () => {
  it("formats cat video line", () => {
    const result = watchedLine({ about: "A cute cat", kind: "cat" });
    expect(result).toBe("This video: A cute cat. Kind: cat clip, so aim for 7 to 15 seconds.");
  });
  it("formats review video line", () => {
    const result = watchedLine({ about: "A demo.", kind: "review" });
    expect(result).toBe("This video: A demo. Kind: review or demo, so aim for 15 to 30 seconds.");
  });
});
