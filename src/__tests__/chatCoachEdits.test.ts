import { describe, expect, it } from "vitest";
import { createClip, createProject, createTextOverlay, type CaptionCue, type VideoProject } from "@/lib/models/project";
import { cutRange, teaserToFront } from "@/lib/coach/edits";
import { layoutClips, projectDuration } from "@/lib/models/timeline";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

const cue = (id: string, start: number, end: number, words?: [string, number, number][]): CaptionCue =>
  ({ id, text: words ? words.map((w) => w[0]).join(" ") : id, start, end, ...(words ? { words: words.map(([text, s, e]) => ({ text, start: s, end: e })) } : {}) }) as CaptionCue;

const project = (): VideoProject => {
  const p = createProject({ name: "t" });
  p.clips = [clip("A", 10), clip("B", 10, { assetId: "b" })];
  p.cues = [cue("c1", 1, 3), cue("c2", 4, 6, [["hello", 4, 5], ["world", 5, 6]]), cue("c3", 9, 11), cue("c4", 12, 14)];
  return p;
};

describe("cutRange", () => {
  it("cut in the middle of one clip leaves two pieces and the length shrinks by the range", () => {
    const p = project();
    const initialLength = layoutClips(p.clips)[1].end;
    
    // Cut 2s to 4s from clip A (0-10)
    const changed = cutRange(p, 2, 4);
    expect(changed).toBe(true);
    
    const layouts = layoutClips(p.clips);
    expect(layouts.length).toBe(3); // A1 (0-2), A2 (4-10), B (10-20) -> Wait, rippleTimeline merges? No, rippleTimeline just moves cues.
    // Actually, cutRange splits A into A1 (0-2) and A2 (2-10). Then removes the piece between 2 and 4.
    // The piece between 2 and 4 is part of A2?
    // Let's trace:
    // Split at 4: A becomes A1(0-4) and A2(4-10).
    // Split at 2: A1 becomes A1a(0-2) and A1b(2-4).
    // Remove pieces inside [2,4]: A1b is removed.
    // Remaining: A1a(0-2), A2(4-10), B(10-20).
    // Total clips: 3.
    
    expect(p.clips.length).toBe(3);
    const newLength = layoutClips(p.clips)[2].end;
    expect(newLength).toBe(initialLength - 2);
  });

  it("a caption after the cut moves earlier", () => {
    const p = project();
    // c4 is at 12-14. Cut 2-4.
    cutRange(p, 2, 4);
    const c4 = p.cues.find(c => c.id === "c4");
    expect(c4).toBeDefined();
    expect(c4!.start).toBe(10); // 12 - 2
    expect(c4!.end).toBe(12);   // 14 - 2
  });

  it("a caption inside the cut disappears", () => {
    // c2 is at 4-6. Cut 2-4.
    // c2 starts at 4. The cut is [2,4].
    // Does c2 disappear?
    // The cut removes [2,4]. c2 is [4,6].
    // c2 starts exactly at the end of the cut.
    // Usually, if a cue is entirely within the removed range, it goes.
    // c2 is NOT within [2,4]. It starts at 4.
    // Let's pick a cue inside. c1 is 1-3. Cut 2-4.
    // c1 overlaps. It should be shortened or removed?
    // Spec: "remove the pieces that now lie inside the range".
    // rippleTimeline handles cues.
    // If a cue is entirely inside the removed time, it is removed.
    // Let's test a cue entirely inside.
    const p2 = project();
    p2.cues = [cue("c_in", 2.5, 3.5)];
    cutRange(p2, 2, 4);
    expect(p2.cues.find(c => c.id === "c_in")).toBeUndefined();
  });

  it("cutting everything returns false", () => {
    const p = project();
    // Total length 20.
    // Cut 0 to 20.
    const changed = cutRange(p, 0, 20);
    expect(changed).toBe(false);
  });

  it("a cut shorter than 0.2 s returns false and changes nothing", () => {
    const p = project();
    const before = structuredClone(p.clips);
    expect(cutRange(p, 5, 5.1)).toBe(false);
    expect(p.clips).toEqual(before);
  });

  it("a cut that would leave less than 0.5 s returns false and changes nothing", () => {
    const p = project();
    const before = structuredClone(p.clips);
    expect(cutRange(p, 0.2, 20)).toBe(false);
    expect(p.clips).toEqual(before);
  });

  it("cutRange with fractional start", () => {
    const p = project();
    const changed = cutRange(p, 9.97, 14);
    expect(changed).toBe(true);
    expect(p.clips.length).toBe(2);
    expect(p.clips[0].id).toBe("A");
    expect(p.clips[0].inPoint).toBe(0);
    expect(p.clips[0].outPoint).toBe(10);
    const layouts = layoutClips(p.clips);
    expect(layouts[layouts.length - 1].end).toBe(16);
  });

  it("a cut that starts inside a fade is made smaller, never larger", () => {
    const p = project();
    // Set a 1s crossfade transition on clip A (into B)
    p.clips[0].transition = { type: "fade", duration: 1 };
    
    // Layout:
    // A: 0-10, transitionOut 1
    // B: 9-19 (starts at 10-1=9), transitionIn 1
    // Total length: 19
    
    const initialLength = layoutClips(p.clips)[1].end;
    expect(initialLength).toBe(19);
    
    // Cut from 9.5 to 10.5 (inside the overlap 9-10 and into B)
    // Expected removal: 1s. Expected new length: 18s.
    const changed = cutRange(p, 9.5, 10.5);
    
    expect(changed).toBe(true);
    const layoutsAfter = layoutClips(p.clips);
    const newLength = layoutsAfter[layoutsAfter.length - 1].end;
    expect(newLength).toBeLessThanOrEqual(initialLength);
    expect(newLength).toBeGreaterThanOrEqual(initialLength - 2);
  });

  it("start inside a fade", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10, { transition: { type: "fade", duration: 0.45 } }), clip("B", 3, { assetId: "b" })];
    expect(cutRange(p, 9.8, 10.4)).toBe(true);
    expect(projectDuration(p.clips)).toBeLessThan(12.55);
    expect(p.clips.length).toBe(2);
    expect(p.clips[0].id).toBe("A");
    expect(p.clips[0].outPoint).toBeCloseTo(9.8, 2);
  });

  it("end inside a fade", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10, { transition: { type: "fade", duration: 0.45 } }), clip("B", 3, { assetId: "b" })];
    expect(cutRange(p, 8.0, 9.8)).toBe(true);
    expect(projectDuration(p.clips)).toBeLessThan(11.55);
    expect(p.clips[0].id).toBe("A");
    expect(p.clips[0].outPoint).toBe(8);
  });

  it("a cut entirely inside a fade does nothing", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 10, { transition: { type: "fade", duration: 0.45 } }), clip("B", 3, { assetId: "b" })];
    const before = structuredClone(p.clips);
    expect(cutRange(p, 9.6, 9.9)).toBe(false);
    expect(p.clips).toEqual(before);
  });

  it("real case: a short clip that starts inside the fade and ends 0.085 s before its end", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 20, { transition: { type: "fade", duration: 0.45 } }), clip("B", 1.105, { assetId: "b" }), clip("C", 0.81, { assetId: "c" })];
    expect(cutRange(p, 19.97, 20.57)).toBe(true);
    expect(projectDuration(p.clips)).toBeGreaterThan(20.5);
    expect(projectDuration(p.clips)).toBeLessThan(21.465);
    const layouts = layoutClips(p.clips);
    for (const l of layouts) {
      expect(l.duration).toBeGreaterThan(0);
    }
  });
});

