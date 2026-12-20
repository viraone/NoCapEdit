import { describe, it, expect } from "vitest";
import { countOverlaps, fixOverlaps } from "@/lib/captions/fixOverlaps";
import type { CaptionCue } from "@/lib/models/project";

function cue(start: number, end: number, extra: Partial<CaptionCue> = {}): CaptionCue {
  return {
    id: `c-${start}-${end}`,
    start,
    end,
    text: "x",
    ...extra,
  };
}

describe("countOverlaps", () => {
  it("counts one overlapping pair", () => {
    const cues = [cue(14.58, 15.62), cue(15.46, 17.1)];
    expect(countOverlaps(cues)).toBe(1);
  });

  it("does not count touching cues", () => {
    const cues = [cue(0, 1), cue(1, 2)];
    expect(countOverlaps(cues)).toBe(0);
  });

  it("ignores pairs involving an anchored cue", () => {
    const cues = [cue(0, 2), cue(1, 3, { anchor: { x: 0.5, y: 0.5 } })];
    expect(countOverlaps(cues)).toBe(0);
  });
});

describe("fixOverlaps", () => {
  it("normal case: earlier caption leaves sooner", () => {
    const a = cue(14.58, 15.62);
    const b = cue(15.46, 17.1);
    const out = fixOverlaps([a, b]);
    expect(out[0].end).toBeCloseTo(15.46);
    expect(out[1]).toBe(b);
    expect(countOverlaps(out)).toBe(0);
  });

  it("short earlier caption: later caption waits", () => {
    const a = cue(32.63, 33.19);
    const b = cue(32.69, 35.0);
    const out = fixOverlaps([a, b]);
    expect(out[0].end).toBeCloseTo(33.13);
    expect(out[1].start).toBeCloseTo(33.13);
  });

  it("b too short to wait: no overlap, min lengths respected", () => {
    const a = cue(1.0, 1.4);
    const b = cue(1.05, 1.5);
    const out = fixOverlaps([a, b]);
    expect(countOverlaps(out)).toBe(0);
    expect(out[0].end - out[0].start).toBeGreaterThanOrEqual(0.1);
    expect(out[1].end - out[1].start).toBeGreaterThanOrEqual(0.1);
  });

  it("touching cues are not changed", () => {
    const a = cue(0, 1);
    const b = cue(1, 2);
    const out = fixOverlaps([a, b]);
    expect(out[0]).toBe(a);
    expect(out[1]).toBe(b);
  });

  it("anchored cue is left alone and not counted", () => {
    const a = cue(0, 2);
    const b = cue(1, 3, { anchor: { x: 0.5, y: 0.5 } });
    const out = fixOverlaps([a, b]);
    expect(out[1]).toBe(b);
    expect(countOverlaps(out)).toBe(0);
  });

  it("clamps word times beyond the new end", () => {
    const a = cue(0, 2, {
      words: [
        { text: "hello", start: 0, end: 1 },
        { text: "world", start: 1.5, end: 2.5 },
      ],
    });
    const b = cue(1.5, 3);
    const out = fixOverlaps([a, b]);
    const words = out[0].words!;
    expect(words[1].end).toBeLessThanOrEqual(out[0].end + 1e-9);
    expect(words[1].start).toBeLessThanOrEqual(out[0].end + 1e-9);
  });

  it("does not mutate the input array or its objects", () => {
    const a = cue(14.58, 15.62);
    const b = cue(15.46, 17.1);
    const input = [a, b];
    const aEnd = a.end;
    const bStart = b.start;
    const out = fixOverlaps(input);
    expect(input[0]).toBe(a);
    expect(input[1]).toBe(b);
    expect(a.end).toBe(aEnd);
    expect(b.start).toBe(bStart);
    expect(out).not.toBe(input);
  });
});
