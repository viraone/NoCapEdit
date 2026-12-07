import { describe, expect, it } from "vitest";
import { planExtra } from "@/lib/chat/planExtra";
import { planChanges } from "@/lib/chat/planChanges";
import type { LaughSpan, Line } from "@/lib/chat/reelRanges";
import type { VideoProject } from "@/lib/models/project";

interface Ctx {
  total: number;
  laughs: LaughSpan[] | null;
  cues: Line[];
  must: Line | null;
  sizeScale: number;
  reserve: number;
}

describe("planExtra", () => {
  const baseCtx: Ctx = { total: 100, laughs: null, cues: [], must: null, sizeScale: 1, reserve: 0 };

  it("keep_laughs returns refused when no laughs", () => {
    const res = planExtra({ type: "keep_laughs" }, { ...baseCtx, laughs: [] });
    expect(res).toEqual({ refused: "I did not hear any laughs in this video." });
  });

  it("keep_laughs returns change", () => {
    const laughs: LaughSpan[] = [{ start: 10, end: 12, score: 5 }];
    const res = planExtra({ type: "keep_laughs", count: 1 }, { ...baseCtx, laughs });
    expect(res).toHaveProperty("change");
    if (res && "change" in res) expect(res.change.type).toBe("keep_laughs");
  });

  it("fit_length returns refused if too short", () => {
    const res = planExtra({ type: "fit_length", seconds: 200 }, baseCtx);
    expect(res).toEqual({ refused: "A length must be between 5 and 180 seconds." });
  });

  it("fit_length returns change", () => {
    const res = planExtra({ type: "fit_length", seconds: 50 }, baseCtx);
    expect(res).toHaveProperty("change");
    if (res && "change" in res) expect(res.change.type).toBe("fit_length");
  });

  it("open_with_laugh returns refused if no laughs", () => {
    const res = planExtra({ type: "open_with_laugh" }, { ...baseCtx, laughs: [] });
    expect(res).toEqual({ refused: "I did not hear any laughs in this video." });
  });

  it("open_with_laugh returns change", () => {
    const laughs: LaughSpan[] = [{ start: 20, end: 22, score: 5 }];
    const res = planExtra({ type: "open_with_laugh" }, { ...baseCtx, laughs });
    expect(res).toHaveProperty("change");
    if (res && "change" in res) expect(res.change.type).toBe("open_with_laugh");
  });

  it("zoom_laugh returns change with at", () => {
    const res = planExtra({ type: "zoom_laugh", at: 50 }, baseCtx);
    expect(res).toHaveProperty("change");
    if (res && "change" in res) expect(res.change.type).toBe("zoom_laugh");
  });

  it("zoom_laugh returns refused if no laughs and no at", () => {
    const res = planExtra({ type: "zoom_laugh" }, { ...baseCtx, laughs: [] });
    expect(res).toEqual({ refused: "I did not hear any laughs in this video." });
  });

  it("caption_size returns refused if invalid", () => {
    const res = planExtra({ type: "caption_size", size: "huge" }, baseCtx);
    expect(res).toEqual({ refused: "Caption size must be big, normal or small." });
  });

  it("caption_size returns change", () => {
    const res = planExtra({ type: "caption_size", size: "big" }, baseCtx);
    expect(res).toHaveProperty("change");
    if (res && "change" in res) expect(res.change.type).toBe("caption_size");
  });
});

describe("planChanges with extra types", () => {
  const mockProject: VideoProject = {
    clips: [
      { id: "c1", name: "Clip 1", inPoint: 0, outPoint: 10, speed: 1, transition: { type: "none", duration: 0 } },
      { id: "c2", name: "Clip 2", inPoint: 10, outPoint: 20, speed: 1, transition: { type: "none", duration: 0 } },
      { id: "c3", name: "Clip 3", inPoint: 20, outPoint: 30, speed: 1, transition: { type: "none", duration: 0 } },
    ],
    overlays: [],
    cues: [],
    music: null,
    subtitleStyle: { sizeScale: 1 },
  } as unknown as VideoProject;

  it("does not accept both fit_length and remove_piece", () => {
    const res = planChanges(mockProject, [
      { type: "fit_length", seconds: 5 },
      { type: "remove_piece", piece: 2 },
    ]);
    expect(res.changes.length).toBe(1);
    expect(res.changes[0].type).toBe("fit_length");
    expect(res.refused.some((r) => r.includes("Piece changes wait"))).toBe(true);
  });

  it("accepts only keep_laughs when followed by fit_length", () => {
    const laughs: LaughSpan[] = [{ start: 5, end: 7, score: 5 }];
    const res = planChanges(mockProject, [
      { type: "keep_laughs" },
      { type: "fit_length", seconds: 5 },
    ], { laughs });
    expect(res.changes.length).toBe(1);
    expect(res.changes[0].type).toBe("keep_laughs");
    expect(res.refused.some((r) => r.includes("not both at once"))).toBe(true);
  });

  it("accepts caption_size big", () => {
    const res = planChanges(mockProject, [
      { type: "caption_size", size: "big" },
    ]);
    expect(res.changes.length).toBe(1);
    expect(res.changes[0].type).toBe("caption_size");
  });
});
