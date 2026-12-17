import { describe, it, expect } from "vitest";
import { createClip } from "@/lib/models/project";
import { planCleanup } from "@/lib/audio/cleanClips";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("planCleanup", () => {
  it("groups clips of the same assetId into one group with ids in order", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
      clip("B", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["A", "B"]);
    expect(plan.groups).toEqual([{ assetId: "x", clipIds: ["A", "B"] }]);
    expect(plan.skipped).toEqual([]);
  });

  it("groups clips of two different assetIds in order of first appearance", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
      clip("B", 10, { assetId: "y" }),
      clip("C", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["A", "B", "C"]);
    expect(plan.groups).toEqual([
      { assetId: "x", clipIds: ["A", "C"] },
      { assetId: "y", clipIds: ["B"] },
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it("skips a clip with audioAssetId set as already-clean", () => {
    const clips = [
      clip("A", 10, { assetId: "x", audioAssetId: "existing" }),
    ];
    const plan = planCleanup(clips, ["A"]);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([{ clipId: "A", reason: "already-clean" }]);
  });

  it("skips a clip with hasAudio false as no-audio", () => {
    const clips = [
      clip("A", 10, { assetId: "x", hasAudio: false }),
    ];
    const plan = planCleanup(clips, ["A"]);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([{ clipId: "A", reason: "no-audio" }]);
  });

  it("skips an unknown id as missing", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["Z"]);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([{ clipId: "Z", reason: "missing" }]);
  });

  it("counts a repeated id once", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["A", "A"]);
    expect(plan.groups).toEqual([{ assetId: "x", clipIds: ["A"] }]);
    expect(plan.skipped).toEqual([]);
  });

  it("returns an empty plan for empty ids", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, []);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([]);
  });
});
