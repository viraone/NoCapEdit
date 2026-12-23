import { describe, it, expect, vi, beforeEach } from "vitest";
import { useEditor } from "@/store/editorStore";
import { createProject, createClip } from "@/lib/models/project";
import type { VideoProject } from "@/lib/models/project";
import { planWholeEdit } from "@/lib/chat/wholeEdit";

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

function makeClip(name: string, duration: number): VideoProject["clips"][number] {
  return createClip({
    assetId: `asset-${name}`,
    name,
    duration,
    width: 1080,
    height: 1920,
    hasAudio: true,
  });
}

function makeProject(): VideoProject {
  const clips = [makeClip("c1", 60), makeClip("c2", 60)];
  return createProject({ clips, cues: [] });
}

const project = makeProject();

describe("planWholeEdit length clash", () => {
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

  it("keep_time with asked_length reports a clash when kept exceeds it", () => {
    const raw = [
      { type: "make_captions" },
      { type: "keep_time", keep: [{ from: "0:04", to: "0:12" }, { from: "0:50", to: "1:41" }], asked_length: 40 },
    ];
    const plan = planWholeEdit(project, raw, { askText: "keep these parts" });
    expect(plan.lengthClash).toEqual({ asked: 40, kept: 59 });
  });

  it("keep_time without asked_length followed by fit_length reports a clash", () => {
    const raw = [
      { type: "keep_time", keep: [{ from: "0:04", to: "0:12" }, { from: "0:50", to: "1:41" }] },
      { type: "fit_length", seconds: 40 },
    ];
    const plan = planWholeEdit(project, raw, { askText: "keep these parts then cut" });
    expect(plan.lengthClash).toEqual({ asked: 40, kept: 59 });
    expect(plan.steps.some((s) => s.raw.type === "fit_length")).toBe(false);
  });

  it("keep_time with kept close to asked has no clash", () => {
    const raw = [
      { type: "keep_time", keep: [{ from: "0:04", to: "0:44" }], asked_length: 40 },
    ];
    const plan = planWholeEdit(project, raw, { askText: "keep this part" });
    expect(plan.lengthClash).toBeUndefined();
  });

  it("keep_time with no asked length has no clash", () => {
    const raw = [
      { type: "keep_time", keep: [{ from: "0:04", to: "0:12" }, { from: "0:50", to: "1:41" }] },
    ];
    const plan = planWholeEdit(project, raw, { askText: "keep these parts" });
    expect(plan.lengthClash).toBeUndefined();
  });
});
