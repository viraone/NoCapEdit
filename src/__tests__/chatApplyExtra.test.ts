import { describe, it, expect } from "vitest";
import { applyChanges } from "@/lib/chat/applyChanges";
import type { VideoProject, Clip } from "@/lib/models/project";
import type { PlannedChange } from "@/lib/chat/changeTypes";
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

describe("applyChanges extra types", () => {
  it("zoom splits one 10 s clip into 3 with the middle zoomed and the same total length", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    const changes: PlannedChange[] = [
      { type: "zoom_laugh", summary: "zoom", from: 2, to: 8 },
    ];
    
    applyChanges(draft, changes);
    
    expect(draft.clips.length).toBe(3);
    const layouts = layoutClips(draft.clips);
    expect(layouts[0].end - layouts[0].start).toBeCloseTo(2);
    expect(layouts[1].end - layouts[1].start).toBeCloseTo(6);
    expect(layouts[2].end - layouts[2].start).toBeCloseTo(2);
    
    expect(draft.clips[0].zoom).toBe(1);
    expect(draft.clips[1].zoom).toBeCloseTo(1.25);
    expect(draft.clips[2].zoom).toBe(1);
    
    const totalLength = layouts[layouts.length - 1].end;
    expect(totalLength).toBeCloseTo(10);
  });

  it("fit_length ranges cut the video", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    const changes: PlannedChange[] = [
      { type: "fit_length", summary: "fit", ranges: [{ from: 2, to: 8 }] },
    ];
    
    applyChanges(draft, changes);
    
    const layouts = layoutClips(draft.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    expect(totalLength).toBeCloseTo(4);
  });

  it("open_with_laugh after a cut at the start copies the right part", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    const changes: PlannedChange[] = [
      { type: "cut_start", summary: "cut", seconds: 2 },
      { type: "open_with_laugh", summary: "laugh", from: 4, to: 6 },
    ];
    
    applyChanges(draft, changes);
    
    const layouts = layoutClips(draft.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    
    // Original 10s. Cut 2s from start -> 8s.
    // Laugh from 4 to 6 (original time). After cut, this is 2 to 4.
    // Teaser copies 2s from the middle.
    // Total should be 8 + 2 = 10.
    expect(totalLength).toBeCloseTo(10);
    expect(draft.clips.length).toBe(2);
  });

  it("caption_size sets sizeScale", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    const changes: PlannedChange[] = [
      { type: "caption_size", summary: "size", scale: 1.5 },
    ];
    
    applyChanges(draft, changes);
    
    expect(draft.subtitleStyle.sizeScale).toBe(1.5);
  });

  it("open_with_laugh survives a small cut covering its start", () => {
    const clip = makeClip("c1", 0, 10);
    const draft = makeProject([clip]);
    const changes: PlannedChange[] = [
      { type: "cut_fillers", summary: "cut", ranges: [{ from: 3.9, to: 4.2 }] },
      { type: "open_with_laugh", summary: "laugh", from: 4, to: 6 },
    ];
    
    applyChanges(draft, changes);
    
    const layouts = layoutClips(draft.clips);
    const totalLength = layouts.length ? layouts[layouts.length - 1].end : 0;
    
    // Original 10s. Cut 0.3s -> 9.7s.
    // Laugh from 4 to 6. Cut covers 3.9-4.2.
    // c.from (4) is inside cut (3.9-4.2), so adjFrom becomes 4.2.
    // c.to (6) is not inside cut.
    // timeAfterCuts(4.2) -> 4.2 - 0.3 = 3.9.
    // timeAfterCuts(6) -> 6 - 0.3 = 5.7.
    // Teaser length 5.7 - 3.9 = 1.8s.
    // Total length 9.7 + 1.8 = 11.5s.
    expect(totalLength).toBeCloseTo(11.5);
    expect(draft.clips.length).toBe(3); // Original split by cut, plus teaser
  });
});
