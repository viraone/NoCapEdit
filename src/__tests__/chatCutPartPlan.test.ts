import { describe, expect, it } from "vitest";
import { planChanges } from "@/lib/chat/planChanges";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { draftOfPlan } from "@/lib/chat/planDraft";
import { layoutClips } from "@/lib/models/timeline";
import { REPLAN_AFTER_CLIP_CHANGE } from "@/lib/chat/stepChange";
import { NEEDS_WORDS_TYPES } from "@/lib/chat/wholeEdit";
import { createProject, createClip } from "@/lib/models/project";
import type { CaptionCue, Clip, VideoProject } from "@/lib/models/project";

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

function makeProject(cues: CaptionCue[]): VideoProject {
  const clips = [makeClip("c1", 0, 6), makeClip("c2", 0, 5), makeClip("c3", 0, 12)];
  return createProject({ clips, cues });
}

const cues: CaptionCue[] = [
  {
    id: "cue1",
    start: 0,
    end: 1.4,
    text: "with it However, I",
    words: [
      { text: "with", start: 0.0, end: 0.3 },
      { text: "it", start: 0.3, end: 0.5 },
      { text: "However,", start: 0.6, end: 1.1 },
      { text: "I", start: 1.15, end: 1.35 },
    ],
  },
  {
    id: "cue2",
    start: 1.45,
    end: 4.4,
    text: "just noticed the smell",
    words: [
      { text: "just", start: 1.45, end: 1.8 },
      { text: "noticed", start: 1.8, end: 2.4 },
      { text: "the", start: 2.5, end: 2.7 },
      { text: "smell", start: 2.7, end: 3.4 },
    ],
  },
  {
    id: "cue3",
    start: 4.45,
    end: 5.8,
    text: "I was like, what?",
    words: [
      { text: "I", start: 4.45, end: 4.6 },
      { text: "was", start: 4.6, end: 4.9 },
      { text: "like,", start: 4.9, end: 5.3 },
      { text: "what?", start: 5.3, end: 5.75 },
    ],
  },
  {
    id: "cue4",
    start: 11.05,
    end: 12.2,
    text: "smells catty here.",
    words: [
      { text: "smells", start: 11.05, end: 11.5 },
      { text: "catty", start: 11.5, end: 11.9 },
      { text: "here.", start: 11.9, end: 12.2 },
    ],
  },
  {
    id: "cue5",
    start: 12.5,
    end: 14.8,
    text: "It doesn't smell like cats",
    words: [
      { text: "It", start: 12.5, end: 12.7 },
      { text: "doesn't", start: 12.7, end: 13.1 },
      { text: "smell", start: 13.1, end: 13.5 },
      { text: "like", start: 13.5, end: 13.8 },
      { text: "cats", start: 13.8, end: 14.4 },
    ],
  },
];

const project = makeProject(cues);
const projectNoCues = makeProject([]);

const request = {
  type: "cut_part",
  about: "the smell",
  start_on: "just noticed",
  end_after: "the smell",
};

function videoLength(p: VideoProject): number {
  return Math.max(...layoutClips(p.clips).map((l) => l.end));
}

describe("chat cut_part through the planner", () => {
  it("planChanges turns cut_part into a cut_words change", () => {
    const result = planChanges(project, [request]);
    expect(result.refused).toEqual([]);
    expect(result.changes).toHaveLength(1);
    const change = result.changes[0];
    expect(change.type).toBe("cut_words");
    if (change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges).toHaveLength(1);
    const range = change.ranges[0];
    expect(Math.abs(range.from - 1.45)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(range.to - 3.4)).toBeLessThanOrEqual(0.1);
    expect(change.summary.startsWith("Cut the part about the smell")).toBe(true);
  });

  it("planWholeEdit produces one change step and drafts it", () => {
    const plan = planWholeEdit(project, [request]);
    expect(plan.steps).toHaveLength(1);
    const step = plan.steps[0];
    expect(step.kind).toBe("change");
    if (step.kind !== "change") throw new Error("expected change step");
    expect(step.raw.type).toBe("cut_part");

    const draftResult = draftOfPlan(project, plan.steps);
    expect(draftResult.shown).toBe(1);
    const before = videoLength(project);
    const after = videoLength(draftResult.draft);
    expect(Math.abs(before - after - 1.95)).toBeLessThanOrEqual(0.2);
  });

  it("planWholeEdit defers the cut when there are no captions", () => {
    const plan = planWholeEdit(projectNoCues, [request]);
    expect(plan.needsCaptionsFirst).toBe(true);

    const captionStep = plan.steps.find(
      (s) => s.kind === "change" && s.raw.type === "make_captions"
    );
    expect(captionStep).toBeDefined();

    const deferredStep = plan.steps.find(
      (s) => s.kind === "deferred" && s.raw.type === "cut_part"
    );
    expect(deferredStep).toBeDefined();
    if (deferredStep && deferredStep.kind === "deferred") {
      expect(deferredStep.summary).toBe("Cut the part about the smell");
    }
  });

  it("planWholeEdit refuses a cut_part missing end_after", () => {
    const plan = planWholeEdit(projectNoCues, [
      { type: "cut_part", about: "the smell", start_on: "just noticed" },
    ]);
    expect(plan.refused).toContain(
      "Say the first and the last words of the part to cut."
    );
  });

  it("a part that begins right at the start is cut from 0:00, leaving no sliver", () => {
    const result = planChanges(project, [
      { type: "cut_part", about: "the opening", start_on: "with it However", end_after: "the smell" },
    ]);
    const change = result.changes[0];
    if (!change || change.type !== "cut_words") throw new Error("expected cut_words");
    expect(change.ranges[0].from).toBe(0);
  });

  it("cut_part is in NEEDS_WORDS_TYPES and REPLAN_AFTER_CLIP_CHANGE", () => {
    expect(NEEDS_WORDS_TYPES.has("cut_part")).toBe(true);
    expect(REPLAN_AFTER_CLIP_CHANGE.has("cut_part")).toBe(true);
  });

  it("planWholeEdit drafts a cut_time and a cut_part together", () => {
    const plan = planWholeEdit(project, [
      { type: "cut_time", from: "0:04.4", to: "0:05.9" },
      request,
    ]);
    expect(plan.refused).toEqual([]);
    expect(plan.steps).toHaveLength(2);

    const draftResult = draftOfPlan(project, plan.steps);
    expect(draftResult.shown).toBe(2);
    const before = videoLength(project);
    const after = videoLength(draftResult.draft);
    expect(Math.abs(before - after - 3.45)).toBeLessThanOrEqual(0.3);
  });
});
