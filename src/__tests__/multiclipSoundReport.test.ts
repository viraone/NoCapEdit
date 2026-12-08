import { describe, expect, it } from "vitest";
import { buildSoundReport, commonSpan, groupRecordings, mergeLaughs } from "@/lib/multiclip/soundReport";
import { ClipSound, LineUp, Laugh, SOUND_RATE } from "@/lib/multiclip/types";

function seededNoise(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return (s / 233280) * 2 - 1;
  };
}

function makeClip(id: string, amplitudes: { voice: number; pause: number; laugh: number }, seed: number): ClipSound {
  const duration = 60;
  const numSamples = duration * SOUND_RATE;
  const samples = new Float32Array(numSamples);
  const rng = seededNoise(seed);
  let peak = 0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / SOUND_RATE;
    const second = Math.floor(t);
    let amp = amplitudes.voice;

    if (second >= 10 && second <= 14) {
      amp = amplitudes.laugh;
    } else if (second >= 30 && second <= 31) {
      amp = amplitudes.laugh;
    } else if (second % 4 === 3) {
      amp = amplitudes.pause;
    }

    const sample = rng() * amp;
    samples[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }

  return { id, duration, samples, peak: 0.5 };
}

describe("multiclip soundReport", () => {
  const lineUp: LineUp = {
    referenceId: "a",
    offsets: { a: 0, b: 0, c: 0, d: 0 },
    unmatched: []
  };

  const boothAmps = { voice: 0.2, pause: 0.001, laugh: 0.02 };
  const roomAmps = { voice: 0.2, pause: 0.02, laugh: 0.18 };
  const poorAmps = { voice: 0.2, pause: 0.07, laugh: 0.18 };

  const clipA = makeClip("a", boothAmps, 1);
  const clipB = makeClip("b", boothAmps, 1);
  const clipC = makeClip("c", roomAmps, 2);
  const clipD = makeClip("d", poorAmps, 3);

  const clips = [clipA, clipB, clipC, clipD];
  const laughs: Laugh[] = [{ start: 10, end: 15 }, { start: 30, end: 32 }];

  it("groupRecordings groups identical clips and separates others", () => {
    const groups = groupRecordings(clips, lineUp);
    // Expect [["a","b"],["c"],["d"]] but order might vary slightly depending on iteration
    // The spec says: [["a","b"],["c"],["d"]]
    // Let's find the group containing "a"
    const groupWithA = groups.find(g => g.includes("a"));
    expect(groupWithA).toBeDefined();
    expect(groupWithA).toContain("b");
    expect(groupWithA).not.toContain("c");
    expect(groupWithA).not.toContain("d");

    const groupWithC = groups.find(g => g.includes("c"));
    expect(groupWithC).toBeDefined();
    expect(groupWithC).toEqual(["c"]);

    const groupWithD = groups.find(g => g.includes("d"));
    expect(groupWithD).toBeDefined();
    expect(groupWithD).toEqual(["d"]);
  });

  it("buildSoundReport produces correct report fields", () => {
    const groups = groupRecordings(clips, lineUp);
    const report = buildSoundReport(clips, lineUp, groups, laughs);

    // report.words points at the group containing "a"
    const wordsGroup = report.recordings[report.words].clipIds;
    expect(wordsGroup).toContain("a");

    // report.laughs points at the group ["c"]
    const laughsGroup = report.recordings[report.laughs].clipIds;
    expect(laughsGroup).toEqual(["c"]);

    // report.quieterDb between 10 and 25
    expect(report.quieterDb).toBeGreaterThanOrEqual(10);
    expect(report.quieterDb).toBeLessThanOrEqual(25);

    // report.longest equals {start:10,end:15}
    expect(report.longest).toEqual({ start: 10, end: 15 });

    // report.best and report.quietest are null (under 7 minutes)
    expect(report.best).toBeNull();
    expect(report.quietest).toBeNull();
  });

  it("commonSpan calculates correct span with offsets", () => {
    const lineUpOffset: LineUp = {
      referenceId: "a",
      offsets: { a: 0, c: -5 },
      unmatched: []
    };
    const span = commonSpan([clipA, clipC], lineUpOffset);
    expect(span).toEqual({ start: 0, end: 55 });
  });

  it("mergeLaughs merges overlapping or close laughs", () => {
    const input: Laugh[][] = [
      [{ start: 1, end: 3 }],
      [{ start: 3.5, end: 5 }, { start: 9, end: 10 }]
    ];
    const merged = mergeLaughs(input);
    expect(merged).toEqual([
      { start: 1, end: 5 },
      { start: 9, end: 10 }
    ]);
  });

  it("buildSoundReport handles partial clips and excludes them from words/laughs selection", () => {
    const durationLong = 100;
    const durationShort = 30;
    const numSamplesLong = durationLong * SOUND_RATE;
    const numSamplesShort = durationShort * SOUND_RATE;
    
    const rngLong = seededNoise(10);
    const samplesLong = new Float32Array(numSamplesLong);
    for (let i = 0; i < numSamplesLong; i++) {
      samplesLong[i] = rngLong() * 0.2;
    }
    const clipLong: ClipSound = { id: "long", duration: durationLong, samples: samplesLong, peak: 0.5 };

    const rngShort = seededNoise(20);
    const samplesShort = new Float32Array(numSamplesShort);
    for (let i = 0; i < numSamplesShort; i++) {
      samplesShort[i] = rngShort() * 0.001; // Very clean/quiet
    }
    const clipShort: ClipSound = { id: "short", duration: durationShort, samples: samplesShort, peak: 0.1 };

    const lineUpPartial: LineUp = {
      referenceId: "long",
      offsets: { long: 0, short: 0 },
      unmatched: []
    };
    
    const clipsPartial = [clipLong, clipShort];
    const groupsPartial = [["long"], ["short"]];
    const laughsPartial: Laugh[] = [];

    const report = buildSoundReport(clipsPartial, lineUpPartial, groupsPartial, laughsPartial);

    expect(report.end - report.start).toBe(100);
    expect(report.partial).toEqual([{ id: "short", from: 0, to: 30 }]);
    
    const wordsGroup = report.recordings[report.words].clipIds;
    expect(wordsGroup).not.toEqual(["short"]);
    
    const laughsGroup = report.recordings[report.laughs].clipIds;
    expect(laughsGroup).not.toEqual(["short"]);
  });
});