describe("teaserToFront", () => {
  it("teaser from the middle of a clip: length grows by the range, first piece's inPoint/outPoint match", () => {
    const p = project();
    const initialLength = layoutClips(p.clips)[1].end;
    
    // Teaser from 2 to 4 (length 2)
    const changed = teaserToFront(p, 2, 4);
    expect(changed).toBe(true);
    
    const layouts = layoutClips(p.clips);
    const newLength = layouts[layouts.length - 1].end;
    expect(newLength).toBe(initialLength + 2);
    
    const firstClip = p.clips[0];
    // Original clip A: inPoint 0, outPoint 10, speed 1.
    // Range 2-4.
    // srcStart = 0 + (2-0)*1 = 2.
    // srcEnd = 0 + (4-0)*1 = 4.
    expect(firstClip.inPoint).toBe(2);
    expect(firstClip.outPoint).toBe(4);
  });

  it("there is a copied caption near 0 and the original caption moved later by the teaser length", () => {
    const p = project();
    // c1 is 1-3. Range 2-4.
    // Overlap: 2-3.
    // Shifted: 0-1.
    // Original c1 (1-3) moves to 3-5 (shifted by 2).
    
    teaserToFront(p, 2, 4);
    
    // Find copied cue
    // The copied cue should have start near 0.
    const copied = p.cues.find(c => c.start >= 0 && c.start < 0.1 && c.id !== "c1");
    expect(copied).toBeDefined();
    expect(copied!.start).toBeCloseTo(0);
    expect(copied!.end).toBeCloseTo(1);
    
    // Find original c1
    const original = p.cues.find(c => c.id === "c1");
    expect(original).toBeDefined();
    expect(original!.start).toBeCloseTo(3); // 1 + 2
    expect(original!.end).toBeCloseTo(5);   // 3 + 2
  });

  it("teaserToFront shifts overlays", () => {
    const p = project();
    p.overlays = [createTextOverlay("banner", 0, 5)];
    teaserToFront(p, 2, 4);
    expect(p.overlays[0].start).toBe(0);
    expect(p.overlays[0].end).toBe(7);
  });
});

