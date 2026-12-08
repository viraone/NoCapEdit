import { describe, it, expect } from "vitest";
import { planChanges } from "@/lib/chat/planChanges";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";

function makeClip(name: string, inPoint: number, outPoint: number, speed = 1): Clip {
  const c = createClip({
    assetId: `asset-${name}`,
    name,
    duration: outPoint,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
  c.inPoint = inPoint;
  c.outPoint = outPoint;
  c.speed = speed;
  return c;
}

function makeProject(overrides: Partial<VideoProject> = {}): VideoProject {
  const clips = [makeClip("moment-1", 0, 90)];
  const cues: CaptionCue[] = [];
  return createProject({
    clips,
    cues,
    overlays: [],
    music: null,
    ...overrides,
  });
}

describe("planChanges with laughs", () => {
  it("refuses open_with_laugh when laughs are null", () => {
    const p = makeProject();
    const raw = [
      { type: "fit_length", seconds: 45 },
      { type: "open_with_laugh" },
    ];
    const plan = planChanges(p, raw, { laughs: null });
    
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("fit_length");
    expect(plan.changes[0].summary).not.toContain("opening laugh");
    
    const ranges = (plan.changes[0] as { ranges: { from: number; to: number }[] }).ranges;
    const totalCut = ranges.reduce((sum, r) => sum + (r.to - r.from), 0);
    expect(totalCut).toBeCloseTo(45);
    
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("not listened for laughs");
  });

  it("refuses open_with_laugh when laugh is already at the start", () => {
    const p = makeProject();
    const laughs = [{ start: 0, end: 3, score: 10 }];
    const raw = [
      { type: "fit_length", seconds: 20 },
      { type: "open_with_laugh" },
    ];
    const plan = planChanges(p, raw, { laughs });
    
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("fit_length");
    expect(plan.changes[0].summary).not.toContain("opening laugh");
    
    const ranges = (plan.changes[0] as { ranges: { from: number; to: number }[] }).ranges;
    const totalCut = ranges.reduce((sum, r) => sum + (r.to - r.from), 0);
    expect(totalCut).toBeCloseTo(70);
    
    expect(plan.refused).toHaveLength(1);
    expect(plan.refused[0]).toContain("already at the start");
  });

  it("accepts open_with_laugh when laugh is not at the start", () => {
    const p = makeProject();
    const laughs = [{ start: 50, end: 53, score: 10 }];
    const raw = [
      { type: "fit_length", seconds: 20 },
      { type: "open_with_laugh" },
    ];
    const plan = planChanges(p, raw, { laughs });
    
    expect(plan.changes).toHaveLength(2);
    expect(plan.changes.map(c => c.type)).toContain("fit_length");
    expect(plan.changes.map(c => c.type)).toContain("open_with_laugh");
    
    const fitChange = plan.changes.find(c => c.type === "fit_length");
    expect(fitChange).toBeDefined();
    expect(fitChange!.summary).toContain("plus the opening laugh");
    
    expect(plan.refused).toHaveLength(0);
  });

  it("does not carry over promise length refusal when fit_length is present without open_with_laugh", () => {
    const p = makeProject({
      cues: [{ id: "c1", start: 40, end: 46, text: "mom to a fourteen year old boy" }],
    });
    const raw = [
      { type: "fit_length", seconds: 10 },
      { type: "open_with_laugh" },
    ];
    const plan = planChanges(p, raw, { laughs: null, promise: "mom to a fourteen year old boy" });
    
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("fit_length");
    
    expect(plan.refused.every((r) => !r.includes("alone is longer"))).toBe(true);
  });
});
