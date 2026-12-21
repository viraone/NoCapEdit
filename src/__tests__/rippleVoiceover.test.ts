import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { rippleTimeline } from "@/lib/models/ripple";
import type { Clip, Voiceover } from "@/lib/models/project";

const makeClip = (id: string, duration: number, inPoint: number, outPoint: number): Clip => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  inPoint,
  outPoint,
});

const makeVoiceover = (start: number): Voiceover => ({
  id: "v1",
  kind: "voice",
  assetId: "va",
  name: "vo",
  text: "hello",
  start,
  duration: 2,
  volume: 0.8,
  language: "en",
});

const baseClips = [
  makeClip("a", 12, 0, 4),
  makeClip("b", 12, 4, 8),
  makeClip("c", 12, 8, 12),
];

const makeBase = (start: number) => {
  const p = createProject({ name: "t" });
  p.clips = [...baseClips];
  p.voiceovers = [makeVoiceover(start)];
  return p;
};

const makeNext = (clips: Clip[], start: number) => {
  const p = createProject({ name: "t" });
  p.clips = clips;
  p.voiceovers = [makeVoiceover(start)];
  return p;
};

describe("rippleTimeline voiceovers", () => {
  it("b removed: start 5 -> 4", () => {
    const base = makeBase(5);
    const next = makeNext([baseClips[0], baseClips[2]], 5);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(4, 4);
  });

  it("b removed: start 4 -> 4", () => {
    const base = makeBase(4);
    const next = makeNext([baseClips[0], baseClips[2]], 4);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(4, 4);
  });

  it("b removed: start 7.9 -> 4", () => {
    const base = makeBase(7.9);
    const next = makeNext([baseClips[0], baseClips[2]], 7.9);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(4, 4);
  });

  it("b removed: start 9 -> 5", () => {
    const base = makeBase(9);
    const next = makeNext([baseClips[0], baseClips[2]], 9);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(5, 4);
  });

  it("b removed: start 2 -> 2", () => {
    const base = makeBase(2);
    const next = makeNext([baseClips[0], baseClips[2]], 2);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(2, 4);
  });

  it("a removed: start 1 -> 0", () => {
    const base = makeBase(1);
    const next = makeNext([baseClips[1], baseClips[2]], 1);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(0, 4);
  });

  it("b trimmed: start 5 -> 4", () => {
    const trimmedB = { ...baseClips[1], inPoint: 6 };
    const base = makeBase(5);
    const next = makeNext([baseClips[0], trimmedB, baseClips[2]], 5);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(4, 4);
  });

  it("b trimmed: start 9 -> 7", () => {
    const trimmedB = { ...baseClips[1], inPoint: 6 };
    const base = makeBase(9);
    const next = makeNext([baseClips[0], trimmedB, baseClips[2]], 9);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(7, 4);
  });

  it("b removed, start 5: voiceover preserved and base unchanged", () => {
    const base = makeBase(5);
    const next = makeNext([baseClips[0], baseClips[2]], 5);

    rippleTimeline(base, next);

    expect(next.voiceovers).toHaveLength(1);
    expect(next.voiceovers[0].duration).toBeCloseTo(2, 4);
    expect(next.voiceovers[0].volume).toBeCloseTo(0.8, 4);
    expect(next.voiceovers[0].name).toBe("vo");
    expect(next.voiceovers[0].assetId).toBe("va");
    expect(base.voiceovers[0].start).toBeCloseTo(5, 4);
  });

  it("same clips, next start altered to 1 -> restored to 5", () => {
    const base = makeBase(5);
    const next = makeNext([...baseClips], 1);

    rippleTimeline(base, next);

    expect(next.voiceovers[0].start).toBeCloseTo(5, 4);
  });
});
