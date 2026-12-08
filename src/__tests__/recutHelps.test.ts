import { describe, it, expect } from "vitest";
import { recutHelps } from "@/lib/coach/recutHelps";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";

function makeClip(name: string, inPoint: number, outPoint: number, speed = 1): Clip {
  const c = createClip({
    assetId: `asset-${name}`,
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

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  const clips = [makeClip("moment-1", 0, 90)];
  const cues: CaptionCue[] = [];
  return createProject({
    clips,
    cues,
    overlays: [],
    music: null,
    ...overrides,
  });
}

describe("recutHelps", () => {
  it("returns false when framing is waist", () => {
    const p = makeProject({
      reel: { index: 0, title: "t", score: 1, start: 0, end: 10, framing: "waist" },
    });
    expect(recutHelps(p)).toBe(false);
  });

  it("returns true when framing is full", () => {
    const p = makeProject({
      reel: { index: 0, title: "t", score: 1, start: 0, end: 10, framing: "full" },
    });
    expect(recutHelps(p)).toBe(true);
  });

  it("returns true when framing is wide", () => {
    const p = makeProject({
      reel: { index: 0, title: "t", score: 1, start: 0, end: 10, framing: "wide" },
    });
    expect(recutHelps(p)).toBe(true);
  });

  it("returns false when no framing and a reframe zoom 1.41", () => {
    const p = makeProject({
      reel: { index: 0, title: "t", score: 1, start: 0, end: 10 },
    });
    p.clips[0].reframe = { keyframes: [], label: "Face tracking", zoom: 1.41 };
    expect(recutHelps(p)).toBe(false);
  });

  it("returns true when no framing and no reframe", () => {
    const p = makeProject({
      reel: { index: 0, title: "t", score: 1, start: 0, end: 10 },
    });
    expect(recutHelps(p)).toBe(true);
  });

  it("returns true when no framing and reframe zoom 1", () => {
    const p = makeProject({
      reel: { index: 0, title: "t", score: 1, start: 0, end: 10 },
    });
    p.clips[0].reframe = { keyframes: [], label: "Face tracking", zoom: 1 };
    expect(recutHelps(p)).toBe(true);
  });
});
