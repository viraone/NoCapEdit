import { describe, it, expect } from "vitest";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { createProject, createClip } from "@/lib/models/project";

describe("planWholeEdit with quoted keep_time", () => {
  it("adds make_captions first and attaches quotes", () => {
    const p = createProject({ name: "t" });
    const clip = {
      ...createClip({
        assetId: "a",
        name: "A",
        duration: 100,
        width: 1920,
        height: 1080,
        hasAudio: true,
      }),
      id: "A",
    };
    p.clips = [clip];
    p.cues = [];

    const ask =
      '- Clip 1 (00:30–00:45): Start cleanly on "This is a bag of carbon from your litter box."\n- Always spell "Purrified Air" (never "purified air").';

    const plan = planWholeEdit(
      p,
      [{ type: "keep_time", keep: [{ from: "00:30", to: "00:45" }] }],
      { askText: ask },
    );

    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.steps[0].raw.type).toBe("make_captions");

    const keepStep = plan.steps.find(
      (s) => s.raw.type === "keep_time",
    );
    expect(keepStep).toBeDefined();
    const keep = keepStep!.raw.keep as { quote?: string }[];
    expect(keep[0].quote).toBe(
      "This is a bag of carbon from your litter box.",
    );

    const respellStep = plan.steps.find(
      (s) => s.raw.type === "respell",
    );
    expect(respellStep).toBeDefined();
  });
});