describe("cutRange at a fade", () => {
  const fadedProject = (): VideoProject => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("lead", 15.31, { assetId: "lead" }),
      clip("N", 60, { assetId: "n", inPoint: 41.71, outPoint: 44.31, transition: { type: "fade", duration: 0.5 } }),
      clip("N1", 80, { assetId: "n1", inPoint: 57.03, outPoint: 70.25 }),
    ];
    return p;
  };

  it("cut ending in a fade leaves no stub, keeps the fade and moves the next clip's inPoint", () => {
    const p = fadedProject();
    const oldLength = projectDuration(p.clips);
    const count = p.clips.length;
    expect(cutRange(p, 16.94, 17.60)).toBe(true);
    expect(p.clips.length).toBe(count);
    const n = p.clips.find((c) => c.id === "N")!;
    const n1 = p.clips.find((c) => c.id === "N1")!;
    expect(n.inPoint).toBeCloseTo(41.71, 2);
    expect(n.outPoint).toBeCloseTo(43.34, 2);
    expect(n.transition).toEqual({ type: "fade", duration: 0.5 });
    expect(n1.inPoint).toBeCloseTo(57.22, 2);
    expect(n1.outPoint).toBeCloseTo(70.25, 2);
    expect(projectDuration(p.clips)).toBeLessThan(oldLength);
  });

  it("mirror: cut starting in a fade leaves no stub, keeps the fade and trims the previous clip's outPoint", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { transition: { type: "fade", duration: 0.5 } }),
      clip("B", 5, { assetId: "b" }),
    ];
    expect(cutRange(p, 9.7, 10.5)).toBe(true);
    expect(p.clips.length).toBe(2);
    const a = p.clips.find((c) => c.id === "A")!;
    const b = p.clips.find((c) => c.id === "B")!;
    expect(a.outPoint).toBeCloseTo(9.7, 2);
    expect(a.transition).toEqual({ type: "fade", duration: 0.5 });
    expect(b.inPoint).toBeCloseTo(1.0, 2);
    expect(b.outPoint).toBeCloseTo(5, 2);
  });

  it("a cut that ends before the fade starts is unchanged", () => {
    const p = createProject({ name: "t" });
    p.clips = [
      clip("A", 10, { transition: { type: "fade", duration: 0.5 } }),
      clip("B", 4, { assetId: "b" }),
    ];
    expect(cutRange(p, 6, 8)).toBe(true);
    expect(p.clips.length).toBe(3);
    expect(p.clips[0].id).toBe("A");
    expect(p.clips[0].outPoint).toBe(6);
    expect(p.clips[0].transition.type).toBe("none");
    expect(p.clips[1].inPoint).toBe(8);
    expect(p.clips[1].outPoint).toBe(10);
    expect(p.clips[1].transition).toEqual({ type: "fade", duration: 0.5 });
    expect(p.clips[2].inPoint).toBe(0);
    expect(projectDuration(p.clips)).toBeCloseTo(11.5, 5);
  });

  it("drops a caption cue inside the cut and moves a later cue earlier", () => {
    const p = fadedProject();
    p.cues = [cue("inside", 17.0, 17.3), cue("after", 20, 21)];
    expect(cutRange(p, 16.94, 17.60)).toBe(true);
    expect(p.cues.find((c) => c.id === "inside")).toBeUndefined();
    const after = p.cues.find((c) => c.id === "after");
    expect(after).toBeDefined();
    expect(after!.start).toBeCloseTo(18.84, 2);
    expect(after!.end).toBeCloseTo(19.84, 2);
    expect(after!.start).toBeLessThan(20);
  });
});
