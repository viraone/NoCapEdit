import { describe, it, expect, vi } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { meanAbsDiff, sourceProbe, capLead, isJump } from "@/lib/coach/pictureProbe";

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("meanAbsDiff", () => {
  it("returns 0 for identical arrays", () => {
    const a = new Uint8Array([10, 20, 30]);
    const b = new Uint8Array([10, 20, 30]);
    expect(meanAbsDiff(a, b)).toBe(0);
  });

  it("returns 1 for all 0 vs all 255", () => {
    const a = new Uint8Array([0, 0, 0]);
    const b = new Uint8Array([255, 255, 255]);
    expect(meanAbsDiff(a, b)).toBe(1);
  });

  it("returns 1 for different lengths", () => {
    const a = new Uint8Array([10, 20]);
    const b = new Uint8Array([10, 20, 30]);
    expect(meanAbsDiff(a, b)).toBe(1);
  });

  it("calculates known half difference", () => {
    const c = new Uint8Array([0, 0]);
    const d = new Uint8Array([128, 128]);
    const diff = meanAbsDiff(c, d);
    expect(diff).toBeCloseTo(128 / 255, 5);
  });
});

describe("sourceProbe", () => {
  it("returns null for unknown id", () => {
    const p = createProject();
    p.clips = [clip("A", 10)];
    expect(sourceProbe(p, "B", 5)).toBeNull();
  });

  it("returns a single clip with correct in/out points", () => {
    const p = createProject();
    p.clips = [clip("A", 10, { inPoint: 2, outPoint: 8 })];
    const probe = sourceProbe(p, "A", 5);
    expect(probe).not.toBeNull();
    expect(probe!.clips.length).toBe(1);
    expect(probe!.clips[0].id).toBe("A");
    expect(probe!.clips[0].inPoint).toBe(5);
    expect(probe!.clips[0].outPoint).toBe(5.5);
    expect(probe!.clips[0].speed).toBe(1);
    expect(probe!.clips[0].transition.type).toBe("none");
    expect(probe!.cues).toEqual([]);
    expect(probe!.overlays).toEqual([]);
    expect(probe!.voiceovers).toEqual([]);
    expect(probe!.music).toBeNull();
  });

  it("does not mutate the input project", () => {
    const p = createProject();
    p.clips = [clip("A", 10)];
    const originalIn = p.clips[0].inPoint;
    sourceProbe(p, "A", 5);
    expect(p.clips[0].inPoint).toBe(originalIn);
  });

  it("clamps near the clip end", () => {
    const p = createProject();
    p.clips = [clip("A", 10)];
    const probe = sourceProbe(p, "A", 9.8);
    expect(probe!.clips[0].inPoint).toBe(9.5);
    expect(probe!.clips[0].outPoint).toBe(10);
  });

  it("handles short clips (duration <= 0.5)", () => {
    const p = createProject();
    p.clips = [clip("A", 0.4)];
    const probe = sourceProbe(p, "A", 0.2);
    expect(probe!.clips[0].inPoint).toBe(0);
    expect(probe!.clips[0].outPoint).toBe(0.4);
  });
});

describe("capLead", () => {
  it("returns largest d when always similar", async () => {
    const similar = vi.fn().mockResolvedValue(true);
    const res = await capLead(0.2, similar);
    expect(res).toBe(0.2);
    expect(similar).toHaveBeenCalledWith(0.2);
  });

  it("returns 0.1 when similar only for d <= 0.1", async () => {
    const similar = vi.fn(async (d: number) => d <= 0.1);
    const res = await capLead(0.2, similar);
    expect(res).toBe(0.1);
    expect(similar).toHaveBeenCalledWith(0.2);
    expect(similar).toHaveBeenCalledWith(0.18);
    expect(similar).toHaveBeenCalledWith(0.16);
    expect(similar).toHaveBeenCalledWith(0.14);
    expect(similar).toHaveBeenCalledWith(0.12);
    expect(similar).toHaveBeenCalledWith(0.1);
  });

  it("returns 0 when never similar", async () => {
    const similar = vi.fn().mockResolvedValue(false);
    const res = await capLead(0.2, similar);
    expect(res).toBe(0);
  });

  it("checks descending order for early 0.03 step 0.02", async () => {
    const calls: number[] = [];
    const similar = vi.fn(async (d: number) => {
      calls.push(d);
      return false;
    });
    await capLead(0.03, similar, 0.02);
    expect(calls).toEqual([0.02]);
  });
});

describe("isJump", () => {
  it("returns true for moderate diff and large gap", () => {
    expect(isJump(0.18, 5)).toBe(true);
  });

  it("returns false for diff below JUMP_MIN", () => {
    expect(isJump(0.10, 5)).toBe(false);
  });

  it("returns false for diff above JUMP_MAX (deliberate cut)", () => {
    expect(isJump(0.30, 5)).toBe(false);
  });

  it("returns false for tiny gap (tightening cut)", () => {
    expect(isJump(0.2, 0.05)).toBe(false);
  });

  it("returns true at JUMP_MIN boundary", () => {
    expect(isJump(0.15, 2)).toBe(true);
  });

  it("returns true at JUMP_MAX boundary", () => {
    expect(isJump(0.26, 2)).toBe(true);
  });
});
