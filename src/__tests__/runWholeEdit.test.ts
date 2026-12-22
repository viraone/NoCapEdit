import { describe, expect, it, vi, beforeEach } from "vitest";
import { useEditor } from "@/store/editorStore";
import { createProject, createClip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { planWholeEdit } from "@/lib/chat/wholeEdit";
import { runWholeEdit } from "@/lib/chat/runWholeEdit";
import { formatDoneMessage } from "@/lib/chat/runPlanAction";
import { stopJobs } from "@/lib/chat/jobs";
import { planChanges } from "@/lib/chat/planChanges";
import type { CaptionCue } from "@/lib/models/project";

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

import { makeCaptionsNow } from "@/lib/coach/makeCaptions";
import { addMusicNow } from "@/lib/chat/addFileJob";

const mockMakeCaptionsNow = vi.mocked(makeCaptionsNow);
const mockAddMusicNow = vi.mocked(addMusicNow);

function makeProject(overrides: Partial<ReturnType<typeof createProject>> = {}) {
  const p = createProject({ name: "test", formatId: "widescreen" });
  const clip = createClip({
    assetId: "a",
    name: "clip1",
    duration: 60,
    width: 1920,
    height: 1080,
    hasAudio: true,
  });
  p.clips = [{ ...clip, id: "c1", inPoint: 0, outPoint: 60 }];
  p.cues = [
    { id: "cue1", start: 1, end: 3, text: "one" },
    { id: "cue2", start: 10, end: 13, text: "two" },
    { id: "cue3", start: 25, end: 28, text: "three" },
  ];
  return { ...p, ...overrides };
}

describe("runWholeEdit", () => {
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

  it("Multi-step edit is ONE Undo step", async () => {
    const project = makeProject();
    useEditor.setState({ project });

    const rawSteps = [
      { type: "fit_length", seconds: 30 },
      { type: "format", shape: "tiktok" },
      { type: "voice_loud" },
      { type: "caption_look", look: "hormozi" },
    ];
    const plan = planWholeEdit(project, rawSteps);
    const out = await runWholeEdit({ projectId: project.id, steps: plan.steps });

    expect(out.results).toHaveLength(4);
    expect(out.results.every((r) => r.ok)).toBe(true);
    expect(out.stopped).toBe(false);

    const current = useEditor.getState().project!;
    expect(current.formatId).toBe("tiktok");
    expect(current.subtitleStyle.presetId).toBe("hormozi");

    const layouts = layoutClips(current.clips);
    const totalLength = layouts.reduce((m, l) => Math.max(m, l.end), 0);
    expect(totalLength).toBeLessThanOrEqual(31);

    expect(current.clips.every((c) => c.audioFx === "loud")).toBe(true);
    expect(useEditor.getState().past.length).toBe(1);

    useEditor.getState().undo();
    const undone = useEditor.getState().project!;
    expect(undone.formatId).toBe("widescreen");
    expect(undone.subtitleStyle.presetId).toBe("clean");

    const undoneLayouts = layoutClips(undone.clips);
    const undoneLength = undoneLayouts.reduce((m, l) => Math.max(m, l.end), 0);
    expect(undoneLength).toBeCloseTo(60, 0);
    expect(undone.clips[0].audioFx).not.toBe("loud");
  });

  it("Captions first, then deferred cut, then format — all ONE Undo", async () => {
    const project = makeProject({ cues: [] });
    useEditor.setState({ project });

    const rawSteps = [
      { type: "fit_length", seconds: 30 },
      { type: "format", shape: "tiktok" },
    ];
    const plan = planWholeEdit(project, rawSteps);

    mockMakeCaptionsNow.mockImplementation(async () => {
      useEditor.getState().update((p) => {
        p.cues = [
          { id: "c1", start: 1, end: 3, text: "a" },
          { id: "c2", start: 10, end: 13, text: "b" },
          { id: "c3", start: 25, end: 28, text: "c" },
        ];
      });
      return null;
    });

    const out = await runWholeEdit({ projectId: project.id, steps: plan.steps });

    expect(out.results.every((r) => r.ok)).toBe(true);
    const current = useEditor.getState().project!;
    expect(current.cues.length).toBeGreaterThan(0);

    const layouts = layoutClips(current.clips);
    const totalLength = layouts.reduce((m, l) => Math.max(m, l.end), 0);
    expect(totalLength).toBeLessThanOrEqual(31);
    expect(current.formatId).toBe("tiktok");
    expect(useEditor.getState().past.length).toBe(1);

    useEditor.getState().undo();
    const undone = useEditor.getState().project!;
    expect(undone.cues).toHaveLength(0);
    expect(undone.formatId).toBe("widescreen");
    const undoneLayouts = layoutClips(undone.clips);
    const undoneLength = undoneLayouts.reduce((m, l) => Math.max(m, l.end), 0);
    expect(undoneLength).toBeCloseTo(60, 0);
  });

  it("Stop cancels remaining steps and keeps completed work undoable", async () => {
    const project = makeProject({ cues: [] });
    useEditor.setState({ project });

    const rawSteps = [
      { type: "fit_length", seconds: 30 },
      { type: "format", shape: "tiktok" },
    ];
    const plan = planWholeEdit(project, rawSteps);

    mockMakeCaptionsNow.mockImplementation(async () => {
      useEditor.getState().update((p) => {
        p.cues = [{ id: "c1", start: 1, end: 3, text: "a" }];
      });
      stopJobs();
      return "Cancelled.";
    });

    const out = await runWholeEdit({ projectId: project.id, steps: plan.steps });

    expect(out.stopped).toBe(true);
    expect(out.results[0].ok).toBe(false);
    expect(out.results[0].reason).toBe("Stopped.");
    expect(out.results[1].ok).toBe(false);
    expect(out.results[1].reason).toBe("Stopped.");

    expect(useEditor.getState().past.length).toBe(1);

    useEditor.getState().undo();
    const undone = useEditor.getState().project!;
    expect(undone.cues).toHaveLength(0);
  });

  it("Honest reporting when music file is not chosen + formatDoneMessage", async () => {
    const project = makeProject();
    useEditor.setState({ project });

    const rawSteps = [
      { type: "format", shape: "tiktok" },
      { type: "add_music" },
    ];
    const plan = planWholeEdit(project, rawSteps);

    mockAddMusicNow.mockResolvedValue({ ok: false, reason: "No music file chosen." });

    const out = await runWholeEdit({ projectId: project.id, steps: plan.steps });

    expect(out.results[0].ok).toBe(true);
    expect(out.results[1].ok).toBe(false);

    expect(out.doneMessage).toContain("Done:");
    expect(out.doneMessage).toContain("Not done:");
    expect(out.doneMessage).toContain("No music file chosen.");

    const doneSection = out.doneMessage.split("Not done:")[0];
    expect(doneSection).not.toContain("add_music");
    expect(doneSection).not.toContain("music");

    const msg = formatDoneMessage(
      [{ summary: "Shape tiktok", ok: true }],
      ["I will not post this unless you ask me to post it."],
      false,
    );
    expect(msg).toContain("Done:");
    expect(msg).toContain("Not done:");
  });

  it("Two trim_to_words steps replan on the changed video", async () => {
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

    const makeClip = (name: string, inPoint: number, outPoint: number) => {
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
      c.speed = 1;
      return c;
    };

    const clips = [
      makeClip("c1", 0, 6),
      makeClip("c2", 0, 5),
      makeClip("c3", 0, 12),
    ];
    const project = createProject({ clips, cues });
    useEditor.setState({ project });

    const raw1 = { type: "trim_to_words", start_on: "I just noticed" };
    const raw2 = { type: "trim_to_words", start_on: "It doesn't smell like cats" };

    const plan1 = planChanges(project, [raw1]);
    const plan2 = planChanges(project, [raw2]);

    const steps = [
      { kind: "change" as const, summary: plan1.changes[0].summary, change: plan1.changes[0], raw: raw1 },
      { kind: "change" as const, summary: plan2.changes[0].summary, change: plan2.changes[0], raw: raw2 },
    ];

    const out = await runWholeEdit({ projectId: project.id, steps });

    expect(out.results.length).toBe(2);
    expect(out.results.every((r) => r.ok)).toBe(true);

    const current = useEditor.getState().project!;
    expect(current.clips.length).toBe(3);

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
});
