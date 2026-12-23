import { describe, it, expect } from "vitest";
import { settleMends } from "@/lib/chat/mendSettle";
import type { PlanStep } from "@/lib/chat/wholeEdit";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { createProject, createClip } from "@/lib/models/project";

const typeOf = (s: PlanStep): string => (s.kind === "change" ? s.change.type : s.kind);
const changeOf = (s: PlanStep) =>
  (s as Extract<PlanStep, { kind: "change" }>).change as unknown as Record<string, unknown>;
const step = (change: Record<string, unknown>): PlanStep => ({
  kind: "change",
  summary: String(change.summary ?? ""),
  change: change as unknown as PlannedChange,
  raw: {},
});

describe("settleMends", () => {
  it("returns the same array when no finish_sentence", () => {
    const p = createProject({ name: "t" });
    const steps: PlanStep[] = [step({ type: "frame_fit", summary: "f", clipIds: [], mode: "whole" })];
    expect(settleMends(p, steps)).toBe(steps);
  });

  it("drops delete_caption overlapping a cut, reorders, and sets spell", () => {
    const p = createProject({ name: "t" });
    p.cues = [
      { id: "c1", start: 12.53, end: 13.79, text: "dollars. We will now" },
      { id: "c2", start: 30, end: 31, text: "later" },
    ];
    const finishA = step({ type: "finish_sentence", summary: "a", targets: [] });
    const finishB = step({ type: "finish_sentence", summary: "b", targets: [] });
    const steps: PlanStep[] = [
      step({ type: "frame_fit", summary: "f", clipIds: [], mode: "whole" }),
      finishA,
      step({ type: "cut_words", summary: "c", ranges: [{ from: 7.29, to: 12.59 }] }),
      finishB,
      step({ type: "fix_caption", summary: "x", cueId: "c2", from: "purified air filter", to: "Purrified Air filter" }),
      step({ type: "delete_caption", summary: "d", cueIds: ["c1"] }),
    ];
    const result = settleMends(p, steps);
    expect(result.map(typeOf)).toEqual([
      "frame_fit",
      "cut_words",
      "fix_caption",
      "finish_sentence",
      "finish_sentence",
    ]);
    const finishes = result.filter((s) => typeOf(s) === "finish_sentence");
    expect(finishes.map((s) => s.summary)).toEqual(["a", "b"]);
    for (const f of finishes) {
      expect(changeOf(f).spell).toEqual([{ from: "purified", to: "Purrified" }]);
    }
    expect(changeOf(finishA).spell).toBeUndefined();
    expect(changeOf(finishB).spell).toBeUndefined();
  });

  it("keeps delete_caption when its cue does not overlap a cut", () => {
    const p = createProject({ name: "t" });
    p.cues = [
      { id: "c1", start: 12.53, end: 13.79, text: "dollars. We will now" },
      { id: "c2", start: 30, end: 31, text: "later" },
    ];
    const steps: PlanStep[] = [
      step({ type: "frame_fit", summary: "f", clipIds: [], mode: "whole" }),
      step({ type: "finish_sentence", summary: "a", targets: [] }),
      step({ type: "cut_words", summary: "c", ranges: [{ from: 7.29, to: 12.59 }] }),
      step({ type: "finish_sentence", summary: "b", targets: [] }),
      step({ type: "fix_caption", summary: "x", cueId: "c2", from: "purified air filter", to: "Purrified Air filter" }),
      step({ type: "delete_caption", summary: "d", cueIds: ["c2"] }),
    ];
    const result = settleMends(p, steps);
    expect(result.length).toBe(6);
  });

  it("places export_video last", () => {
    const p = createProject({ name: "t" });
    const steps: PlanStep[] = [
      step({ type: "cut_words", summary: "c", ranges: [{ from: 1, to: 2 }] }),
      step({ type: "finish_sentence", summary: "a", targets: [] }),
      step({ type: "export_video", summary: "e" }),
    ];
    const result = settleMends(p, steps);
    expect(typeOf(result[result.length - 1])).toBe("export_video");
  });

  it("reuses only a name's spelling", () => {
    const p = createProject({ name: "t" });
    const steps: PlanStep[] = [
      step({ type: "finish_sentence", summary: "a", targets: [] }),
      step({ type: "fix_caption", summary: "x", cueId: "c2", from: "over there now", to: "over their now" }),
      step({ type: "fix_caption", summary: "y", cueId: "c2", from: "purified air", to: "Purrified Air" }),
    ];
    const result = settleMends(p, steps);
    const finish = result.find((s) => typeOf(s) === "finish_sentence");
    expect(finish).toBeDefined();
    expect(changeOf(finish!).spell).toEqual([{ from: "purified", to: "Purrified" }]);
  });

  it("planWholeEdit puts a mend after the other steps", () => {
    const p = createProject({ name: "t" });
    const clipA = createClip({ assetId: "a", name: "A", duration: 100, width: 1920, height: 1080, hasAudio: true });
    const clipB = createClip({ assetId: "a", name: "B", duration: 100, width: 1920, height: 1080, hasAudio: true });
    
    p.clips = [
      { ...clipA, id: "A", inPoint: 4, outPoint: 11 },
      { ...clipB, id: "B", inPoint: 24, outPoint: 29 },
    ];

    const requests = [
      { type: "finish_sentence", at: "start" },
      { type: "speed", speed: 1.5 },
    ];

    const plan = planWholeEdit(p, requests);
    
    expect(plan.steps.map(typeOf)).toEqual(["speed", "finish_sentence"]);
    expect(plan.changes.map((c) => c.type)).toEqual(["speed", "finish_sentence"]);
  });
});
