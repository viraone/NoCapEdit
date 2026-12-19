import { describe, it, expect, vi } from "vitest";
import { createClip } from "@/lib/models/project";
import { planCleanup, cleanClipsAudio } from "@/lib/audio/cleanClips";
import { getAsset, putAsset } from "@/lib/storage/db";
import { enhanceAudio } from "@/lib/audio/enhance";
import { useEditor } from "@/store/editorStore";

vi.mock("@/lib/storage/db", () => ({
  getAsset: vi.fn(),
  putAsset: vi.fn(),
}));

vi.mock("@/lib/audio/enhance", () => ({
  enhanceAudio: vi.fn(),
  ENHANCE_MODES: [{ id: "rnnoise", label: "Enhanced" }],
}));

vi.mock("@/store/editorStore", () => ({
  useEditor: { getState: vi.fn() },
}));

const clip = (id: string, duration: number, extra: Partial<ReturnType<typeof createClip>> = {}) => ({
  ...createClip({ assetId: extra.assetId ?? "a", name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("planCleanup", () => {
  it("groups clips of the same assetId into one group with ids in order", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
      clip("B", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["A", "B"]);
    expect(plan.groups).toEqual([{ assetId: "x", clipIds: ["A", "B"] }]);
    expect(plan.skipped).toEqual([]);
  });

  it("groups clips of two different assetIds in order of first appearance", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
      clip("B", 10, { assetId: "y" }),
      clip("C", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["A", "B", "C"]);
    expect(plan.groups).toEqual([
      { assetId: "x", clipIds: ["A", "C"] },
      { assetId: "y", clipIds: ["B"] },
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it("skips a clip with audioAssetId set as already-clean", () => {
    const clips = [
      clip("A", 10, { assetId: "x", audioAssetId: "existing" }),
    ];
    const plan = planCleanup(clips, ["A"]);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([{ clipId: "A", reason: "already-clean" }]);
  });

  it("skips a clip with hasAudio false as no-audio", () => {
    const clips = [
      clip("A", 10, { assetId: "x", hasAudio: false }),
    ];
    const plan = planCleanup(clips, ["A"]);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([{ clipId: "A", reason: "no-audio" }]);
  });

  it("skips an unknown id as missing", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["Z"]);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([{ clipId: "Z", reason: "missing" }]);
  });

  it("counts a repeated id once", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, ["A", "A"]);
    expect(plan.groups).toEqual([{ assetId: "x", clipIds: ["A"] }]);
    expect(plan.skipped).toEqual([]);
  });

  it("returns an empty plan for empty ids", () => {
    const clips = [
      clip("A", 10, { assetId: "x" }),
    ];
    const plan = planCleanup(clips, []);
    expect(plan.groups).toEqual([]);
    expect(plan.skipped).toEqual([]);
  });
});

describe("cleanClipsAudio", () => {
  const makeProject = (clips: ReturnType<typeof clip>[]) => ({ id: "p1", clips });

  const setup = (clips: ReturnType<typeof clip>[]) => {
    const project = makeProject(clips);
    const updated: ((p: { clips: ReturnType<typeof clip>[] }) => void)[] = [];
    const update = vi.fn((fn: (p: { clips: ReturnType<typeof clip>[] }) => void) => {
      updated.push(fn);
    });
    const registerAsset = vi.fn();
    vi.mocked(useEditor.getState).mockReturnValue({ update, registerAsset } as never);
    vi.mocked(getAsset).mockResolvedValue({ blob: new Blob(["x"]) } as never);
    vi.mocked(enhanceAudio).mockResolvedValue({ blob: new Blob(["y"]) } as never);
    vi.mocked(putAsset).mockResolvedValue(undefined as never);
    return { project, updated, update };
  };

  it("cleaning plus level gives one update and sets both", async () => {
    const { project, updated, update } = setup([clip("A", 10, { assetId: "x" })]);
    const res = await cleanClipsAudio(project, ["A"], { level: "voice" });
    expect(update).toHaveBeenCalledTimes(1);
    expect(res.cleaned).toBe(1);
    expect(res.levelled).toBe(1);
    const p = { clips: project.clips.map((c) => ({ ...c })) };
    updated[0](p);
    expect(p.clips[0].audioAssetId).toBeTruthy();
    expect(p.clips[0].audioFx).toBe("voice");
  });

  it("already-clean clips still get the preset", async () => {
    const { project, updated, update } = setup([clip("A", 10, { assetId: "x", audioAssetId: "existing" })]);
    const res = await cleanClipsAudio(project, ["A"], { level: "voice" });
    expect(update).toHaveBeenCalledTimes(1);
    expect(res.cleaned).toBe(0);
    expect(res.levelled).toBe(1);
    const p = { clips: project.clips.map((c) => ({ ...c })) };
    updated[0](p);
    expect(p.clips[0].audioFx).toBe("voice");
  });

  it("a clip without sound is left alone", async () => {
    const { project, update } = setup([clip("A", 10, { assetId: "x", hasAudio: false })]);
    const res = await cleanClipsAudio(project, ["A"], { level: "voice" });
    expect(update).not.toHaveBeenCalled();
    expect(res.levelled).toBe(0);
  });

  it("no level leaves audioFx untouched", async () => {
    const { project, updated, update } = setup([clip("A", 10, { assetId: "x" })]);
    const res = await cleanClipsAudio(project, ["A"]);
    expect(update).toHaveBeenCalledTimes(1);
    expect(res.levelled).toBe(0);
    const p = { clips: project.clips.map((c) => ({ ...c })) };
    updated[0](p);
    expect(p.clips[0].audioFx).toBeUndefined();
  });
});
