import { describe, expect, it } from "vitest";
import { keepHookFirst } from "@/lib/coach/keepHookFirst";
import { keepPieces } from "@/lib/coach/keepPieces";
import { BANNER_ID } from "@/lib/coach/banner";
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

describe("keepHookFirst", () => {
  it("A: main call returns true with hook first", () => {
    const draft = makeProject();
    expect(keepHookFirst(draft, { start: 65, end: 70 }, [{ start: 25, end: 35 }, { start: 45, end: 50 }])).toBe(true);
    expect(order(draft)).toEqual([[65, 70], [25, 35], [45, 50]]);
    expect(length(draft)).toBeCloseTo(20, 1);
  });

  it("B: each caption appears once and follows its piece", () => {
    const draft = makeProject();
    keepHookFirst(draft, { start: 65, end: 70 }, [{ start: 25, end: 35 }, { start: 45, end: 50 }]);
    expect(draft.cues.map((c) => [c.text, Math.round(c.start), Math.round(c.end)])).toEqual([["line 13", 0, 5], ["line 5", 5, 10], ["line 6", 10, 15], ["line 9", 15, 20]]);
    for (let i = 1; i < draft.cues.length; i++) {
      expect(draft.cues[i].start).toBeGreaterThanOrEqual(draft.cues[i - 1].start);
    }
  });

  it("C: hook already earliest matches keepPieces", () => {
    const d1 = makeProject();
    const d2 = makeProject();
    expect(keepHookFirst(d1, { start: 25, end: 35 }, [{ start: 45, end: 50 }, { start: 65, end: 70 }])).toBe(true);
    keepPieces(d2, [{ start: 25, end: 35 }, { start: 45, end: 50 }, { start: 65, end: 70 }]);
    expect(order(d1)).toEqual(order(d2));
    expect(order(d1)).toEqual([[25, 35], [45, 50], [65, 70]]);
  });

  it("D: touching hook and rest", () => {
    const d = makeProject();
    expect(keepHookFirst(d, { start: 70, end: 75 }, [{ start: 25, end: 35 }, { start: 45, end: 70 }])).toBe(true);
    expect(order(d)).toEqual([[70, 75], [25, 35], [45, 70]]);
    expect(length(d)).toBeCloseTo(40, 1);
  });

  it("E: invalid inputs return false and leave project unchanged", () => {
    const cases: [string, { start: number; end: number }, { start: number; end: number }[]][] = [
      ["hook overlapping rest", { start: 30, end: 40 }, [{ start: 25, end: 35 }]],
      ["empty rest", { start: 65, end: 70 }, []],
      ["rest out of order", { start: 65, end: 70 }, [{ start: 45, end: 50 }, { start: 25, end: 35 }]],
      ["hook shorter than 0.5s", { start: 65, end: 65.2 }, [{ start: 25, end: 35 }]],
      ["hook end before start", { start: 70, end: 65 }, [{ start: 25, end: 35 }]],
    ];
    for (const [, hook, rest] of cases) {
      const d = makeProject();
      const before = JSON.stringify(d);
      expect(keepHookFirst(d, hook, rest)).toBe(false);
      expect(JSON.stringify(d)).toBe(before);
    }
  });

  it("F: screenWords adds exactly one overlay", () => {
    const d1 = makeProject();
    const d2 = makeProject();
    keepHookFirst(d1, { start: 65, end: 70 }, [{ start: 25, end: 35 }, { start: 45, end: 50 }], "Does it stop litter box smell?");
    keepHookFirst(d2, { start: 65, end: 70 }, [{ start: 25, end: 35 }, { start: 45, end: 50 }]);
    expect(d1.overlays.length).toBe(d2.overlays.length + 1);
  });

  it("G: clips are within length bounds", () => {
    const draft = makeProject();
    keepHookFirst(draft, { start: 65, end: 70 }, [{ start: 25, end: 35 }, { start: 45, end: 50 }]);
    for (const l of layoutClips(draft.clips)) {
      const dur = l.end - l.start;
      expect(dur).toBeLessThanOrEqual(10);
      expect(dur).toBeGreaterThanOrEqual(4.9);
    }
  });

  it("H: fractional touching pieces yield no tiny leftover clips", () => {
    const d = makeProject();
    const ok = keepHookFirst(d, { start: 65.37, end: 70.81 }, [{ start: 25.4, end: 34.2 }, { start: 34.2, end: 42.9 }, { start: 80.1, end: 85.6 }]);
    expect(ok).toBe(true);
    const lays = layoutClips(d.clips);
    const clips = lays.map((l) => [l.clip.inPoint, l.clip.outPoint]);
    
    // Check hook is first
    expect(clips[0][0]).toBeCloseTo(65.37, 1);
    expect(clips[0][1]).toBeCloseTo(70.81, 1);

    // Check no clip is shorter than 0.5s
    for (const l of lays) {
      expect(l.end - l.start).toBeGreaterThanOrEqual(0.5);
    }

    // Check total length
    const totalLen = lays.at(-1)!.end;
    expect(totalLen).toBeCloseTo(28.44, 1);

    // Check clip count and order
    if (lays.length === 3) {
      expect(clips[1][0]).toBeCloseTo(25.4, 1);
      expect(clips[1][1]).toBeCloseTo(42.9, 1);
      expect(clips[2][0]).toBeCloseTo(80.1, 1);
      expect(clips[2][1]).toBeCloseTo(85.6, 1);
    } else {
      // If 4 clips, verify order and no tiny clips (already checked above)
      expect(lays.length).toBe(4);
      // First is hook (checked above)
      // Next two should be the touching pieces 25.4-34.2 and 34.2-42.9
      expect(clips[1][0]).toBeCloseTo(25.4, 1);
      expect(clips[1][1]).toBeCloseTo(34.2, 1);
      expect(clips[2][0]).toBeCloseTo(34.2, 1);
      expect(clips[2][1]).toBeCloseTo(42.9, 1);
      // Last is 80.1-85.6
      expect(clips[3][0]).toBeCloseTo(80.1, 1);
      expect(clips[3][1]).toBeCloseTo(85.6, 1);
    }
  });

  it("I: screenWords adds one banner overlay at start 0 with end 2-4", () => {
    const draft = makeProject();
    const result = keepHookFirst(draft, { start: 25, end: 32 }, [{ start: 10, end: 20 }, { start: 40, end: 48 }], "Does your house smell like the litter box?");
    expect(result).toBe(true);
    const bannerOverlays = draft.overlays.filter((o) => o.id.startsWith(BANNER_ID));
    expect(bannerOverlays.length).toBe(1);
    expect(bannerOverlays[0].start).toBe(0);
    expect(bannerOverlays[0].end).toBeGreaterThanOrEqual(2);
    expect(bannerOverlays[0].end).toBeLessThanOrEqual(4);
  });

  it("J: hook already earliest with screenWords adds one banner overlay", () => {
    const draft = makeProject();
    const result = keepHookFirst(draft, { start: 10, end: 18 }, [{ start: 25, end: 32 }, { start: 40, end: 48 }], "Does your house smell like the litter box?");
    expect(result).toBe(true);
    const bannerOverlays = draft.overlays.filter((o) => o.id.startsWith(BANNER_ID));
    expect(bannerOverlays.length).toBe(1);
    expect(bannerOverlays[0].start).toBe(0);
    expect(bannerOverlays[0].end).toBeGreaterThanOrEqual(2);
    expect(bannerOverlays[0].end).toBeLessThanOrEqual(4);
  });

  it("K: first cut without screenWords leaves no banner overlay", () => {
    const draft = makeProject();
    const result = keepHookFirst(draft, { start: 25, end: 32 }, [{ start: 10, end: 20 }, { start: 40, end: 48 }]);
    expect(result).toBe(true);
    const bannerOverlays = draft.overlays.filter((o) => o.id.startsWith(BANNER_ID));
    expect(bannerOverlays.length).toBe(0);
  });
});
