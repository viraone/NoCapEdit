import { describe, expect, it } from "vitest";
import { moveUpperToMain, trimUpper, pieceAfter, fadeIntoUpper } from "@/lib/edit/upperEdit";
import { createClip, createProject } from "@/lib/models/project";

const clip = (id: string, from: number, to: number) => ({
  ...createClip({ assetId: "a", name: id, duration: 60, width: 1920, height: 1080, hasAudio: true }),
  id,
  inPoint: from,
  outPoint: to,
});
/** Two top-track pieces: A plays 2 to 6 s, B plays 7 to 9 s. */
const uppers = () => [
  { clip: clip("A", 10, 14), start: 2 },
  { clip: clip("B", 0, 2), start: 7 },
];

describe("top track pieces", () => {
  it("trimming the left edge keeps the right end where it is", () => {
    const [a] = trimUpper(uppers(), "A", "l", 11);
    expect([a.clip.inPoint, a.start]).toEqual([11, 3]);
  });

  it("never grows over a neighbour or past the start", () => {
    expect(trimUpper(uppers(), "A", "r", 30)[0].clip.outPoint).toBe(15);
    expect(trimUpper(uppers(), "A", "l", 0)[0].start).toBe(0);
    const b = trimUpper(uppers(), "B", "l", -5)[1];
    expect(b.start).toBeGreaterThanOrEqual(6);
  });

  it("moves to the bottom track in time order, keeping a muted piece quiet", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("M", 0, 5)];
    p.uppers = [{ clip: clip("logo", 0, 2), start: 5, muted: true }];
    moveUpperToMain(p, "logo");
    expect(p.clips.map((c) => c.id)).toEqual(["M", "logo"]);
    expect(p.clips[1].volume).toBe(0);
    expect(p.uppers).toEqual([]);
  });

  it("fadeIntoUpper moves the piece after the last clip and sets transition", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("M", 0, 5)];
    p.uppers = [{ clip: clip("logo", 0, 2), start: 5 }];
    const result = fadeIntoUpper(p, "M", "fade");
    expect(result).toBe(true);
    expect(p.clips.map((c) => c.id)).toEqual(["M", "logo"]);
    expect(p.clips[0].transition?.type).toBe("fade");
    expect(p.uppers).toEqual([]);
  });

  it("pieceAfter returns null for a piece starting before the threshold", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("M", 0, 5)];
    p.uppers = [{ clip: clip("logo", 0, 2), start: 2 }];
    expect(pieceAfter(p, "M")).toBeNull();
    expect(fadeIntoUpper(p, "M", "fade")).toBe(false);
    expect(p.clips.map((c) => c.id)).toEqual(["M"]);
    expect(p.uppers.length).toBe(1);
  });

  it("pieceAfter returns null if clipId is not the last clip", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("M", 0, 5), clip("N", 0, 5)];
    p.uppers = [{ clip: clip("logo", 0, 2), start: 10 }];
    expect(pieceAfter(p, "M")).toBeNull();
  });
});
