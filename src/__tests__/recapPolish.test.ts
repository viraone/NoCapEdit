import { describe, expect, it } from "vitest";
import {
  DEFAULT_POLISH,
  fitEditsFor,
  fitMoments,
  ownCutIds,
  parsePolish,
  punchTime,
  trimMoment,
  type FitLaugh,
} from "@/lib/recap/polish";
import type { Cue } from "@/lib/recap/trailerRanges";

describe("parsePolish", () => {
  it("returns defaults for null", () => {
    expect(parsePolish(null)).toEqual(DEFAULT_POLISH);
  });

  it("returns defaults for bad JSON", () => {
    expect(parsePolish("not json")).toEqual(DEFAULT_POLISH);
  });

  it("returns defaults for non-object", () => {
    expect(parsePolish("42")).toEqual(DEFAULT_POLISH);
  });

  it("keeps valid fields and ignores bad length", () => {
    const raw = JSON.stringify({ length: 99, punchy: false, music: false });
    const result = parsePolish(raw);
    expect(result.length).toBe(DEFAULT_POLISH.length);
    expect(result.punchy).toBe(false);
    expect(result.music).toBe(false);
    expect(result.keepMine).toBe(true);
  });

  it("accepts a valid length", () => {
    const raw = JSON.stringify({ length: 15 });
    expect(parsePolish(raw).length).toBe(15);
  });

  it("reads keepMine false", () => {
    const raw = JSON.stringify({ keepMine: false });
    expect(parsePolish(raw).keepMine).toBe(false);
  });

  it("reads keepMine true", () => {
    const raw = JSON.stringify({ keepMine: true });
    expect(parsePolish(raw).keepMine).toBe(true);
  });
});

describe("fitEditsFor", () => {
  it("returns edits when length is 0", () => {
    const edits = { a: 1, b: 2 };
    expect(fitEditsFor({ length: 0, keepMine: false }, edits)).toEqual(edits);
  });

  it("returns {} when length > 0 and keepMine is false, leaving input unchanged", () => {
    const edits = { a: 1, b: 2 };
    const result = fitEditsFor({ length: 30, keepMine: false }, edits);
    expect(result).toEqual({});
    expect(edits).toEqual({ a: 1, b: 2 });
  });

  it("returns edits when keepMine is true", () => {
    const edits = { a: 1, b: 2 };
    expect(fitEditsFor({ length: 30, keepMine: true }, edits)).toEqual(edits);
  });
});

describe("ownCutIds", () => {
  it("returns ids in keptIds order that have an entry in edits", () => {
    const keptIds = ["a", "b", "c", "d"];
    const edits = { b: {}, d: {} };
    expect(ownCutIds(keptIds, edits)).toEqual(["b", "d"]);
  });

  it("returns empty array when no ids match", () => {
    expect(ownCutIds(["a", "b"], {})).toEqual([]);
  });
});

describe("trimMoment", () => {
  it("keeps short pieces as-is", () => {
    const laugh = { start: 10, end: 12 };
    const piece = { start: 8, end: 10.5 };
    const cues: Cue[] = [];
    const result = trimMoment(laugh, piece, cues, 5);
    expect(result).toEqual({ start: 8, end: 10.5 });
  });

  it("trims long pieces so end > laugh.start and length <= seconds + 0.2", () => {
    const laugh = { start: 10, end: 12 };
    const piece = { start: 0, end: 20 };
    const cues: Cue[] = [];
    const seconds = 4;
    const result = trimMoment(laugh, piece, cues, seconds);
    expect(result.end).toBeGreaterThan(laugh.start);
    expect(result.end - result.start).toBeLessThanOrEqual(seconds + 0.2);
  });
});

describe("fitMoments", () => {
  const cues: Cue[] = [];
  const duration = 100;

  it("keeps all moments when target is 0", () => {
    const kept: FitLaugh[] = [
      { id: "a", start: 10, end: 12 },
      { id: "b", start: 20, end: 22 },
    ];
    const result = fitMoments(kept, {}, cues, duration, 0, 0, null);
    expect(result.ids).toEqual(["a", "b"]);
    expect(result.dropped).toBe(0);
  });

  it("drops moments when target is small and keeps mustKeep", () => {
    const kept: FitLaugh[] = [
      { id: "a", start: 10, end: 12 },
      { id: "b", start: 20, end: 22 },
      { id: "c", start: 30, end: 32 },
    ];
    const result = fitMoments(kept, {}, cues, duration, 5, 0, "c");
    expect(result.ids).toContain("c");
    expect(result.dropped).toBeGreaterThan(0);
  });

  it("leaves hand edits untouched", () => {
    const kept: FitLaugh[] = [{ id: "a", start: 10, end: 12 }];
    const handEdit = { pieces: [{ start: 9, end: 13 }] };
    const result = fitMoments(kept, { a: handEdit }, cues, duration, 30, 0, null);
    expect(result.edits.a).toEqual(handEdit);
  });

  it("returns empty for empty kept", () => {
    const result = fitMoments([], {}, cues, duration, 30, 2, null);
    expect(result.ids).toEqual([]);
    expect(result.seconds).toBe(2);
    expect(result.dropped).toBe(0);
  });
});

describe("punchTime", () => {
  it("picks the last word before the laugh", () => {
    const range = { start: 0, end: 10 };
    const laughs = [{ start: 5, end: 6 }];
    const cues = [
      { start: 3, end: 3.5, text: "hi", words: [{ start: 3, end: 3.5 }] },
      { start: 4.5, end: 4.8, text: "there", words: [{ start: 4.5, end: 4.8 }] },
    ];
    const result = punchTime(range, laughs, cues);
    expect(result).toBe(4.5);
  });

  it("returns null when too close to range start", () => {
    const range = { start: 0, end: 10 };
    const laughs = [{ start: 0.5, end: 1 }];
    const cues = [{ start: 0.4, end: 0.5, text: "x", words: [{ start: 0.4, end: 0.5 }] }];
    expect(punchTime(range, laughs, cues)).toBeNull();
  });

  it("returns null when too close to range end", () => {
    const range = { start: 0, end: 1 };
    const laughs = [{ start: 0.9, end: 1 }];
    const cues = [{ start: 0.8, end: 0.9, text: "x", words: [{ start: 0.8, end: 0.9 }] }];
    expect(punchTime(range, laughs, cues)).toBeNull();
  });

  it("returns null when no laugh in range", () => {
    const range = { start: 0, end: 10 };
    const laughs = [{ start: 20, end: 21 }];
    const cues: Cue[] = [];
    expect(punchTime(range, laughs, cues)).toBeNull();
  });
});
