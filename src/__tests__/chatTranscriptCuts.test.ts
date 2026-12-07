import { describe, it, expect } from "vitest";
import {
  wordList,
  findPhraseRanges,
  fillerRanges,
  pauseRanges,
  mergeRanges,
  totalLength,
} from "@/lib/chat/transcriptCuts";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";

function makeClip(name: string, inPoint: number, outPoint: number, speed = 1): Clip {
  const c = createClip({
    assetId: `asset-${name}`,
    name,
    duration: outPoint,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  c.inPoint = inPoint;
  c.outPoint = outPoint;
  c.speed = speed;
  return c;
}

function makeProject(cues: CaptionCue[]): VideoProject {
  const clips = [makeClip("moment-1", 0, 10)];
  return createProject({ clips, cues });
}

describe("wordList", () => {
  it("uses word timings when present", () => {
    const cues: CaptionCue[] = [
      {
        id: "c1",
        start: 0,
        end: 2,
        text: "one two",
        words: [
          { text: "one", start: 0.1, end: 0.5 },
          { text: "two", start: 1.2, end: 1.8 },
        ],
      },
    ];
    const p = makeProject(cues);
    const words = wordList(p);
    expect(words).toHaveLength(2);
    expect(words[0].start).toBe(0.1);
    expect(words[0].end).toBe(0.5);
    expect(words[1].start).toBe(1.2);
    expect(words[1].end).toBe(1.8);
  });

  it("spreads words evenly when no word timings", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 2, text: "one two" },
    ];
    const p = makeProject(cues);
    const words = wordList(p);
    expect(words).toHaveLength(2);
    expect(words[0].start).toBe(0);
    expect(words[0].end).toBe(1);
    expect(words[1].start).toBe(1);
    expect(words[1].end).toBe(2);
  });

  it("normalizes text stripping punctuation and case", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "Hello, don't" },
    ];
    const p = makeProject(cues);
    const words = wordList(p);
    expect(words[0].norm).toBe("hello");
    expect(words[1].norm).toBe("don't");
  });
});

describe("findPhraseRanges", () => {
  it("finds a 2-word phrase across a cue boundary", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "hello" },
      { id: "c2", start: 1, end: 2, text: "world" },
    ];
    const p = makeProject(cues);
    const ranges = findPhraseRanges(p, "hello world");
    expect(ranges).toHaveLength(1);
    expect(ranges[0].from).toBeCloseTo(0, 2);
    expect(ranges[0].to).toBeCloseTo(2.02, 2);
  });

  it("returns two ranges when phrase occurs twice", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "hello world" },
      { id: "c2", start: 2, end: 3, text: "hello world" },
    ];
    const p = makeProject(cues);
    const ranges = findPhraseRanges(p, "hello world");
    expect(ranges).toHaveLength(2);
  });

  it("returns [] when phrase absent", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "hello world" },
    ];
    const p = makeProject(cues);
    const ranges = findPhraseRanges(p, "foo bar");
    expect(ranges).toHaveLength(0);
  });

  it("returns [] for all-punctuation phrase", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "hello world" },
    ];
    const p = makeProject(cues);
    const ranges = findPhraseRanges(p, "!!!");
    expect(ranges).toHaveLength(0);
  });
});

describe("fillerRanges", () => {
  it("finds um and Uh but not umbrella", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "um" },
      { id: "c2", start: 2, end: 3, text: "Uh," },
      { id: "c3", start: 4, end: 5, text: "umbrella" },
    ];
    const p = makeProject(cues);
    const ranges = fillerRanges(p);
    expect(ranges).toHaveLength(2);
  });

  it("stretches a 0.1s um to 0.2s long", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 1, end: 1.1, text: "um" },
    ];
    const p = makeProject(cues);
    const ranges = fillerRanges(p);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].to - ranges[0].from).toBeCloseTo(0.2, 2);
  });
});

describe("pauseRanges", () => {
  it("returns a range for a 1.5s gap leaving exactly 0.3s", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "one" },
      { id: "c2", start: 2.5, end: 3, text: "two" },
    ];
    const p = makeProject(cues);
    const ranges = pauseRanges(p, 0.8, 0.3);
    expect(ranges).toHaveLength(1);
    expect(ranges[0].from).toBeCloseTo(1.15, 2);
    expect(ranges[0].to).toBeCloseTo(2.35, 2);
  });

  it("returns nothing for a 0.5s gap", () => {
    const cues: CaptionCue[] = [
      { id: "c1", start: 0, end: 1, text: "one" },
      { id: "c2", start: 1.5, end: 2, text: "two" },
    ];
    const p = makeProject(cues);
    const ranges = pauseRanges(p, 0.8, 0.3);
    expect(ranges).toHaveLength(0);
  });
});

describe("mergeRanges", () => {
  it("merges overlapping and near ranges, keeps far ones, sorts, does not mutate input", () => {
    const input = [
      { from: 5, to: 6 },
      { from: 1, to: 2 },
      { from: 2.04, to: 3 },
      { from: 10, to: 11 },
    ];
    const original = JSON.parse(JSON.stringify(input));
    const merged = mergeRanges(input, 0.05);
    expect(merged).toHaveLength(3);
    expect(merged[0]).toEqual({ from: 1, to: 3 });
    expect(merged[1]).toEqual({ from: 5, to: 6 });
    expect(merged[2]).toEqual({ from: 10, to: 11 });
    expect(input).toEqual(original);
  });
});

describe("totalLength", () => {
  it("sums lengths", () => {
    const ranges = [
      { from: 0, to: 1 },
      { from: 2, to: 2.5 },
    ];
    expect(totalLength(ranges)).toBeCloseTo(1.5, 2);
  });
});
