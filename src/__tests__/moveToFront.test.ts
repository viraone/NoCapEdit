import { describe, expect, it } from "vitest";
import { keepPieces } from "@/lib/coach/keepPieces";
import { moveRangeToFront } from "@/lib/coach/moveToFront";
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

const cues = (p: ReturnType<typeof makeProject>) => p.cues.map((c) => [c.text, Math.round(c.start), Math.round(c.end)]);

const length = (p: ReturnType<typeof makeProject>) => layoutClips(p.clips).at(-1)!.end;

describe("moveRangeToFront", () => {
  it("A: moves last range to front", () => {
    const d = makeProject();
    keepPieces(d, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    expect(moveRangeToFront(d, 15, 20)).toBe(true);
    expect(order(d)).toEqual([[65, 70], [25, 35], [45, 50]]);
    expect(length(d)).toBeCloseTo(20, 1);
    expect(cues(d)).toEqual([["line 13", 0, 5], ["line 5", 5, 10], ["line 6", 10, 15], ["line 9", 15, 20]]);
  });

  it("B: moves middle range to front", () => {
    const d = makeProject();
    keepPieces(d, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    expect(moveRangeToFront(d, 10, 15)).toBe(true);
    expect(order(d)).toEqual([[45, 50], [25, 35], [65, 70]]);
    expect(cues(d)).toEqual([["line 9", 0, 5], ["line 5", 5, 10], ["line 6", 10, 15], ["line 13", 15, 20]]);
  });

  it("C: range at front changes nothing", () => {
    const d = makeProject();
    keepPieces(d, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    const before = JSON.stringify(d);
    expect(moveRangeToFront(d, 0, 10)).toBe(true);
    expect(JSON.stringify(d)).toBe(before);
  });

  it("D: invalid ranges return false and leave project unchanged", () => {
    const d = makeProject();
    keepPieces(d, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    const before = JSON.stringify(d);
    expect(moveRangeToFront(d, 15, 30)).toBe(false);
    expect(JSON.stringify(d)).toBe(before);
    expect(moveRangeToFront(d, 10, 10.01)).toBe(false);
    expect(JSON.stringify(d)).toBe(before);
  });

  it("E: touching pieces force a clip split", () => {
    const e = makeProject();
    keepPieces(e, [{ start: 25, end: 35 }, { start: 45, end: 70 }, { start: 70, end: 75 }]);
    expect(moveRangeToFront(e, 35, 40)).toBe(true);
    expect(order(e)).toEqual([[70, 75], [25, 35], [45, 70]]);
    expect(length(e)).toBeCloseTo(40, 1);
  });

  it("F: overlays and words inside a moved cue", () => {
    const d = makeProject();
    keepPieces(d, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    const o1 = createTextOverlay("title", 0, 3);
    const o2 = createTextOverlay("banner", 3, 4);
    const o3 = createTextOverlay("title", 17, 19);
    d.overlays.push(o1, o2, o3);
    expect(moveRangeToFront(d, 15, 20)).toBe(true);
    expect([Math.round(o1.start), Math.round(o1.end)]).toEqual([0, 3]);
    expect([Math.round(o2.start), Math.round(o2.end)]).toEqual([8, 9]);
    expect([Math.round(o3.start), Math.round(o3.end)]).toEqual([2, 4]);
    const line13 = d.cues.find((c) => c.text === "line 13");
    expect(line13).toBeDefined();
    for (const w of line13!.words!) {
      expect(w.start).toBeGreaterThanOrEqual(0);
      expect(w.end).toBeLessThanOrEqual(5);
    }
  });

  it("G: cue starts are ascending after move", () => {
    const d = makeProject();
    keepPieces(d, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    moveRangeToFront(d, 15, 20);
    for (let i = 1; i < d.cues.length; i++) {
      expect(d.cues[i].start).toBeGreaterThanOrEqual(d.cues[i - 1].start);
    }
  });
});
