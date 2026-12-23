import { describe, expect, it } from "vitest";
import { planClips, applyClips } from "@/lib/chat/areas/clipsArea";
import { createProject, createClip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";

const makeClip = (id: string, duration: number, extra = {}) => ({ ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }), id, ...extra });
const makeProject = (clips: ReturnType<typeof makeClip>[]) => { const p = createProject({ name: "t" }); p.clips = clips; return p; };

describe("planClips", () => {
  it("returns null for unknown type", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    expect(planClips(p, { type: "unknown" })).toBeNull();
  });

  it("join_fade dissolve with no piece", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "join_fade", kind: "dissolve" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("join_fade");
      if (res.change.type === "join_fade") {
        expect(res.change.clipIds).toEqual(["A", "B"]);
        expect(res.change.summary).toBe("Dissolve between all 3 pieces");
      }
    }
  });

  it("join_fade with piece 3 refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "join_fade", kind: "dissolve", piece: 3 });
    expect(res).toEqual({ refused: "There is no join after piece 3." });
  });

  it("join_fade cut when all already none refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "join_fade", kind: "cut" });
    expect(res).toEqual({ refused: "Those joins are already set that way." });
  });

  it("join_fade with one clip refused", () => {
    const p = makeProject([makeClip("A", 4)]);
    const res = planClips(p, { type: "join_fade", kind: "dissolve" });
    expect(res).toEqual({ refused: "There is only one piece, so there is no join." });
  });

  it("join_fade short piece refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 0.5), makeClip("C", 5)]);
    const res = planClips(p, { type: "join_fade", kind: "fade", piece: 1 });
    expect(res).toEqual({ refused: "Those pieces are too short to fade." });
  });

  it("split_piece at 0:02.0", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "split_piece", at: "0:02.0" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("split_piece");
      if (res.change.type === "split_piece") {
        expect(res.change.at).toBe(2);
      }
    }
  });

  it("split_piece at 0:04.1 refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "split_piece", at: "0:04.1" });
    expect(res).toEqual({ refused: "There is already a join there." });
  });

  it("speed 1.5 on piece 2", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "speed", speed: 1.5, piece: 2 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("speed");
      if (res.change.type === "speed") {
        expect(res.change.summary).toBe("Piece 2 at 1.5× speed");
      }
    }
  });

  it("speed 3 refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "speed", speed: 3 });
    expect(res).toEqual({ refused: "Speed can be from 0.5 to 2 times." });
  });

  it("speed 1 on all when all are 1 refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "speed", speed: 1 });
    expect(res).toEqual({ refused: "That is already the speed." });
  });

  it("duplicate_piece 2", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "duplicate_piece", piece: 2 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("duplicate_piece");
      if (res.change.type === "duplicate_piece") {
        expect(res.change.summary).toBe("Piece 2 again, right after it");
      }
    }
  });
});

describe("applyClips", () => {
  it("join_fade dissolve applies and shortens video", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "join_fade", kind: "dissolve" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      applyClips(p, res.change);
      const a = p.clips.find((c) => c.id === "A");
      const b = p.clips.find((c) => c.id === "B");
      expect(a?.transition).toEqual({ type: "fade", duration: 0.5 });
      expect(b?.transition).toEqual({ type: "fade", duration: 0.5 });
      const layouts = layoutClips(p.clips);
      expect(layouts[layouts.length - 1].end).toBe(11);
    }
  });

  it("split_piece applies and makes 4 clips", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "split_piece", at: "0:02.0" });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      applyClips(p, res.change);
      expect(p.clips.length).toBe(4);
    }
  });

  it("speed 1.5 on piece 2 applies and ripples cues", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    p.cues = [{ id: "q", start: 8, end: 9, text: "hi" }];
    const res = planClips(p, { type: "speed", speed: 1.5, piece: 2 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      applyClips(p, res.change);
      const b = p.clips.find((c) => c.id === "B");
      expect(b?.speed).toBe(1.5);
      expect(p.cues[0].start).toBe(7);
    }
  });

  it("duplicate_piece 2 applies and makes 4 clips", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3), makeClip("C", 5)]);
    const res = planClips(p, { type: "duplicate_piece", piece: 2 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      applyClips(p, res.change);
      expect(p.clips.length).toBe(4);
    }
  });

  it("extend_piece start 2 gives inPoint 3", () => {
    const p = makeProject([makeClip("A", 20, { inPoint: 5, outPoint: 10, speed: 1 })]);
    const res = planClips(p, { type: "extend_piece", piece: 1, start: 2, end: 0 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("extend_piece");
      if (res.change.type === "extend_piece") {
        expect(res.change.start).toBe(2);
        expect(res.change.end).toBe(0);
        applyClips(p, res.change);
        const clip = p.clips.find((c) => c.id === "A");
        expect(clip?.inPoint).toBe(3);
      }
    }
  });

  it("extend_piece asking 9 at start gives 5 and all-there-is summary", () => {
    const p = makeProject([makeClip("A", 20, { inPoint: 5, outPoint: 10, speed: 1 })]);
    const res = planClips(p, { type: "extend_piece", piece: 1, start: 9, end: 0 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("extend_piece");
      if (res.change.type === "extend_piece") {
        expect(res.change.start).toBe(5);
        expect(res.change.summary).toContain("(that is all there is)");
        applyClips(p, res.change);
        const clip = p.clips.find((c) => c.id === "A");
        expect(clip?.inPoint).toBe(0);
      }
    }
  });

  it("extend_piece at speed 2 video seconds are half source seconds", () => {
    const p = makeProject([makeClip("A", 20, { inPoint: 5, outPoint: 10, speed: 2 })]);
    const res = planClips(p, { type: "extend_piece", piece: 1, start: 2, end: 0 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      expect(res.change.type).toBe("extend_piece");
      if (res.change.type === "extend_piece") {
        expect(res.change.start).toBe(2);
        applyClips(p, res.change);
        const clip = p.clips.find((c) => c.id === "A");
        expect(clip?.inPoint).toBe(1);
      }
    }
  });

  it("extend_piece nothing left refused", () => {
    const p = makeProject([makeClip("A", 20, { inPoint: 0, outPoint: 20, speed: 1 })]);
    const res = planClips(p, { type: "extend_piece", piece: 1, start: 1, end: 1 });
    expect(res).toEqual({ refused: "There is no more of that video to show there." });
  });

  it("extend_piece bad piece number refused", () => {
    const p = makeProject([makeClip("A", 4), makeClip("B", 3)]);
    const res = planClips(p, { type: "extend_piece", piece: 5, start: 1, end: 0 });
    expect(res).toEqual({ refused: "No such piece." });
  });

  it("extend_piece still clip refused", () => {
    const p = makeProject([makeClip("A", 4, { still: true, inPoint: 0, outPoint: 4, speed: 1 })]);
    const res = planClips(p, { type: "extend_piece", piece: 1, start: 1, end: 0 });
    expect(res).toEqual({ refused: "That piece is a picture. Change how long it stays on screen instead." });
  });

  it("extend_piece caption in later clip moves later by added length", () => {
    const p = makeProject([
      makeClip("A", 20, { inPoint: 5, outPoint: 10, speed: 1 }),
      makeClip("B", 10, { inPoint: 0, outPoint: 10, speed: 1 }),
    ]);
    p.cues = [{ id: "q", start: 6, end: 7, text: "hi" }];
    const res = planClips(p, { type: "extend_piece", piece: 1, start: 2, end: 0 });
    expect(res).not.toBeNull();
    if (res && "change" in res) {
      applyClips(p, res.change);
      expect(p.cues[0].start).toBe(8);
    }
  });
});
