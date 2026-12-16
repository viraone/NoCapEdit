import { describe, expect, it } from "vitest";
import { keepInOrder } from "@/lib/coach/keepInOrder";
import { keepPieces } from "@/lib/coach/keepPieces";
import { createClip, createProject, createTextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

function makeProject(overlays: ReturnType<typeof createTextOverlay>[] = []) {
  const clip = createClip({ assetId: "a1", name: "clip", duration: 100, width: 1920, height: 1080, hasAudio: true });
  const cues = Array.from({ length: 20 }, (_, k) => ({
    id: `cue-${k}`,
    start: 5 * k,
    end: 5 * k + 5,
    text: `line ${k}`,
    words: [
      { start: 5 * k, end: 5 * k + 2.5, text: "line" },
      { start: 5 * k + 2.5, end: 5 * k + 5, text: `${k}` },
    ],
  }));
  return createProject({ clips: [clip], overlays, cues });
}

const order = (p: ReturnType<typeof makeProject>) =>
  layoutClips(p.clips).map((l) => [Math.round(l.clip.inPoint), Math.round(l.clip.outPoint)]);

const length = (p: ReturnType<typeof makeProject>) => layoutClips(p.clips).at(-1)!.end;

describe("keepInOrder", () => {
  it("sequence [2,0,1] reorders three parts correctly", () => {
    const draft = makeProject();
    const parts = [
      { start: 10, end: 20 },
      { start: 30, end: 40 },
      { start: 50, end: 60 },
    ];
    const sequence = [2, 0, 1];
    const result = keepInOrder(draft, parts, sequence);
    expect(result).toBe(true);
    // Expected play order: part2, part0, part1
    expect(order(draft)).toEqual([[50, 60], [10, 20], [30, 40]]);
    // Total length = 10 + 10 + 10 = 30
    expect(length(draft)).toBeCloseTo(30, 1);
  });

  it("caption cue inside part 2 is first and not duplicated", () => {
    const draft = makeProject();
    const parts = [
      { start: 10, end: 20 },
      { start: 30, end: 40 },
      { start: 50, end: 60 },
    ];
    const sequence = [2, 0, 1];
    keepInOrder(draft, parts, sequence);
    // Part 2 covers source 50-60, which includes cue at 50-55 ("line 10")
    // After reorder, part 2 is first, so its cue should be at timeline 0-5
    const cueTexts = draft.cues.map((c) => c.text);
    // "line 10" should appear exactly once
    const line10Count = cueTexts.filter((t) => t === "line 10").length;
    expect(line10Count).toBe(1);
    // It should be the first cue (timeline start 0)
    const firstCue = draft.cues[0];
    expect(firstCue.text).toBe("line 10");
    expect(firstCue.start).toBeCloseTo(0, 1);
  });

  it("sequence [0,1,2] gives same result as keepPieces", () => {
    const d1 = makeProject();
    const d2 = makeProject();
    const parts = [
      { start: 10, end: 20 },
      { start: 30, end: 40 },
      { start: 50, end: 60 },
    ];
    const result = keepInOrder(d1, parts, [0, 1, 2]);
    expect(result).toBe(true);
    keepPieces(d2, parts);
    expect(order(d1)).toEqual(order(d2));
    expect(order(d1)).toEqual([[10, 20], [30, 40], [50, 60]]);
  });

  it("overlapping parts return false and leave draft unchanged", () => {
    const draft = makeProject();
    const before = JSON.stringify(draft);
    const parts = [
      { start: 10, end: 25 },
      { start: 20, end: 30 },
    ];
    const result = keepInOrder(draft, parts, [0, 1]);
    expect(result).toBe(false);
    expect(JSON.stringify(draft)).toBe(before);
  });
});
