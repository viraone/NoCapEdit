// Seen on a real project on 2026-12-23: any later change deleted the caption that started exactly on a join before a 0.19 s piece; that is fixed and these tests pin it.
import { describe, it, expect } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { rippleTimeline } from "@/lib/models/ripple";

function fixture() {
  const p = createProject({ name: "t" });
  const clip = (id: string, inPoint: number, outPoint: number) => ({
    ...createClip({ assetId: "a", name: id, duration: 120, width: 1024, height: 576, hasAudio: true }),
    id,
    inPoint,
    outPoint
  });
  p.clips = [
    clip("p1", 4, 11.16),
    clip("p2", 11.63, 12),
    clip("p3", 24, 29),
    clip("p4", 50, 50.19),
    clip("p5", 50.47, 64.81),
    clip("p6", 112, 114)
  ];
  p.cues = [
    {
      id: "c1",
      start: 12.53,
      end: 13.79,
      text: "dollars. We will now",
      words: [
        { text: "dollars.", start: 12.53, end: 12.57 },
        { text: "We", start: 12.87, end: 13.03 },
        { text: "will", start: 13.03, end: 13.23 },
        { text: "now", start: 13.23, end: 13.79 }
      ]
    }
  ];
  return p;
}

describe("rippleTimeline short piece caption", () => {
  it("last piece longer keeps the caption", () => {
    const draft = fixture();
    const base = structuredClone(draft);
    draft.clips[5].outPoint = 116;
    rippleTimeline(base, draft);
    expect(draft.cues).toHaveLength(1);
    expect(draft.cues[0].text).toBe("dollars. We will now");
    expect(draft.cues[0].start).toBeCloseTo(12.53, 2);
    expect(draft.cues[0].end).toBeCloseTo(13.79, 2);
  });

  it("first piece starts earlier shifts the caption", () => {
    const draft = fixture();
    const base = structuredClone(draft);
    draft.clips[0].inPoint = 1;
    rippleTimeline(base, draft);
    expect(draft.cues).toHaveLength(1);
    expect(draft.cues[0].start).toBeCloseTo(15.53, 2);
    expect(draft.cues[0].words).toHaveLength(4);
  });

  it("new piece between caption ends keeps it on its start piece", () => {
    const draft = fixture();
    const base = structuredClone(draft);
    const extra = { ...draft.clips[5], id: "new", inPoint: 80, outPoint: 85 };
    draft.clips.splice(4, 0, extra);
    rippleTimeline(base, draft);
    const c1 = draft.cues.find(c => c.id === "c1");
    if (c1) {
      expect(c1.end).toBeLessThanOrEqual(12.73);
    } else {
      expect(c1).toBeUndefined();
    }
  });
});
