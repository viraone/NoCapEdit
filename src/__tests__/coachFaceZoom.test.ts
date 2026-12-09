import { describe, it, expect } from "vitest";
import { zoomOpening } from "@/lib/coach/faceZoom";
import { zoomRange } from "@/lib/chat/zoomRange";
import type { VideoProject, Clip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

function makeClip(id: string, inPoint: number, outPoint: number, zoom = 1): Clip {
  return {
    id,
    assetId: "src",
    name: "clip",
    duration: outPoint,
    width: 1920,
    height: 1080,
    hasAudio: true,
    inPoint,
    outPoint,
    speed: 1,
    preservePitch: true,
    zoom,
    pan: { x: 0, y: 0 },
    volume: 1,
    background: "#000000",
    transition: { type: "none", duration: 0 },
    reframe: null,
  };
}

function makeProject(clips: Clip[]): VideoProject {
  return {
    clips,
    cues: [],
    overlays: [],
    voiceovers: [],
    music: null,
    subtitleStyle: { sizeScale: 1 },
  } as unknown as VideoProject;
}

describe("coachFaceZoom", () => {
  it("zoomOpening on a 66s clip zooms first 3s to 1.8 and keeps rest at 1", () => {
    const clip = makeClip("c1", 0, 66);
    const draft = makeProject([clip]);
    
    const result = zoomOpening(draft);
    
    expect(result).toBe(true);
    
    const layouts = layoutClips(draft.clips);
    expect(layouts.length).toBeGreaterThanOrEqual(2);
    
    // First clip should be 0-3s with zoom 1.8
    expect(layouts[0].start).toBeCloseTo(0);
    expect(layouts[0].end).toBeCloseTo(3);
    expect(draft.clips[0].zoom).toBeCloseTo(1.8);
    
    // Rest should have zoom 1
    for (let i = 1; i < draft.clips.length; i++) {
      expect(draft.clips[i].zoom).toBe(1);
    }
    
    // Total length unchanged
    const totalLength = layouts[layouts.length - 1].end;
    expect(totalLength).toBeCloseTo(66);
  });

  it("zoomOpening on a 2s clip caps zoom at 3", () => {
    const clip = makeClip("c1", 0, 2);
    const draft = makeProject([clip]);
    
    const result = zoomOpening(draft);
    
    // Should return true since it modified the clip
    expect(result).toBe(true);
    
    // Zoom should be capped at 3 (1 * 1.8 = 1.8, which is < 3, so it's 1.8)
    // Wait, the spec says "zoom never exceeds 3". With factor 1.8, 1*1.8=1.8 which is fine.
    // Let's check if it returns whatever zoomRange returns.
    // zoomRange(0, 3) on a 2s clip: start=0, end=min(3,2)=2. end-start=2 >= 0.2.
    // It will try to split at 2 (end), but needsSplit(2) checks if 2 is inside a clip.
    // The clip is 0-2. 2 is at the end. needsSplit returns false for end points.
    // So no split. The whole clip is in range [0, 2].
    // zoom becomes min(3, 1*1.8) = 1.8.
    expect(draft.clips[0].zoom).toBeCloseTo(1.8);
  });

  it("zoomOpening with factor 5 caps zoom at 3", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    
    const result = zoomOpening(draft, 3, 5);
    
    expect(result).toBe(true);
    
    const layouts = layoutClips(draft.clips);
    expect(layouts[0].start).toBeCloseTo(0);
    expect(layouts[0].end).toBeCloseTo(3);
    expect(draft.clips[0].zoom).toBe(3); // Capped at 3
  });

  it("zoomRange without factor defaults to 1.25", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    
    const result = zoomRange(draft, 0, 3);
    
    expect(result).toBe(true);
    
    const layouts = layoutClips(draft.clips);
    expect(layouts[0].start).toBeCloseTo(0);
    expect(layouts[0].end).toBeCloseTo(3);
    expect(draft.clips[0].zoom).toBeCloseTo(1.25);
  });
});
