import { describe, it, expect } from "vitest";
import { posterPlan } from "@/lib/reels/posterPlan";
import type { VideoProject } from "@/lib/models/project";

const makeClip = (overrides: Record<string, unknown> = {}) => ({
  id: "clip-1",
  assetId: "asset-1",
  inPoint: 0,
  outPoint: 10,
  speed: 1,
  zoom: 1,
  pan: { x: 0, y: 0 },
  reframe: null,
  ...overrides,
});

const makeProject = (overrides: Record<string, unknown> = {}) => ({
  id: "proj-1",
  updatedAt: 1000,
  formatId: "ig-reels",
  clips: [makeClip()],
  ...overrides,
} as unknown as VideoProject);

describe("posterPlan", () => {
  it("returns null when there are no clips", () => {
    const p = makeProject({ clips: [] });
    expect(posterPlan(p)).toBeNull();
  });

  it("calculates time correctly for a long clip", () => {
    const p = makeProject({
      clips: [makeClip({ inPoint: 5, outPoint: 15 })], // duration 10
    });
    const plan = posterPlan(p);
    expect(plan).not.toBeNull();
    // time = 5 + min(1, 10/2) = 5 + 1 = 6
    expect(plan!.time).toBe(6);
  });

  it("calculates time correctly for a very short clip", () => {
    const p = makeProject({
      clips: [makeClip({ inPoint: 2, outPoint: 2.5 })], // duration 0.5
    });
    const plan = posterPlan(p);
    expect(plan).not.toBeNull();
    // time = 2 + min(1, 0.5/2) = 2 + 0.25 = 2.25
    expect(plan!.time).toBe(2.25);
  });

  it("uses correct frame dimensions for ig-reels", () => {
    const p = makeProject({ formatId: "ig-reels" });
    const plan = posterPlan(p);
    expect(plan).not.toBeNull();
    expect(plan!.frame).toEqual({ width: 540, height: 960 });
  });

  it("key changes when updatedAt changes", () => {
    const p1 = makeProject({ updatedAt: 1000 });
    const p2 = makeProject({ updatedAt: 2000 });
    const plan1 = posterPlan(p1);
    const plan2 = posterPlan(p2);
    expect(plan1!.key).not.toBe(plan2!.key);
    expect(plan1!.key).toBe("proj-1:1000");
    expect(plan2!.key).toBe("proj-1:2000");
  });

  it("keeps clip pan when reframe is null", () => {
    const p = makeProject({
      clips: [makeClip({ pan: { x: 0.5, y: -0.5 }, reframe: null })],
    });
    const plan = posterPlan(p);
    expect(plan).not.toBeNull();
    expect(plan!.pan).toEqual({ x: 0.5, y: -0.5 });
  });
});
