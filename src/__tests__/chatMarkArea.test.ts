import { describe, expect, it } from "vitest";
import { planMark, applyMark } from "@/lib/chat/areas/markArea";
import type { VideoProject } from "@/lib/models/project";

function project(clips: Record<string, unknown>[]): VideoProject {
  return { id: "p", clips } as unknown as VideoProject;
}

const video = (id: string) => ({
  id,
  assetId: "a-" + id,
  inPoint: 0,
  outPoint: 10,
  duration: 10,
  speed: 1
});

describe("planMark", () => {
  it("returns a change with a box for a bottom watermark", () => {
    const p = project([video("c1")]);
    const r = planMark(p, { type: "remove_watermark", where: "bottom" });
    expect(r !== null && "change" in r).toBe(true);
    if (r !== null && "change" in r) {
      expect(r.change.clipId).toBe("c1");
      expect(r.change.box).toEqual({ x: 0.2, y: 0.86, w: 0.6, h: 0.13 });
      expect(r.change.summary).toBe(
        "Remove the watermark at the bottom (a window opens for you to check the box)"
      );
    }
  });

  it("normalizes Bottom_Right into the summary", () => {
    const p = project([video("c1")]);
    const r = planMark(p, { type: "remove_watermark", where: "Bottom_Right" });
    expect(r !== null && "change" in r).toBe(true);
    if (r !== null && "change" in r) {
      expect(r.change.summary).toBe(
        "Remove the watermark at the bottom right (a window opens for you to check the box)"
      );
    }
  });

  it("returns a null box and a generic summary when no where is given", () => {
    const p = project([video("c1")]);
    const r = planMark(p, { type: "remove_watermark" });
    expect(r !== null && "change" in r).toBe(true);
    if (r !== null && "change" in r) {
      expect(r.change.box).toBeNull();
      expect(r.change.summary).toBe(
        "Remove a watermark (a window opens for you to mark where it is)"
      );
    }
  });

  it("targets the requested piece and mentions it in the summary", () => {
    const p = project([video("c1"), video("c2")]);
    const r = planMark(p, { type: "remove_watermark", where: "top", piece: 2 });
    expect(r !== null && "change" in r).toBe(true);
    if (r !== null && "change" in r) {
      expect(r.change.clipId).toBe("c2");
      expect(r.change.summary).toBe(
        "Remove the watermark at the top on clip 2 (a window opens for you to check the box)"
      );
    }
  });

  it("refuses when the piece does not exist", () => {
    const p = project([video("c1")]);
    const r = planMark(p, { type: "remove_watermark", piece: 9 });
    expect(r !== null && "refused" in r).toBe(true);
    if (r !== null && "refused" in r) {
      expect(r.refused).toBe("No such piece.");
    }
  });

  it("refuses when the only clip is a still and no piece is given", () => {
    const p = project([{ ...video("c1"), still: true }]);
    const r = planMark(p, { type: "remove_watermark" });
    expect(r !== null && "refused" in r).toBe(true);
    if (r !== null && "refused" in r) {
      expect(r.refused).toBe(
        "There is no video here to remove a watermark from."
      );
    }
  });

  it("refuses when the requested piece is a still", () => {
    const p = project([video("c1"), { ...video("c2"), still: true }]);
    const r = planMark(p, { type: "remove_watermark", piece: 2 });
    expect(r !== null && "refused" in r).toBe(true);
    if (r !== null && "refused" in r) {
      expect(r.refused).toBe(
        "That piece is a picture. A watermark can only be removed from a video."
      );
    }
  });

  it("returns null for an unrelated type", () => {
    const p = project([video("c1")]);
    const r = planMark(p, { type: "something_else" });
    expect(r).toBeNull();
  });
});

describe("applyMark", () => {
  it("returns 0", () => {
    expect(applyMark()).toBe(0);
  });
});
