import { describe, expect, it } from "vitest";
import {
  DUCK_JOIN_GAP,
  DUCK_LEVEL,
  DUCK_RAMP,
  duckFilters,
  duckGain,
  speechSpans,
  type SpeechSpan,
} from "@/lib/audio/duck";
import type { CaptionCue, VideoProject, Voiceover } from "@/lib/models/project";

function cue(start: number, end: number, text: string, words?: CaptionCue["words"]): CaptionCue {
  return { id: `cue-${start}-${end}`, start, end, text, ...(words ? { words } : {}) };
}

function voice(start: number, duration: number, kind?: Voiceover["kind"]): Voiceover {
  return {
    id: `vo-${start}-${duration}`,
    assetId: "a",
    name: "vo",
    text: "hello",
    start,
    duration,
    volume: 1,
    ...(kind ? { kind } : {}),
  };
}

function makeProject(cues: CaptionCue[], voiceovers: Voiceover[] = []): Pick<VideoProject, "cues" | "voiceovers"> {
  return { cues, voiceovers };
}

type VolumeFn = (
  t: number,
  clip: (v: number, lo: number, hi: number) => number,
  min: typeof Math.min,
) => number;

function compiledGain(filters: string[]): (t: number) => number {
  const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const fns = filters.map((filter) => {
    const prefix = "volume=volume='";
    const suffix = "':eval=frame";
    expect(filter.startsWith(prefix)).toBe(true);
    expect(filter.endsWith(suffix)).toBe(true);
    const expr = filter.slice(prefix.length, filter.length - suffix.length);
    const fn = new Function("t", "clip", "min", `return (${expr});`) as VolumeFn;
    return (t: number) => fn(t, clip, Math.min);
  });
  return (t: number) => fns.reduce((gain, fn) => gain * fn(t), 1);
}

describe("duck constants", () => {
  it("exports the documented values", () => {
    expect(DUCK_LEVEL).toBe(0.25);
    expect(DUCK_RAMP).toBe(0.3);
    expect(DUCK_JOIN_GAP).toBe(0.8);
  });
});

describe("speechSpans", () => {
  it("uses cue start and end when a cue has no words and skips sound-only text", () => {
    const spans = speechSpans(
      makeProject([
        cue(0, 2, "Hello there"),
        cue(3, 4, "[Music]"),
        cue(5, 6, "(applause)"),
        cue(7, 8, "♪ ♪"),
        cue(9, 10, "[Music] (applause) ♫"),
        cue(11, 12, "Sing ♪ along"),
        cue(13, 14, "  [Music]  "),
      ]),
    );
    expect(spans).toEqual([
      { start: 0, end: 2 },
      { start: 11, end: 12 },
    ]);
  });

  it("uses word timings when a cue has words, skipping sound-tag words, and falls back for an empty word list", () => {
    const spans = speechSpans(
      makeProject([
        cue(0, 5, "Hello world", [
          { text: "Hello", start: 0.2, end: 0.6 },
          { text: "♪", start: 1.0, end: 1.2 },
          { text: "world", start: 1.1, end: 1.8 },
        ]),
        cue(2, 3, "[Music]", [{ text: "[Music]", start: 2, end: 3 }]),
        cue(4, 5, "Again", []),
      ]),
    );
    expect(spans).toEqual([
      { start: 0.2, end: 1.8 },
      { start: 4, end: 5 },
    ]);
  });

  it("includes every voiceover whose kind is not sfx", () => {
    const spans = speechSpans(
      makeProject(
        [],
        [voice(0, 2, "voice"), voice(3, 1), voice(4, 5, "sfx"), voice(10, 2, "voice")],
      ),
    );
    expect(spans).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 4 },
      { start: 10, end: 12 },
    ]);
  });

  it("drops end <= start spans, sorts, and merges gaps under DUCK_JOIN_GAP keeping the larger end", () => {
    const spans = speechSpans(
      makeProject(
        [
          cue(10, 11.5, "later"),
          cue(0, 2, "first"),
          cue(1, 1.2, "contained"),
          cue(2.7, 3.1, "next"),
          cue(3.5, 4, "after"),
          cue(4.8, 5.2, "gap exactly DUCK_JOIN_GAP"),
          cue(4.9, 5, "contained later"),
          cue(6, 6, "zero"),
          cue(7, 6.5, "reversed"),
          cue(8, 9, "words", [
            { text: "same", start: 8, end: 8 },
            { text: "backwards", start: 8.5, end: 8.4 },
            { text: "kept", start: 8.2, end: 8.6 },
          ]),
        ],
        [voice(9, 0), voice(10, -1)],
      ),
    );
    expect(spans).toEqual([
      { start: 0, end: 4 },
      { start: 4.8, end: 5.2 },
      { start: 8.2, end: 8.6 },
      { start: 10, end: 11.5 },
    ]);
  });
});

