import { describe, it, expect } from "vitest";
import type { CaptionCue } from "@/lib/models/project";
import {
  captionProblem,
  suggestFix,
  applyFix,
  problemIds,
  fixAll,
} from "@/lib/captions/readingSpeed";

const cue = (id: string, start: number, end: number, text: string, extra: Partial<CaptionCue> = {}): CaptionCue => ({
  id,
  start,
  end,
  text,
  ...extra,
});

describe("readingSpeed", () => {
  it("a 2s caption 'hello there' has no problem", () => {
    const c = cue("1", 0, 2, "hello there");
    expect(captionProblem(c, "text")).toBeNull();
  });

  it("fast cue with room suggests hold and applyFix sets end to 0.7", () => {
    const c = cue("1", 0, 0.3, "yes");
    const next = cue("2", 2, 3, "next");
    const cues = [c, next];
    expect(captionProblem(c, "text")).toBe("fast");
    expect(suggestFix(cues, "1", "text", 10)).toBe("hold");
    const result = applyFix(cues, "1", "text", 10);
    const fixed = result.find((x) => x.id === "1");
    expect(fixed?.end).toBeCloseTo(0.7);
  });

  it("long cue with close next suggests joinNext and keeps first id", () => {
    const c1 = cue("1", 0, 0.5, "a much longer line here");
    const c2 = cue("2", 0.5, 3, "ok");
    const cues = [c1, c2];
    expect(suggestFix(cues, "1", "text", 10)).toBe("joinNext");
    const result = applyFix(cues, "1", "text", 10);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("1");
  });

  it("50 char caption lasting 5s is long and splits into two", () => {
    const text = "a".repeat(25) + " " + "b".repeat(24);
    const c = cue("1", 0, 5, text);
    expect(captionProblem(c, "text")).toBe("long");
    expect(suggestFix([c], "1", "text", 10)).toBe("split");
    const result = applyFix([c], "1", "text", 10);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("1");
  });

  it("no room and no neighbour suggests null", () => {
    const c = cue("1", 0, 0.3, "yes");
    const cues = [c];
    expect(suggestFix(cues, "1", "text", 0.3)).toBeNull();
  });

  it("applyFix does not mutate input", () => {
    const c = cue("1", 0, 0.3, "yes");
    const next = cue("2", 2, 3, "next");
    const cues = [c, next];
    const originalEnd = c.end;
    applyFix(cues, "1", "text", 10);
    expect(c.end).toBe(originalEnd);
    expect(cues).toHaveLength(2);
  });

  it("problemIds returns ids of cues with problems in time order", () => {
    const c1 = cue("1", 0, 2, "hello there");
    const c2 = cue("2", 2, 2.5, "yes");
    const c3 = cue("3", 3, 8, "a".repeat(25) + " " + "b".repeat(24));
    const cues = [c3, c1, c2];
    expect(problemIds(cues, "text")).toEqual(["2", "3"]);
  });

  it("fixAll applies fixes for all problems", () => {
    const c1 = cue("1", 0, 0.3, "yes");
    const c2 = cue("2", 2, 3, "next");
    const cues = [c1, c2];
    const result = fixAll(cues, "text", 10);
    const fixed1 = result.find((x) => x.id === "1");
    expect(fixed1?.end).toBeCloseTo(0.7);
    expect(captionProblem(fixed1!, "text")).toBeNull();
  });

  it("translated long caption gives null", () => {
    const text = "a".repeat(25) + " " + "b".repeat(24);
    const c = cue("1", 0, 5, text, { translatedText: "short" });
    expect(suggestFix([c], "1", "text", 10)).toBeNull();
  });

  it("no join across different speakers", () => {
    const c1 = cue("1", 0, 0.5, "a much longer line here", { speaker: 1 });
    const c2 = cue("2", 0.5, 3, "ok", { speaker: 2 });
    const cues = [c1, c2];
    expect(suggestFix(cues, "1", "text", 10)).toBeNull();
  });

  it("no join when a neighbour has an anchor", () => {
    const c1 = cue("1", 0, 0.5, "a much longer line here", { speaker: 1 });
    const c2 = cue("2", 0.5, 3, "ok", { speaker: 1, anchor: { x: 10, y: 10 } });
    const cues = [c1, c2];
    expect(suggestFix(cues, "1", "text", 10)).toBeNull();
  });

  it("a join of two cues with speaker 1 keeps speaker 1", () => {
    const c1 = cue("1", 0, 0.5, "a much longer line here", { speaker: 1 });
    const c2 = cue("2", 0.5, 3, "ok", { speaker: 1 });
    const cues = [c1, c2];
    const result = applyFix(cues, "1", "text", 10);
    expect(result).toHaveLength(1);
    expect(result[0].speaker).toBe(1);
  });
});
