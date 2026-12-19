import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { upperLength } from "@/lib/models/upper";
import { applyRemovals } from "@/lib/edit/magicCut";

const clip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [clip("A", 12)];
  return p;
};

const makeUpper = (start: number, length: number) => {
  const c = clip("U", 100);
  c.inPoint = 0;
  c.outPoint = length;
  c.speed = 1;
  return { clip: c, start };
};

describe("broll follows cuts", () => {
  it("B-roll 3 s long at 6, cut 2..4 -> start 4, length 3", () => {
    const p = makeProject();
    p.uppers = [makeUpper(6, 3)];
    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);
    expect(p.uppers![0].start).toBeCloseTo(4);
    expect(upperLength(p.uppers![0].clip)).toBeCloseTo(3);
  });

  it("B-roll 3 s long at 3, cut 2..4 -> start 2, length 2", () => {
    const p = makeProject();
    p.uppers = [makeUpper(3, 3)];
    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);
    expect(p.uppers![0].start).toBeCloseTo(2);
    expect(upperLength(p.uppers![0].clip)).toBeCloseTo(2);
  });

  it("B-roll 3 s long at 1, cut 2..4 -> start 1, length 1", () => {
    const p = makeProject();
    p.uppers = [makeUpper(1, 3)];
    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);
    expect(p.uppers![0].start).toBeCloseTo(1);
    expect(upperLength(p.uppers![0].clip)).toBeCloseTo(1);
  });

  it("B-roll 1 s long at 2.5, cut 2..4 -> dropped", () => {
    const p = makeProject();
    p.uppers = [makeUpper(2.5, 1)];
    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);
    expect(p.uppers!.length).toBe(0);
  });

  it("B-roll 1 s long at 0.5, cut 4..6 -> unchanged", () => {
    const p = makeProject();
    p.uppers = [makeUpper(0.5, 1)];
    applyRemovals(p, [{ start: 4, end: 6, kind: "custom" }]);
    expect(p.uppers![0].start).toBeCloseTo(0.5);
    expect(upperLength(p.uppers![0].clip)).toBeCloseTo(1);
  });

  it("music2 startAt 8, cut 2..4 -> 6", () => {
    const p = makeProject();
    p.music2 = {
      assetId: "m",
      name: "m",
      duration: 10,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      startOffset: 0,
      loop: false,
      startAt: 8,
    };
    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);
    expect(p.music2!.startAt).toBeCloseTo(6);
  });

  it("music2 startAt 3, cut 0..4 -> startAt undefined, music2 still there", () => {
    const p = makeProject();
    p.music2 = {
      assetId: "m",
      name: "m",
      duration: 10,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      startOffset: 0,
      loop: false,
      startAt: 3,
    };
    applyRemovals(p, [{ start: 0, end: 4, kind: "custom" }]);
    expect(p.music2).toBeDefined();
    expect(p.music2!.startAt).toBeUndefined();
  });

  it("a project without uppers has no uppers key afterwards", () => {
    const p = makeProject();
    applyRemovals(p, [{ start: 2, end: 4, kind: "custom" }]);
    expect("uppers" in p).toBe(false);
  });
});