describe("duckGain", () => {
  const spans = [{ start: 2, end: 4 }];

  it("is 1 outside and DUCK_LEVEL inside a span", () => {
    expect(duckGain(spans, 0)).toBe(1);
    expect(duckGain(spans, 1.5)).toBe(1);
    expect(duckGain(spans, 2)).toBe(DUCK_LEVEL);
    expect(duckGain(spans, 3)).toBe(DUCK_LEVEL);
    expect(duckGain(spans, 4)).toBe(DUCK_LEVEL);
    expect(duckGain(spans, 5)).toBe(1);
  });

  it("is a straight line over DUCK_RAMP on each side", () => {
    expect(duckGain(spans, 2 - DUCK_RAMP)).toBeCloseTo(1, 12);
    expect(duckGain(spans, 2 - DUCK_RAMP / 2)).toBeCloseTo(0.625, 12);
    expect(duckGain(spans, 2 - DUCK_RAMP / 4)).toBeCloseTo(0.4375, 12);
    expect(duckGain(spans, 4 + DUCK_RAMP / 4)).toBeCloseTo(0.4375, 12);
    expect(duckGain(spans, 4 + DUCK_RAMP / 2)).toBeCloseTo(0.625, 12);
    expect(duckGain(spans, 4 + DUCK_RAMP)).toBeCloseTo(1, 12);
  });

  it("returns 1 with no spans and handles several spans", () => {
    expect(duckGain([], 2)).toBe(1);
    const two = [
      { start: 2, end: 4 },
      { start: 7, end: 8 },
    ];
    expect(duckGain(two, 1)).toBe(1);
    expect(duckGain(two, 2.5)).toBe(DUCK_LEVEL);
    expect(duckGain(two, 6.5)).toBe(1);
    expect(duckGain(two, 7.5)).toBe(DUCK_LEVEL);
  });
});

