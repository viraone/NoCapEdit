import { describe, expect, it } from "vitest";
import { keepRange } from "@/lib/coach/keepRange";
import { createClip, createProject, createTextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

function videoLength(project: ReturnType<typeof createProject>): number {
  const layouts = layoutClips(project.clips);
  return layouts.length ? layouts[layouts.length - 1].end : 0;
}

function makeProject(overlays: ReturnType<typeof createTextOverlay>[] = []) {
  const clip = createClip({ assetId: "a1", name: "clip", duration: 100, width: 1920, height: 1080, hasAudio: true });
  return createProject({ clips: [clip], overlays });
}

describe("keepRange", () => {
  it("keeps 40-60 and leaves 20s", () => {
    const p = makeProject();
    expect(keepRange(p, 40, 60)).toBe(true);
    expect(videoLength(p)).toBeCloseTo(20);
  });

  it("keeps opening title 0-3 as 0-3", () => {
    const p = makeProject([createTextOverlay("title", 0, 3)]);
    keepRange(p, 40, 60);
    expect(p.overlays[0].start).toBe(0);
    expect(p.overlays[0].end).toBe(3);
  });

  it("shifts opening title 0.5-3.5 to 0-3", () => {
    const p = makeProject([createTextOverlay("title", 0.5, 3.5)]);
    keepRange(p, 40, 60);
    expect(p.overlays[0].start).toBe(0);
    expect(p.overlays[0].end).toBe(3);
  });

  it("removes overlays at 10-12 and 70-80", () => {
    const p = makeProject([createTextOverlay("title", 10, 12), createTextOverlay("banner", 70, 80)]);
    keepRange(p, 40, 60);
    expect(p.overlays.length).toBe(0);
  });

  it("shifts overlay 45-47 to 5-7", () => {
    const p = makeProject([createTextOverlay("title", 45, 47)]);
    keepRange(p, 40, 60);
    expect(p.overlays[0].start).toBe(5);
    expect(p.overlays[0].end).toBe(7);
  });

  it("returns false for (50,40)", () => {
    const p = makeProject();
    expect(keepRange(p, 50, 40)).toBe(false);
    expect(videoLength(p)).toBeCloseTo(100);
  });

  it("returns false for (-1,10)", () => {
    const p = makeProject();
    expect(keepRange(p, -1, 10)).toBe(false);
    expect(videoLength(p)).toBeCloseTo(100);
  });

  it("returns false for (10,10.5)", () => {
    const p = makeProject();
    expect(keepRange(p, 10, 10.5)).toBe(false);
    expect(videoLength(p)).toBeCloseTo(100);
  });
});
