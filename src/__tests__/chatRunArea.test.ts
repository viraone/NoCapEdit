import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planRun, applyRun } from "@/lib/chat/areas/runArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1920, height: 1080, hasAudio: true }), id: "A" }];
  return p;
};

describe("runArea", () => {
  it("returns null for unknown type", () => {
    const p = makeProject();
    const r = planRun(p, { type: "unknown" });
    expect(r).toBeNull();
  });

  it("plans run_tool for reels", () => {
    const p = makeProject();
    const r = planRun(p, { type: "run_tool", what: "Reels" });
    expect(r).toEqual({ change: { type: "run_tool", summary: "Make reels from this video", what: "reels" } });
  });

  it("maps laughs to moments", () => {
    const p = makeProject();
    const r = planRun(p, { type: "run_tool", what: "laughs" });
    expect(r).toEqual({ change: { type: "run_tool", summary: "Find the best moments for the recap", what: "moments" } });
  });

  it("plans trailer", () => {
    const p = makeProject();
    const r = planRun(p, { type: "run_tool", what: "trailer" });
    expect(r).toEqual({ change: { type: "run_tool", summary: "Make the recap trailer", what: "trailer" } });
  });

  it("maps hook report to report", () => {
    const p = makeProject();
    const r = planRun(p, { type: "run_tool", what: "hook report" });
    expect(r).toEqual({ change: { type: "run_tool", summary: "Run the Hook Report", what: "report" } });
  });

  it("refuses unknown what", () => {
    const p = makeProject();
    const r = planRun(p, { type: "run_tool", what: "dishwasher" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("refuses run_tool when no clips", () => {
    const p = makeProject();
    p.clips = [];
    const r = planRun(p, { type: "run_tool", what: "reels" });
    expect(r).toEqual({ refused: "There is no video yet." });
  });

  it("plans stop_jobs", () => {
    const p = makeProject();
    const r = planRun(p, { type: "stop_jobs" });
    expect(r).toEqual({ change: { type: "stop_jobs", summary: "Stop what is running" } });
  });

  it("applyRun returns false", () => {
    const p = makeProject();
    const result = applyRun(p, { type: "stop_jobs", summary: "Stop what is running" });
    expect(result).toBe(false);
  });
});