describe("duckFilters", () => {
  const manySpans: SpeechSpan[] = Array.from({ length: 90 }, (_, i) => ({
    start: i * 2 + 0.5,
    end: i * 2 + 1,
  }));

  it("matches the documented example", () => {
    expect(
      duckFilters(
        [
          { start: 2, end: 4 },
          { start: 7, end: 8 },
        ],
        0,
        10,
      ),
    ).toEqual([
      "volume=volume='1-0.75*clip(clip(min((t-1.7)/0.3,(4.3-t)/0.3),0,1)+clip(min((t-6.7)/0.3,(8.3-t)/0.3),0,1),0,1)':eval=frame",
    ]);
  });

  it("returns [] when no faded range overlaps the piece", () => {
    const spans = [{ start: 2, end: 4 }];
    expect(duckFilters([], 0, 10)).toEqual([]);
    expect(duckFilters(spans, 0, 1.7)).toEqual([]);
    expect(duckFilters(spans, 4.3, 1)).toEqual([]);
    expect(duckFilters(spans, 10, 5)).toEqual([]);
    expect(duckFilters(spans, 0, 1.71)).toHaveLength(1);
  });

  it("includes only spans whose faded range overlaps the piece", () => {
    const spans = [
      { start: 2, end: 4 },
      { start: 7, end: 8 },
      { start: 20, end: 22 },
    ];
    expect(duckFilters(spans, 4, 2)).toEqual([
      "volume=volume='1-0.75*clip(clip(min((t+2.3)/0.3,(0.3-t)/0.3),0,1),0,1)':eval=frame",
    ]);
  });

  it("writes a negative A as (t+...) and rounds A and B to 3 decimals", () => {
    expect(duckFilters([{ start: 2, end: 4 }], 2.2, 2)).toEqual([
      "volume=volume='1-0.75*clip(clip(min((t+0.5)/0.3,(2.1-t)/0.3),0,1),0,1)':eval=frame",
    ]);
    expect(duckFilters([{ start: 2.1234, end: 4.5678 }], 0.1111, 5)).toEqual([
      "volume=volume='1-0.75*clip(clip(min((t-1.712)/0.3,(4.757-t)/0.3),0,1),0,1)':eval=frame",
    ]);
  });

  it("splits 90 spans into 3 filters of at most 40 terms", () => {
    const filters = duckFilters(manySpans, 0, 200);
    expect(filters).toHaveLength(3);
    expect(filters.map((f) => (f.match(/clip\(min\(/g) ?? []).length)).toEqual([40, 40, 10]);
    for (const filter of filters) {
      expect(filter.startsWith("volume=volume='1-0.75*clip(")).toBe(true);
      expect(filter.endsWith(",0,1)':eval=frame")).toBe(true);
    }
    expect(filters[0]).toContain("clip(min((t-0.2)/0.3,(1.3-t)/0.3),0,1)");
    expect(filters[1]).toContain("clip(min((t-80.2)/0.3,(81.3-t)/0.3),0,1)");
    expect(filters[2]).toContain("clip(min((t-160.2)/0.3,(161.3-t)/0.3),0,1)");
    expect(filters[2]).toContain("(t-178.2)");
  });

  it("evaluates the whole expression between volume=volume=' and ':eval=frame to duckGain", () => {
    const spans = [
      { start: 2, end: 4 },
      { start: 7, end: 8 },
    ];
    const filters = duckFilters(spans, 0, 10);
    expect(filters).toHaveLength(1);
    const filterGain = compiledGain(filters);
    for (let i = 0; i <= 200; i++) {
      const t = i * 0.05;
      expect(filterGain(t)).toBeCloseTo(duckGain(spans, t), 9);
    }
  });

  it("matches duckGain for a segment that starts partway through the timeline", () => {
    const spans = [
      { start: 0.5, end: 1 },
      { start: 2, end: 4 },
      { start: 7, end: 8 },
      { start: 12.5, end: 14 },
    ];
    const segmentStart = 1.8;
    const segmentDuration = 8.9;
    const filters = duckFilters(spans, segmentStart, segmentDuration);
    expect(filters).toHaveLength(1);
    expect(filters[0]).toContain("(t+0.1)");
    expect(filters[0].match(/clip\(min\(/g)).toHaveLength(2);
    const filterGain = compiledGain(filters);
    for (let i = 0; i <= 178; i++) {
      const localT = i * 0.05;
      expect(filterGain(localT)).toBeCloseTo(duckGain(spans, localT + segmentStart), 9);
    }
  });

  it("multiplies all 3 filter strings for 90 spans to match duckGain", () => {
    const filters = duckFilters(manySpans, 0, 200);
    expect(filters).toHaveLength(3);
    const filterGain = compiledGain(filters);
    for (let i = 0; i <= 800; i++) {
      const t = i * 0.25;
      expect(filterGain(t)).toBeCloseTo(duckGain(manySpans, t), 9);
    }
  });
});
