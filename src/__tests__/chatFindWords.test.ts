import { describe, it, expect } from "vitest";
import { findWords } from "@/lib/chat/findWords";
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
  const clips = [
    makeClip("moment-1", 0, 8),
    makeClip("moment-2", 0, 5),
    makeClip("moment-3", 0, 6),
    makeClip("moment-4", 0, 4),
  ];
  const cues: CaptionCue[] = [
    { id: "c1", start: 1.0, end: 2.0, text: "will" },
    { id: "c2", start: 4.0, end: 5.0, text: "I" },
  ];
  return createProject({
    clips,
    cues,
    overlays: [],
    music: null,
    ...overrides,
  });
}

describe("findWords", () => {
  it("finds whole word at start", () => {
    expect(findWords("I will", "I")).toBe(0);
  });

  it("finds whole word later", () => {
    expect(findWords("will I", "I")).toBe(5);
  });

  it("does not match letters inside another word", () => {
    expect(findWords("will", "I")).toBe(-1);
  });

  it("does not match letters inside another word (Montana)", () => {
    expect(findWords("Montana.", "an")).toBe(-1);
  });

  it("matches with trailing punctuation in from", () => {
    expect(findWords("Hey guys.", "guys.")).toBe(4);
  });

  it("matches case-insensitively without punctuation in from", () => {
    expect(findWords("Hey guys.", "GUYS")).toBe(4);
  });
});

describe("planChanges fix_caption whole word", () => {
  it("picks the caption with whole word match", () => {
    const p = makeProject();
    const plan = planChanges(p, [{ type: "fix_caption", at: "0:01.0", from: "I", to: "We" }]);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].type).toBe("fix_caption");
    expect((plan.changes[0] as { cueId: string }).cueId).toBe("c2");
    expect(plan.refused).toHaveLength(0);
  });
});
