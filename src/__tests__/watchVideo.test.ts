import { describe, it, expect } from "vitest";
import {
  spreadTimes,
  transcriptText,
  lengthRange,
  watchedLine,
  betweenTimes,
  mergeScenes,
  Scene,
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
    expect(lengthRange("review")).toEqual({ min: 15, max: 36 });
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
    expect(result).toBe("This video: A demo. Kind: review or demo, so aim for 15 to 36 seconds.");
  });
});

describe("betweenTimes", () => {
  it("returns [] for duration under 60", () => {
    expect(betweenTimes(59.9)).toEqual([]);
    expect(betweenTimes(0)).toEqual([]);
  });
  it("returns midpoints for duration >= 60", () => {
    const result = betweenTimes(131);
    expect(result[0]).toBe(5.5);
    expect(result[1]).toBe(15.5);
  });
  it("returns one fewer than spreadTimes", () => {
    const duration = 131;
    const spread = spreadTimes(duration);
    const between = betweenTimes(duration);
    expect(between.length).toBe(spread.length - 1);
  });
});

describe("lengthRange review widened", () => {
  it("review is 15 to 36, cat and fallback unchanged", () => {
    expect(lengthRange("review")).toEqual({ min: 15, max: 36 });
    expect(lengthRange("cat")).toEqual({ min: 7, max: 15 });
    expect(lengthRange(undefined)).toEqual({ min: 7, max: 30 });
  });
});

describe("mergeScenes", () => {
  it("merges and sorts scenes, keeping a on conflict", () => {
    const a: Scene[] = [
      { time: 10, shows: "x", tags: [] },
      { time: 0.5, shows: "y", tags: ["cat"] },
    ];
    const b: Scene[] = [
      { time: 5, shows: "z", tags: [] },
      { time: 10, shows: "dup", tags: [] },
    ];
    const result = mergeScenes(a, b);
    expect(result).toEqual([
      { time: 0.5, shows: "y", tags: ["cat"] },
      { time: 5, shows: "z", tags: [] },
      { time: 10, shows: "x", tags: [] },
    ]);
  });
  it("does not change its inputs", () => {
    const a: Scene[] = [{ time: 1, shows: "a", tags: [] }];
    const b: Scene[] = [{ time: 2, shows: "b", tags: [] }];
    const aCopy = JSON.parse(JSON.stringify(a));
    const bCopy = JSON.parse(JSON.stringify(b));
    mergeScenes(a, b);
    expect(a).toEqual(aCopy);
    expect(b).toEqual(bCopy);
  });
  it("empty lists give []", () => {
    expect(mergeScenes([], [])).toEqual([]);
  });
});
