import { describe, it, expect } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject } from "@/lib/models/project";
import { projectDuration } from "@/lib/models/timeline";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { draftOfPlan } from "@/lib/chat/planDraft";

function makeProject(): VideoProject {
  const p = createProject({ name: "test", formatId: "widescreen" });
  const clip = createClip({
    assetId: "a",
    name: "clip1",
    duration: 10,
    width: 1920,
    height: 1080,
    hasAudio: true,
  });
  p.clips = [{ ...clip, id: "c1", inPoint: 0, outPoint: 10 }];
  p.cues = [];
  return p;
}

describe("draftOfPlan", () => {
  it("does not change the project passed in", () => {
    const project = makeProject();
    const before = structuredClone(project);
    const raw = [{ type: "cut_time", from: "0:02", to: "0:03" }];
    const plan = planWholeEdit(project, raw);
    draftOfPlan(project, plan.steps);
    expect(project).toEqual(before);
  });

  it("one cut by time makes the draft shorter and shown is 1", () => {
    const project = makeProject();
    const raw = [{ type: "cut_time", from: "0:02", to: "0:03" }];
    const plan = planWholeEdit(project, raw);
    const result = draftOfPlan(project, plan.steps);
    expect(result.shown).toBe(1);
    expect(result.left).toEqual([]);
    const dur = projectDuration(result.draft.clips, result.draft.uppers);
    expect(dur).toBeCloseTo(9, 2);
  });

  it("two cuts by time on the original clock leave 8s", () => {
    const project = makeProject();
    const raw = [
      { type: "cut_time", from: "0:02", to: "0:03" },
      { type: "cut_time", from: "0:06", to: "0:07" },
    ];
    const plan = planWholeEdit(project, raw);
    const result = draftOfPlan(project, plan.steps);
    expect(result.shown).toBe(2);
    expect(result.left).toEqual([]);
    const dur = projectDuration(result.draft.clips, result.draft.uppers);
    expect(dur).toBeCloseTo(8, 2);
  });

  it("empty step list gives shown 0, left [] and draft equal to project", () => {
    const project = makeProject();
    const result = draftOfPlan(project, []);
    expect(result.shown).toBe(0);
    expect(result.left).toEqual([]);
    expect(result.draft).toEqual(project);
  });

  it("make_captions and export_video land in left and do not change the draft", () => {
    const project = makeProject();
    const before = structuredClone(project);
    const raw = [
      { type: "make_captions" },
      { type: "export_video" },
    ];
    const plan = planWholeEdit(project, raw);
    const result = draftOfPlan(project, plan.steps);
    expect(result.shown).toBe(0);
    expect(result.left.length).toBeGreaterThanOrEqual(1);
    expect(result.left[0]).toContain(plan.steps[0].summary);
    expect(result.draft).toEqual(before);
  });
});
