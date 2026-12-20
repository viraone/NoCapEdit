import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planFrame, applyFrame, type FrameChange } from "@/lib/chat/areas/frameArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeClip = (id: string) => ({ ...createClip({ assetId: "a", name: id, duration: 10, width: 1920, height: 1080, hasAudio: true }), id });
const makeProject = () => { const p = createProject({ name: "t" }); p.clips = [makeClip("A"), makeClip("B")]; p.formatId = "vertical"; return p; };
const changeOf = (r: ReturnType<typeof planFrame>): FrameChange => { if (!r || !("change" in r)) throw new Error("no change planned"); return r.change; };

describe("frameArea", () => {
  it("returns null for unknown type", () => {
    const p = makeProject();
    expect(planFrame(p, { type: "banana" })).toBeNull();
  });

  it("plans zoom on a single piece", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 1.5, piece: 2 });
    expect(changeOf(r).summary).toBe("Zoom 1.5× on piece 2");
  });

  it("applies zoom only to the targeted piece", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 1.5, piece: 2 });
    applyFrame(p, changeOf(r));
    expect(p.clips[1].zoom).toBe(1.5);
    expect(p.clips[0].zoom).toBe(1);
  });

  it("applies zoom to all clips when no piece", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 2 });
    applyFrame(p, changeOf(r));
    expect(p.clips[0].zoom).toBe(2);
    expect(p.clips[1].zoom).toBe(2);
  });

  it("refuses zoom out of range", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 9 });
    expect(r).toEqual({ refused: "Zoom can be from 1 to 4 times." });
  });

  it("pans left when toward is left", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 2, toward: "left" });
    applyFrame(p, changeOf(r));
    expect(p.clips[0].pan.x).toBeGreaterThan(0);
  });

  it("centers pan when toward is center", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 2, toward: "center" });
    applyFrame(p, changeOf(r));
    expect(p.clips[0].pan).toEqual({ x: 0, y: 0 });
  });

  it("refuses unknown toward", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "zoom_piece", zoom: 2, toward: "sideways" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("fits whole picture on a single piece", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "frame_fit", mode: "whole", piece: 1 });
    applyFrame(p, changeOf(r));
    expect(p.clips[0].zoom).toBeLessThan(1);
    expect(p.clips[1].zoom).toBe(1);
  });

  it("fills the frame on all clips", () => {
    const p = makeProject();
    p.clips[0].zoom = 2;
    const r = planFrame(p, { type: "frame_fit", mode: "fill" });
    applyFrame(p, changeOf(r));
    expect(p.clips[0].zoom).toBe(1);
  });

  it("changes the format to square", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "format", shape: "square" });
    applyFrame(p, changeOf(r));
    expect(p.formatId).toBe("square");
  });

  it("refuses a format the video already has", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "format", shape: "9:16" });
    expect(r).toEqual({ refused: "The video already has that shape." });
  });

  it("refuses an unknown shape", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "format", shape: "hexagon" });
    expect(r).toEqual({ refused: "There is no shape called that." });
  });

  it("plans follow_person and returns false on apply", () => {
    const p = makeProject();
    const r = planFrame(p, { type: "follow_person", piece: 1 });
    expect(changeOf(r).summary).toBe("Keep the person in the picture on piece 1");
    expect(applyFrame(p, changeOf(r))).toBe(false);
  });
});
