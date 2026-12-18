import { describe, expect, it } from "vitest";
import { cutVersions, joinFor } from "@/lib/edit/cutVersions";
import { createClip, createProject, type VideoProject } from "@/lib/models/project";

const clip = (id: string, from: number, to: number) => ({
  ...createClip({ assetId: "a", name: id, duration: 60, width: 1920, height: 1080, hasAudio: true }),
  id,
  inPoint: from,
  outPoint: to,
});
/** Two 5 s pieces of a 60 s source, with a word ending at 4.2 s and the next starting at 5.6 s on the timeline. */
const project = (words = true): VideoProject => {
  const p = createProject({ name: "t" });
  p.clips = [clip("A", 0, 5), clip("B", 20, 25)];
  const cue = { id: "c", start: 3.8, end: 6, text: "sealed. To", words: [{ text: "sealed.", start: 3.8, end: 4.2 }, { text: "To", start: 5.6, end: 6 }] };
  p.cues = words ? [cue as VideoProject["cues"][number]] : [];
  return p;
};
const ids = (p: VideoProject) => cutVersions(p, joinFor(p, "A")!).map((v) => v.id);

describe("cut versions", () => {
  it("finds the join after a clip, or before the last one", () => {
    const p = project();
    expect(joinFor(p, "A")).toEqual({ leftId: "A", rightId: "B", time: 5 });
    expect(joinFor(p, "B")).toEqual({ leftId: "A", rightId: "B", time: 5 });
    p.clips = [p.clips[0]];
    expect(joinFor(p, "A")).toBeNull();
  });

  it("tightens the pause to just around the words, though the source runs on", () => {
    const p = project();
    cutVersions(p, joinFor(p, "A")!).find((v) => v.id === "tighter")!.apply(p);
    expect(p.clips[0].outPoint).toBeCloseTo(4.3);
    expect(p.clips[1].inPoint).toBeCloseTo(20.5);
  });

  it("offers no tighter pause without words, and a straight cut only over a transition", () => {
    expect(ids(project(false))).not.toContain("tighter");
    expect(ids(project())).not.toContain("cut");
    const p = project();
    p.clips[0].transition.type = "fade";
    expect(ids(p)).toContain("cut");
  });

  it("never brings in footage that was not there", () => {
    const base = project();
    for (const v of cutVersions(base, joinFor(base, "A")!)) {
      const p = project();
      v.apply(p);
      p.clips.forEach((c, i) => {
        expect(c.inPoint).toBeGreaterThanOrEqual(base.clips[i].inPoint);
        expect(c.outPoint).toBeLessThanOrEqual(base.clips[i].outPoint);
      });
    }
  });
});
