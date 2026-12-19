import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { cutRange } from "@/lib/coach/edits";
import type { Clip, MusicTrack, UpperClip } from "@/lib/models/project";

const makeClip = (id: string, duration: number, inPoint: number, outPoint: number): Clip => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  inPoint,
  outPoint,
});

const makeUpper = (id: string, start: number, inPoint: number, outPoint: number): UpperClip => {
  const clip = makeClip(id, 12, inPoint, outPoint);
  return { clip, start };
};

const makeMusic = (startAt: number): MusicTrack => ({
  assetId: "m",
  name: "m",
  duration: 10,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  startOffset: 0,
  loop: false,
  startAt,
});

describe("cutRange B-roll and music2", () => {
  it("B-roll 3s at 6 -> start 4, music2 startAt 8 -> 6", () => {
    const p = createProject({ name: "t" });
    p.clips = [makeClip("a", 12, 0, 12)];
    p.uppers = [makeUpper("u1", 6, 0, 3)];
    p.music2 = makeMusic(8);

    const changed = cutRange(p, 2, 4);

    expect(changed).toBe(true);
    expect(p.uppers).toHaveLength(1);
    expect(p.uppers![0].start).toBeCloseTo(4, 4);
    expect(p.music2?.startAt).toBeCloseTo(6, 4);
  });

  it("no uppers -> no uppers key added", () => {
    const p = createProject({ name: "t" });
    p.clips = [makeClip("a", 12, 0, 12)];

    const changed = cutRange(p, 2, 4);

    expect(changed).toBe(true);
    expect(p.uppers).toBeUndefined();
  });
});
