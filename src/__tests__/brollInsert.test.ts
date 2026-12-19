import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { insertPiece } from "@/lib/coach/insertPiece";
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

describe("insertPiece B-roll and music2", () => {
  it("B-roll and music2 after the insert point move by the inserted length", () => {
    const p = createProject({ name: "t" });
    p.clips = [makeClip("a", 12, 0, 12)];
    p.uppers = [makeUpper("u1", 6, 0, 3)];
    p.music2 = makeMusic(8);

    insertPiece(p, {
      at: 4,
      segments: [{ start: 0, end: 2, pan: { x: 0, y: 0 } }],
      words: [],
    });

    expect(p.uppers).toHaveLength(1);
    expect(p.uppers![0].start).toBeCloseTo(8, 4);
    expect(p.music2?.startAt).toBeCloseTo(10, 4);
  });

  it("B-roll and music2 before the insert point are unchanged", () => {
    const p = createProject({ name: "t" });
    p.clips = [makeClip("a", 12, 0, 12)];
    p.uppers = [makeUpper("u1", 2, 0, 3)];
    p.music2 = makeMusic(1);

    insertPiece(p, {
      at: 4,
      segments: [{ start: 0, end: 2, pan: { x: 0, y: 0 } }],
      words: [],
    });

    expect(p.uppers).toHaveLength(1);
    expect(p.uppers![0].start).toBeCloseTo(2, 4);
    expect(p.music2?.startAt).toBeCloseTo(1, 4);
  });

  it("a project without uppers gains no uppers key", () => {
    const p = createProject({ name: "t" });
    p.clips = [makeClip("a", 12, 0, 12)];

    insertPiece(p, {
      at: 4,
      segments: [{ start: 0, end: 2, pan: { x: 0, y: 0 } }],
      words: [],
    });

    expect(p.uppers).toBeUndefined();
  });
});
