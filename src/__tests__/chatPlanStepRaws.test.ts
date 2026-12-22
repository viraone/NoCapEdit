import { describe, it, expect, vi, beforeEach } from "vitest";
import { useEditor } from "@/store/editorStore";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject, Clip, CaptionCue } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { runWholeEdit } from "@/lib/chat/runWholeEdit";

vi.mock("@/lib/coach/makeCaptions", () => ({
  makeCaptionsNow: vi.fn(),
}));

vi.mock("@/lib/chat/addFileJob", () => ({
  addMusicNow: vi.fn(),
  addPictureNow: vi.fn(),
}));

vi.mock("@/lib/storage/db", () => ({
  saveProject: vi.fn(async () => {}),
}));

vi.mock("@/components/timeline/useActiveMoment", () => ({
  activeMoment: vi.fn(() => null),
}));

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

describe("planWholeEdit step raws", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useEditor.setState({
      project: null,
      past: [],
      future: [],
      txSnapshot: null,
      currentTime: 0,
      selection: null,
    });
  });

  it("every change step keeps its own request", () => {
    const raw = [
      { type: "trim_to_words", start_on: "I just noticed" },
      { type: "cut_time", from: "0:07", to: "0:09" },
      { type: "trim_to_words", start_on: "It doesn't smell like cats" },
    ];
    const plan = planWholeEdit(project, raw, { askText: "tidy the cuts" });
    expect(plan.refused).toHaveLength(0);
    expect(plan.steps).toHaveLength(3);
    expect(plan.steps.every((s) => s.kind === "change")).toBe(true);
    const step0 = plan.steps[0];
    const step1 = plan.steps[1];
    const step2 = plan.steps[2];
    if (step0.kind !== "change" || step1.kind !== "change" || step2.kind !== "change") {
      throw new Error("expected change steps");
    }
    expect(step0.raw).toBe(raw[0]);
    expect(step1.raw).toBe(raw[1]);
    expect(step2.raw).toBe(raw[2]);
  });

  it("a later word trim is planned again after an earlier cut", async () => {
    const raw = [
      { type: "trim_to_words", start_on: "I just noticed" },
      { type: "trim_to_words", start_on: "It doesn't smell like cats" },
    ];
    const plan = planWholeEdit(project, raw, { askText: "tidy the cuts" });
    useEditor.setState({ project });
    const out = await runWholeEdit({ projectId: project.id, steps: plan.steps });
    expect(out.results).toHaveLength(2);
    expect(out.results.every((r) => r.ok)).toBe(true);
    const current = useEditor.getState().project!;
    expect(current.clips).toHaveLength(3);
    const layouts = layoutClips(current.clips);
    expect(layouts[0].end - layouts[0].start).toBeGreaterThanOrEqual(4.8);
    expect(layouts[0].end - layouts[0].start).toBeLessThanOrEqual(4.95);
    expect(layouts[1].end - layouts[1].start).toBeCloseTo(5, 2);
    expect(layouts[2].end - layouts[2].start).toBeGreaterThanOrEqual(10.5);
    expect(layouts[2].end - layouts[2].start).toBeLessThanOrEqual(10.75);
    const clip3Start = layouts[2].start;
    const firstCaptionAfterClip3 = current.cues.find((c) => c.start >= clip3Start);
    expect(firstCaptionAfterClip3).toBeDefined();
    expect(firstCaptionAfterClip3!.text.startsWith("It")).toBe(true);
  });

  it("the producer's quoted words win over the model's", () => {
    const raw = [{ type: "trim_to_words", start_on: "just noticed the" }];
    const plan = planWholeEdit(project, raw, {
      askText: 'Trim the beginning so it starts cleanly on "I just noticed the smell"',
    });
    expect(plan.steps).toHaveLength(1);
    const step = plan.steps[0];
    if (step.kind !== "change") {
      throw new Error("expected a change step");
    }
    expect(step.summary).toContain('starts on "I just noticed the smell"');
    expect(step.raw.start_on).toEqual("I just noticed the smell");
    expect(step.change.type).toBe("cut_words");
    const ranges = (step.change as { ranges: { to: number }[] }).ranges;
    expect(ranges).toHaveLength(1);
    expect(ranges[0].to).toBeGreaterThan(1.0);
    expect(ranges[0].to).toBeLessThanOrEqual(1.15);

    const plan2 = planWholeEdit(project, raw, { askText: "tidy the start" });
    const step2 = plan2.steps[0];
    if (step2.kind !== "change") {
      throw new Error("expected a change step");
    }
    const ranges2 = (step2.change as { ranges: { to: number }[] }).ranges;
    expect(ranges2[0].to).toBeGreaterThan(1.3);
    expect(ranges2[0].to).toBeLessThanOrEqual(1.45);
    expect(step2.raw).toBe(raw[0]);
  });
});
