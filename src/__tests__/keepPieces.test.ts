import { describe, expect, it } from "vitest";
import { keepPieces } from "@/lib/coach/keepPieces";
import { createClip, createProject, createTextOverlay } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

function videoLength(project: ReturnType<typeof createProject>): number {
  const layouts = layoutClips(project.clips);
  return layouts.length ? layouts[layouts.length - 1].end : 0;
}

function makeProject(overlays: ReturnType<typeof createTextOverlay>[] = []) {
  const clip = createClip({ assetId: "a1", name: "clip", duration: 60, width: 1920, height: 1080, hasAudio: true });
  return createProject({ clips: [clip], overlays });
}

describe("keepPieces", () => {
  it("keeps three pieces of a 60s clip", () => {
    const p = makeProject();
    const pieces = [
      { start: 0, end: 10 },
      { start: 20, end: 30 },
      { start: 40, end: 50 },
    ];
    expect(keepPieces(p, pieces)).toBe(true);
    // Total length should be sum of pieces: 10 + 10 + 10 = 30
    expect(videoLength(p)).toBeCloseTo(30);
  });

  it("keeps opening title when spanning whole video", () => {
    const p = makeProject([createTextOverlay("title", 0, 3)]);
    const pieces = [
      { start: 0, end: 10 },
      { start: 20, end: 30 },
      { start: 40, end: 50 },
    ];
    keepPieces(p, pieces);
    expect(p.overlays.length).toBe(1);
    expect(p.overlays[0].start).toBe(0);
    expect(p.overlays[0].end).toBe(3);
  });

  it("returns false for overlapping pieces", () => {
    const p = makeProject();
    const initialLength = videoLength(p);
    const pieces = [
      { start: 0, end: 20 },
      { start: 10, end: 30 }, // Overlaps with previous
    ];
    expect(keepPieces(p, pieces)).toBe(false);
    expect(videoLength(p)).toBeCloseTo(initialLength);
  });

  it("cuts gap even if first/last piece spans whole timeline", () => {
    const p = makeProject();
    const pieces = [
      { start: 0, end: 20 },
      { start: 40, end: 60 },
    ];
    // keepRange(0, 60) on a 60s clip returns false (no change)
    // But gap 20-40 should be cut
    expect(keepPieces(p, pieces)).toBe(true);
    expect(videoLength(p)).toBeCloseTo(40);
  });
});
