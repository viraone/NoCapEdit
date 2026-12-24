import { describe, it, expect } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planWholeEdit } from "@/lib/chat/wholeEdit";

describe("planWholeEdit ask fixes", () => {
  it("mutes original audio and places add_text spans on kept source ranges", () => {
    const p = createProject({ name: "t" });
    const clip = (id: string, duration: number, extra = {}) => ({
      ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
      id,
      ...extra,
    });
    p.clips = [clip("A", 208)];
    p.cues = [];

    const askText = [
      "Clip 1 (00:06–00:11): first.",
      "Clip 2 (00:40–00:45): second.",
      "MUTE the original video audio completely.",
      "  - Clip 1: \"1. Shell\"",
      "  - Clip 2: \"2. Frame\"",
    ].join("\n");

    const raw = [
      { type: "add_text", words: "1. Shell", from: "0:00", to: "0:04", where: "bottom" },
      { type: "keep_time", keep: [{ from: "0:06", to: "0:11" }, { from: "0:40", to: "0:45" }] },
      { type: "add_text", words: "2. Frame", where: "bottom" },
    ];

    const plan = planWholeEdit(p, raw, { askText });

    const hasMute = plan.steps.some((step) => {
      if (step.kind !== "change") return false;
      return step.change.type === "piece_volume" && step.change.volume === 0;
    });
    expect(hasMute).toBe(true);

    const lastTwo = plan.steps.slice(-2);
    expect(lastTwo.length).toBe(2);

    const first = lastTwo[0];
    if (first.kind !== "change") throw new Error("expected change");
    expect(first.change.type).toBe("add_text");
    const firstChange = first.change as { type: "add_text"; spans: { assetId: string; from: number; to: number }[] };
    expect(firstChange.spans).toEqual([
      { assetId: "a", from: 6, to: 11 },
    ]);

    const second = lastTwo[1];
    if (second.kind !== "change") throw new Error("expected change");
    expect(second.change.type).toBe("add_text");
    const secondChange = second.change as { type: "add_text"; spans: { assetId: string; from: number; to: number }[] };
    expect(secondChange.spans).toEqual([
      { assetId: "a", from: 40, to: 45 },
    ]);
  });
});
