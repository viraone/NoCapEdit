import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { applyRemovals, keepOnly } from "@/lib/edit/magicCut";
import type { Clip, Voiceover } from "@/lib/models/project";

const makeClip = (id: string, duration: number, inPoint: number, outPoint: number): Clip => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  inPoint,
  outPoint,
});

const makeVoiceover = (
  id: string,
  start: number,
  duration: number,
  kind: "voice" | "sfx" = "voice"
): Voiceover => ({
  id,
  kind,
  assetId: "va",
  name: "vo",
  text: "hello",
  start,
  duration,
  volume: 0.8,
  language: "en",
});

const makeProject = (voiceovers: Voiceover[]) => {
  const p = createProject({ name: "t" });
  p.clips = [makeClip("A", 10, 0, 10)];
  p.voiceovers = voiceovers;
  return p;
};

describe("applyRemovals voiceovers", () => {
  it("cut [2,4): voice-over start 3 duration 5 -> still there, start 2", () => {
    const p = makeProject([makeVoiceover("v1", 3, 5)]);

    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);

    expect(p.voiceovers).toHaveLength(1);
    expect(p.voiceovers[0].start).toBeCloseTo(2, 4);
  });

  it("cut [2,4): voice-over start 3 duration 0.5 (wholly inside the cut) -> still there, start 2", () => {
    const p = makeProject([makeVoiceover("v1", 3, 0.5)]);

    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);

    expect(p.voiceovers).toHaveLength(1);
    expect(p.voiceovers[0].start).toBeCloseTo(2, 4);
  });

  it("cut [2,4): start 1 -> 1; start 6 -> 4; start 2 -> 2; start 4 -> 2", () => {
    const p = makeProject([
      makeVoiceover("v1", 1, 1),
      makeVoiceover("v2", 6, 1),
      makeVoiceover("v3", 2, 1),
      makeVoiceover("v4", 4, 1),
    ]);

    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);

    expect(p.voiceovers.map((v) => v.id)).toEqual(["v1", "v2", "v3", "v4"]);
    expect(p.voiceovers[0].start).toBeCloseTo(1, 4);
    expect(p.voiceovers[1].start).toBeCloseTo(4, 4);
    expect(p.voiceovers[2].start).toBeCloseTo(2, 4);
    expect(p.voiceovers[3].start).toBeCloseTo(2, 4);
  });

  it("cuts [1,2) and [5,7): start 6 -> 4; start 8 -> 5", () => {
    const p = makeProject([
      makeVoiceover("v1", 6, 1),
      makeVoiceover("v2", 8, 1),
    ]);

    applyRemovals(p, [
      { start: 1, end: 2, kind: "custom" },
      { start: 5, end: 7, kind: "custom" },
    ]);

    expect(p.voiceovers.map((v) => v.id)).toEqual(["v1", "v2"]);
    expect(p.voiceovers[0].start).toBeCloseTo(4, 4);
    expect(p.voiceovers[1].start).toBeCloseTo(5, 4);
  });

  it("cut [2,4): a kind sfx item start 2.5 duration 0.3 -> still there, start 2", () => {
    const p = makeProject([makeVoiceover("v1", 2.5, 0.3, "sfx")]);

    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);

    expect(p.voiceovers).toHaveLength(1);
    expect(p.voiceovers[0].start).toBeCloseTo(2, 4);
  });
});

describe("keepOnly voiceovers", () => {
  it("keepOnly(3,8): voice-overs at start 1, 4, 9 -> only the one at 4 remains, with start 1", () => {
    const p = makeProject([
      makeVoiceover("v1", 1, 1),
      makeVoiceover("v2", 4, 1),
      makeVoiceover("v3", 9, 1),
    ]);

    keepOnly(p, 3, 8);

    expect(p.voiceovers.map((v) => v.id)).toEqual(["v2"]);
    expect(p.voiceovers[0].start).toBeCloseTo(1, 4);
  });

  it("keepOnly(3,8): start 2 duration 5 -> removed", () => {
    const p = makeProject([makeVoiceover("v1", 2, 5)]);

    keepOnly(p, 3, 8);

    expect(p.voiceovers).toHaveLength(0);
  });

  it("keepOnly(3,8): start 3 -> kept with start 0; start 8 -> removed", () => {
    const p = makeProject([
      makeVoiceover("v1", 3, 1),
      makeVoiceover("v2", 8, 1),
    ]);

    keepOnly(p, 3, 8);

    expect(p.voiceovers.map((v) => v.id)).toEqual(["v1"]);
    expect(p.voiceovers[0].start).toBeCloseTo(0, 4);
  });
});
