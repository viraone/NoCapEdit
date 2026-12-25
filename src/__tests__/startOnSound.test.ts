import { describe, expect, it } from "vitest";
import { earlierStarts, hasQuotedPart, type Sound } from "@/lib/chat/startOnSound";
import type { Clip } from "@/lib/models/project";

const RATE = 1000;

/** parts: [seconds, "sound" | "silence"] one after another. Sound is a sine of amplitude 0.3 at 100 Hz. */
function audio(parts: [number, "sound" | "silence"][]): Float32Array {
  const samples: number[] = [];
  let n = 0;
  for (const [seconds, kind] of parts) {
    const count = Math.round(seconds * RATE);
    for (let i = 0; i < count; i++) {
      if (kind === "sound") {
        samples.push(0.3 * Math.sin((2 * Math.PI * 100 * n) / RATE));
      } else {
        samples.push(0);
      }
      n++;
    }
  }
  return Float32Array.from(samples);
}

const clip = (id: string, assetId: string, inPoint: number, outPoint: number, speed = 1) =>
  ({ id, assetId, name: id, duration: 100, width: 1920, height: 1080, hasAudio: true, inPoint, outPoint, speed, transition: { type: "none", duration: 0.5 } }) as unknown as Clip;

const a = audio([[2, "silence"], [2, "sound"], [2, "silence"], [4, "sound"]]);
const sounds: Record<string, Sound | undefined> = { a: { samples: a, sampleRate: RATE } };
const words = [{ start: 0.5, end: 1.0 }, { start: 2.2, end: 2.6 }, { start: 4.6, end: 5.0 }, { start: 6.3, end: 6.8 }];

describe("earlierStarts", () => {
  it("moves both range ends back to where the sound begins", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 2.2 }, { from: 4, to: 6.3 }];
    const result = earlierStarts(clips, ranges, sounds, words);
    expect(result.ranges).toEqual([{ from: 0, to: 1.98 }, { from: 4, to: 5.98 }]);
    expect(result.moved).toBe(2);
  });

  it("leaves the end alone when it already sits in a pause", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 1.5 }];
    const result = earlierStarts(clips, ranges, sounds, words);
    expect(result.ranges[0].to).toBeCloseTo(1.5, 2);
    expect(result.moved).toBe(0);
  });

  it("leaves the end alone when no pause within 0.5s", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 3.0 }];
    const result = earlierStarts(clips, ranges, sounds, words);
    expect(result.ranges[0].to).toBeCloseTo(3.0, 2);
    expect(result.moved).toBe(0);
  });

  it("leaves a range that runs to the end of the video", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 2.2 }, { from: 8, to: 10 }];
    const result = earlierStarts(clips, ranges, sounds, words);
    expect(result.ranges[1]).toEqual({ from: 8, to: 10 });
    expect(result.moved).toBe(1);
  });

  it("leaves ranges unchanged when there is no sound for the asset", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 2.2 }];
    const result = earlierStarts(clips, ranges, {}, words);
    expect(result.ranges).toEqual([{ from: 0, to: 2.2 }]);
    expect(result.moved).toBe(0);
  });

  it("does not mutate the input ranges", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 2.2 }];
    earlierStarts(clips, ranges, sounds, words);
    expect(ranges[0].to).toBe(2.2);
  });

  it("accounts for a clip that starts later in the source", () => {
    const clips = [clip("c1", "a", 1, 10)];
    const ranges = [{ from: 0, to: 1.2 }];
    const result = earlierStarts(clips, ranges, sounds, [{ start: 0, end: 0.3 }]);
    expect(result.ranges[0].to).toBeCloseTo(0.98, 2);
    expect(result.moved).toBe(1);
  });

  it("leaves a removed stretch that would become too short", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 1.97, to: 2.2 }];
    const result = earlierStarts(clips, ranges, sounds, words);
    expect(result.ranges[0].to).toBeCloseTo(2.2, 2);
    expect(result.moved).toBe(0);
  });

  it("A: empty words leaves ranges unchanged", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const ranges = [{ from: 0, to: 2.2 }];
    const result = earlierStarts(clips, ranges, sounds, []);
    expect(result.ranges[0].to).toBeCloseTo(2.2, 2);
    expect(result.moved).toBe(0);
  });

  it("B: previous caption word ends exactly at the cut", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const w = [{ start: 2.0, end: 2.2 }, { start: 2.2, end: 2.5 }];
    const ranges = [{ from: 0, to: 2.2 }];
    const result = earlierStarts(clips, ranges, sounds, w);
    expect(result.ranges[0].to).toBeCloseTo(2.2, 2);
    expect(result.moved).toBe(0);
  });

  it("C: previous caption word ends part of the way", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const w = [{ start: 1.8, end: 2.1 }, { start: 2.25, end: 2.5 }];
    const ranges = [{ from: 0, to: 2.2 }];
    const result = earlierStarts(clips, ranges, sounds, w);
    expect(result.ranges[0].to).toBeCloseTo(2.1, 2);
    expect(result.moved).toBe(1);
  });

  it("D: caption word still being said at the cut", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const w = [{ start: 2.1, end: 2.4 }];
    const ranges = [{ from: 0, to: 2.2 }];
    const result = earlierStarts(clips, ranges, sounds, w);
    expect(result.ranges[0].to).toBeCloseTo(2.2, 2);
    expect(result.moved).toBe(0);
  });

  it("E: previous caption word ends long before", () => {
    const clips = [clip("c1", "a", 0, 10)];
    const w = [{ start: 0.2, end: 0.6 }, { start: 2.25, end: 2.5 }];
    const ranges = [{ from: 0, to: 2.2 }];
    const result = earlierStarts(clips, ranges, sounds, w);
    expect(result.ranges[0].to).toBeCloseTo(1.98, 2);
    expect(result.moved).toBe(1);
  });
});

describe("hasQuotedPart", () => {
  it("is true when a part carries a quote", () => {
    const raw = { type: "keep_time", keep: [{ from: "0:32", to: "0:49", quote: "This is a bag" }] };
    expect(hasQuotedPart(raw)).toBe(true);
  });

  it("is true when any part carries a quote", () => {
    const raw = { type: "keep_time", keep: [{ from: "0:32", to: "0:49" }, { from: "1:00", to: "1:10", quote: "Overall" }] };
    expect(hasQuotedPart(raw)).toBe(true);
  });

  it("is false when no part carries a quote", () => {
    const raw = { type: "keep_time", keep: [{ from: "0:32", to: "0:49" }] };
    expect(hasQuotedPart(raw)).toBe(false);
  });

  it("is false when the quote is only whitespace", () => {
    const raw = { type: "keep_time", keep: [{ from: "0:32", to: "0:49", quote: "   " }] };
    expect(hasQuotedPart(raw)).toBe(false);
  });

  it("is false when there is no keep array", () => {
    const raw = { type: "keep_time" };
    expect(hasQuotedPart(raw)).toBe(false);
  });

  it("is false when keep holds non-objects", () => {
    const raw = { type: "keep_time", keep: [null, "x"] };
    expect(hasQuotedPart(raw)).toBe(false);
  });
});
