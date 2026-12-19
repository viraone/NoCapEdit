import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { rippleTimeline } from "@/lib/models/ripple";
import { upperLength } from "@/lib/models/upper";
import type { Clip, MusicTrack, UpperClip } from "@/lib/models/project";

const makeClip = (id: string, duration: number, inPoint: number, outPoint: number): Clip => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  inPoint,
  outPoint,
});

describe("rippleTimeline B-roll and music2", () => {
  const baseClips = [
    makeClip("a", 12, 0, 2),
    makeClip("b", 12, 2, 4),
    makeClip("c", 12, 4, 12),
  ];

  const makeBase = () => {
    const p = createProject({ name: "t" });
    p.clips = [...baseClips];
    return p;
  };

  const makeNext = (removeB = true) => {
    const p = createProject({ name: "t" });
    p.clips = removeB ? [baseClips[0], baseClips[2]] : [...baseClips];
    return p;
  };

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

  it("B-roll 3s at 6 -> start 4, length 3; music2 startAt 8 -> 6", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 6, 0, 3)];
    next.uppers = [makeUpper("u1", 6, 0, 3)];
    base.music2 = makeMusic(8);
    next.music2 = makeMusic(8);

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(1);
    expect(next.uppers![0].start).toBeCloseTo(4, 4);
    expect(upperLength(next.uppers![0].clip)).toBeCloseTo(3, 4);
    expect(next.music2?.startAt).toBeCloseTo(6, 4);
  });

  it("B-roll 3s at 3 -> start 2, length 2", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 3, 0, 3)];
    next.uppers = [makeUpper("u1", 3, 0, 3)];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(1);
    expect(next.uppers![0].start).toBeCloseTo(2, 4);
    expect(upperLength(next.uppers![0].clip)).toBeCloseTo(2, 4);
  });

  it("B-roll 2s at 1 -> start 1, length 1", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 1, 0, 2)];
    next.uppers = [makeUpper("u1", 1, 0, 2)];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(1);
    expect(next.uppers![0].start).toBeCloseTo(1, 4);
    expect(upperLength(next.uppers![0].clip)).toBeCloseTo(1, 4);
  });

  it("B-roll 1s at 2.5 (all inside b) -> still there, start 2, length 1", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 2.5, 0, 1)];
    next.uppers = [makeUpper("u1", 2.5, 0, 1)];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(1);
    expect(next.uppers![0].start).toBeCloseTo(2, 4);
    expect(upperLength(next.uppers![0].clip)).toBeCloseTo(1, 4);
  });

  it("B-roll 8s at 1 (spans all three) -> start 1, length 6", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 1, 0, 8)];
    next.uppers = [makeUpper("u1", 1, 0, 8)];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(1);
    expect(next.uppers![0].start).toBeCloseTo(1, 4);
    expect(upperLength(next.uppers![0].clip)).toBeCloseTo(6, 4);
  });

  it("the edit removed the B-roll in next -> stays removed", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 6, 0, 3)];
    next.uppers = [];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(0);
  });

  it("same clips, same upper ids, next shifted -> restored from base", () => {
    const base = makeBase();
    const next = makeNext(false);
    base.uppers = [makeUpper("u1", 6, 0, 3)];
    next.uppers = [makeUpper("u1", 7, 0, 3)];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(1);
    expect(next.uppers![0].start).toBeCloseTo(6, 4);
  });

  it("same clips, next has a second upper added (a split) -> next left alone", () => {
    const base = makeBase();
    const next = makeNext(false);
    base.uppers = [makeUpper("u1", 6, 0, 3)];
    next.uppers = [makeUpper("u1", 6, 0, 1.5), makeUpper("u2", 7.5, 1.5, 3)];

    rippleTimeline(base, next);

    expect(next.uppers).toHaveLength(2);
    expect(next.uppers![0].start).toBeCloseTo(6, 4);
    expect(next.uppers![1].start).toBeCloseTo(7.5, 4);
  });

  it("a B-roll slid to the cut point is shortened, not the one after it", () => {
    const base = makeBase();
    const next = makeNext();
    base.uppers = [makeUpper("u1", 2.5, 0, 1), makeUpper("u2", 4.5, 0, 2)];
    next.uppers = [makeUpper("u1", 2.5, 0, 1), makeUpper("u2", 4.5, 0, 2)];

    rippleTimeline(base, next);

    expect(next.uppers![0].start).toBeCloseTo(2, 4);
    expect(upperLength(next.uppers![0].clip)).toBeCloseTo(0.5, 4);
    expect(next.uppers![1].start).toBeCloseTo(2.5, 4);
    expect(upperLength(next.uppers![1].clip)).toBeCloseTo(2, 4);
  });

  it("no uppers in base or next -> no uppers key added", () => {
    const base = makeBase();
    const next = makeNext();

    rippleTimeline(base, next);

    expect(next.uppers).toBeUndefined();
  });
});
