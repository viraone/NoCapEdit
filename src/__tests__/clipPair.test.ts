import { describe, it, expect } from "vitest";
import { createClip } from "@/lib/models/project";
import { clipPair } from "@/lib/audio/clipPair";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("clipPair", () => {
  it("pairs a middle clip with the next when not near the start", () => {
    const clips = [clip("A", 10), clip("B", 10), clip("C", 10)];
    expect(clipPair(clips, "B", false)).toEqual({ ids: ["B", "C"], other: "next" });
  });

  it("pairs a middle clip with the previous when near the start", () => {
    const clips = [clip("A", 10), clip("B", 10), clip("C", 10)];
    expect(clipPair(clips, "B", true)).toEqual({ ids: ["A", "B"], other: "previous" });
  });

  it("pairs the first clip with the next when near the start (nothing before it)", () => {
    const clips = [clip("A", 10), clip("B", 10), clip("C", 10)];
    expect(clipPair(clips, "A", true)).toEqual({ ids: ["A", "B"], other: "next" });
  });

  it("pairs the last clip with the previous when not near the start", () => {
    const clips = [clip("A", 10), clip("B", 10), clip("C", 10)];
    expect(clipPair(clips, "C", false)).toEqual({ ids: ["B", "C"], other: "previous" });
  });

  it("returns just the clip for a single clip", () => {
    const clips = [clip("A", 10)];
    expect(clipPair(clips, "A", false)).toEqual({ ids: ["A"], other: null });
  });

  it("returns empty for an unknown id", () => {
    const clips = [clip("A", 10), clip("B", 10), clip("C", 10)];
    expect(clipPair(clips, "Z", false)).toEqual({ ids: [], other: null });
  });
});
