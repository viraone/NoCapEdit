import { describe, it, expect } from "vitest";
import { laughterOnTimeline } from "@/lib/coach/nearLaugh";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip } from "@/lib/models/project";

function makeClip(name: string, assetId: string, inPoint: number, outPoint: number, speed = 1): Clip {
  const c = createClip({
    assetId,
    name,
    duration: outPoint,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  c.inPoint = inPoint;
  c.outPoint = outPoint;
  c.speed = speed;
  return c;
}

function makeProject(clips: Clip[]): VideoProject {
  return createProject({
    clips,
    cues: [],
    overlays: [],
    music: null,
  });
}

describe("laughterOnTimeline", () => {
  it("returns null for null laughter", () => {
    const clips = [makeClip("c1", "a1", 0, 90)];
    const project = makeProject(clips);
    expect(laughterOnTimeline(project, null)).toBeNull();
  });

  it("maps a laugh in a single clip correctly", () => {
    const clips = [makeClip("c1", "a1", 0, 90)];
    const project = makeProject(clips);
    const laughter = [{ assetId: "a1", start: 40, end: 41 }];
    const result = laughterOnTimeline(project, laughter);
    expect(result).toEqual([{ start: 40, end: 41 }]);
  });

  it("maps a laugh across multiple clips of the same asset", () => {
    // Clip 1: 0-10 (timeline 0-10)
    // Clip 2: 20-90 (timeline 10-80)
    const clips = [
      makeClip("c1", "a1", 0, 10),
      makeClip("c2", "a1", 20, 90),
    ];
    const project = makeProject(clips);
    
    // Laugh at file 40-41. 
    // Clip 1 (0-10): 40 is outside.
    // Clip 2 (20-90): 40 is inside.
    // Layout start for Clip 2 is 10.
    // a = max(40, 20) = 40
    // b = min(41, 90) = 41
    // start = 10 + (40 - 20) / 1 = 30
    // end = 10 + (41 - 20) / 1 = 31
    const laughter = [{ assetId: "a1", start: 40, end: 41 }];
    const result = laughterOnTimeline(project, laughter);
    expect(result).toEqual([{ start: 30, end: 31 }]);
  });

  it("removes laughs in cut parts", () => {
    // Clip 1: 0-10
    // Clip 2: 20-90
    // Laugh at file 12-13.
    // Clip 1 (0-10): 12 > 10, so b <= a (min(13,10)=10, max(12,0)=12, 10<=12) -> skip
    // Clip 2 (20-90): 12 < 20, so b <= a (min(13,90)=13, max(12,20)=20, 13<=20) -> skip
    const clips = [
      makeClip("c1", "a1", 0, 10),
      makeClip("c2", "a1", 20, 90),
    ];
    const project = makeProject(clips);
    const laughter = [{ assetId: "a1", start: 12, end: 13 }];
    const result = laughterOnTimeline(project, laughter);
    expect(result).toEqual([]);
  });

  it("handles speed correctly", () => {
    // Clip: 0-90, speed 2
    // Laugh at file 40-41
    // a = 40, b = 41
    // start = 0 + (40 - 0) / 2 = 20
    // end = 0 + (41 - 0) / 2 = 20.5
    const clips = [makeClip("c1", "a1", 0, 90, 2)];
    const project = makeProject(clips);
    const laughter = [{ assetId: "a1", start: 40, end: 41 }];
    const result = laughterOnTimeline(project, laughter);
    expect(result).toEqual([{ start: 20, end: 20.5 }]);
  });
});
