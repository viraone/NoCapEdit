import { describe, it, expect } from "vitest";
import { applyFaceOpening, openingClip } from "@/lib/coach/faceOpening";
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

const keyframes = [{ t: 0, x: 0, y: 0 }] as never;

describe("coachFaceOpening", () => {
  it("applyFaceOpening on a 66s clip splits and zooms first 3s", () => {
    const clip = makeClip("c1", 0, 66);
    const draft = makeProject([clip]);

    const result = applyFaceOpening(draft, 3, { zoom: 1.7, keyframes });

    expect(result).toBe(true);
    expect(draft.clips.length).toBe(2);

    const layouts = layoutClips(draft.clips);
    expect(layouts[0].end).toBeCloseTo(3);
    const totalLength = layouts[layouts.length - 1].end;
    expect(totalLength).toBeCloseTo(66);

    expect(draft.clips[0].zoom).toBeCloseTo(1.7);
    expect(draft.clips[0].reframe).not.toBeNull();
    expect(draft.clips[0].reframe!.label).toBe("Face tracking");
    expect(draft.clips[0].reframe!.zoom).toBeCloseTo(1.7);
    expect(draft.clips[0].reframe!.keyframes).toEqual(keyframes);

    expect(draft.clips[1].zoom).toBe(1);
    expect(draft.clips[1].reframe).toBeNull();
  });

  it("applyFaceOpening on a 2s clip does not split, just zooms", () => {
    const clip = makeClip("c1", 0, 2);
    const draft = makeProject([clip]);

    const result = applyFaceOpening(draft, 3, { zoom: 1.7, keyframes });

    expect(result).toBe(true);
    expect(draft.clips.length).toBe(1);
    expect(draft.clips[0].zoom).toBeCloseTo(1.7);
    expect(draft.clips[0].reframe).not.toBeNull();
    expect(draft.clips[0].reframe!.label).toBe("Face tracking");
    expect(draft.clips[0].reframe!.zoom).toBeCloseTo(1.7);
    expect(draft.clips[0].reframe!.keyframes).toEqual(keyframes);
  });

  it("applyFaceOpening on an empty project returns false", () => {
    const draft = makeProject([]);

    const result = applyFaceOpening(draft, 3, { zoom: 1.7, keyframes });

    expect(result).toBe(false);
  });

  it("openingClip returns a clone trimmed to opening seconds", () => {
    const clip = makeClip("c1", 0, 66);
    const project = makeProject([clip]);

    const clone = openingClip(project, 3);

    expect(clone).not.toBeNull();
    expect(clone).not.toBe(clip);
    expect(clone!.inPoint).toBe(0);
    expect(clone!.outPoint).toBeCloseTo(3);
    expect(project.clips[0].outPoint).toBe(66);
  });

  it("openingClip with inPoint 10 and outPoint 70 gives outPoint 13", () => {
    const clip = makeClip("c1", 10, 70);
    const project = makeProject([clip]);

    const clone = openingClip(project, 3);

    expect(clone).not.toBeNull();
    expect(clone!.inPoint).toBe(10);
    expect(clone!.outPoint).toBeCloseTo(13);
  });

  it("openingClip on a 2s clip with seconds 3 keeps original outPoint", () => {
    const clip = makeClip("c1", 0, 2);
    const project = makeProject([clip]);

    const clone = openingClip(project, 3);

    expect(clone).not.toBeNull();
    expect(clone!.outPoint).toBe(clip.outPoint);
  });
});
