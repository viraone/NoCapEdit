import { describe, it, expect } from "vitest";
import { createClip, createProject } from "@/lib/models/project";
import { planText, applyText } from "@/lib/chat/areas/textArea";

const clip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("add_text last seconds", () => {
  it("plans and applies a last-N-seconds text", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("A", 100)];
    const plan = planText(p, {
      type: "add_text",
      words: "PURRIFIEDAIR.COM",
      where: "top",
      last: 4,
    });
    expect(plan && "change" in plan).toBe(true);
    if (!plan || !("change" in plan)) {
      return;
    }
    const change = plan.change;
    expect(change.type).toBe("add_text");
    if (change.type !== "add_text") {
      return;
    }
    expect(change.start).toBe(96);
    expect(change.end).toBe(100);
    expect(change.last).toBe(4);
    expect(change.summary).toContain("during the last 4 seconds");

    const draft = createProject({ name: "d" });
    draft.clips = [clip("A", 60)];
    const ok = applyText(draft, change);
    expect(ok).toBe(true);
    const overlay = draft.overlays.find((o) => o.kind === "text");
    expect(overlay).toBeDefined();
    if (!overlay || overlay.kind !== "text") {
      return;
    }
    expect(overlay.start).toBe(56);
    expect(overlay.end).toBe(60);
    expect(overlay.text).toBe("PURRIFIEDAIR.COM");
  });
});
