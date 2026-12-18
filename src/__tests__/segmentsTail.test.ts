import { describe, expect, it } from "vitest";
import { createClip } from "@/lib/models/project";
import { planSegments } from "@/lib/ffmpeg/segments";

const clip = (id: string, duration: number) => ({
  ...createClip({ assetId: "a", name: "c", duration, width: 1080, height: 1920, hasAudio: true }),
  id,
});

describe("planSegments tail", () => {
  it("one clip with total extends the last segment to total", () => {
    const clips = [clip("c1", 10)];
    const segments = planSegments(clips, 0, { total: 53 });
    expect(segments).toHaveLength(1);
    expect(segments[0].start).toBe(0);
    expect(segments[0].end).toBe(53);
    expect(segments[0].clips).toHaveLength(1);
  });

  it("one clip without total ends at the clip end", () => {
    const clips = [clip("c1", 10)];
    const segments = planSegments(clips, 0);
    expect(segments).toHaveLength(1);
    expect(segments[0].start).toBe(0);
    expect(segments[0].end).toBe(10);
    expect(segments[0].clips).toHaveLength(1);
  });

  it("four clips with total: last end is total, contiguous, every segment has a clip", () => {
    const clips = [clip("c1", 10), clip("c2", 10), clip("c3", 10), clip("c4", 10)];
    const segments = planSegments(clips, 12, { total: 60 });
    expect(segments.length).toBeGreaterThan(1);
    expect(segments[segments.length - 1].end).toBe(60);
    for (let i = 1; i < segments.length; i++) {
      expect(segments[i].start).toBe(segments[i - 1].end);
    }
    for (const s of segments) {
      expect(s.clips.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("four clips without total: last end is the main clips end", () => {
    const clips = [clip("c1", 10), clip("c2", 10), clip("c3", 10), clip("c4", 10)];
    const segments = planSegments(clips, 12);
    expect(segments[segments.length - 1].end).toBe(40);
  });

  it("total smaller than main clips is ignored", () => {
    const clips = [clip("c1", 10), clip("c2", 10), clip("c3", 10), clip("c4", 10)];
    const segments = planSegments(clips, 12, { total: 30 });
    expect(segments[segments.length - 1].end).toBe(40);
  });
});
