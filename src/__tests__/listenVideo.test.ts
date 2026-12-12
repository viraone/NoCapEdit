import { describe, it, expect, beforeEach, vi } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { listenVideo, clearListenCache, clipsKey, type Transcribe } from "@/lib/coach/listenVideo";

function makeProject(o: Record<string, unknown> = {}) {
  return {
    clips: [],
    cues: [],
    captions: { sourceLanguage: "en" },
    subtitleStyle: { presetId: "clean" },
    ...o,
  } as unknown as VideoProject;
}

beforeEach(() => {
  clearListenCache();
});

describe("listenVideo", () => {
  it("returns existing cues without transcribing", async () => {
    const transcribe = vi.fn<Transcribe>();
    const project = makeProject({
      cues: [{ start: 1, end: 1.5, text: "hello" }, { start: 2, end: 2.5, text: "world" }],
    });
    const result = await listenVideo(project, { transcribe });
    expect(result).toEqual([
      { start: 1, end: 1.5, text: "hello" },
      { start: 2, end: 2.5, text: "world" },
    ]);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("second call uses cache", async () => {
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hi" }]);
    const project = makeProject({
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });
    const r1 = await listenVideo(project, { transcribe });
    const r2 = await listenVideo(project, { transcribe });
    expect(r1).toEqual([{ start: 0, end: 1, text: "hi" }]);
    expect(r2).toEqual([{ start: 0, end: 1, text: "hi" }]);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("changed trim transcribes again", async () => {
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hi" }]);
    const project1 = makeProject({
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });
    const project2 = makeProject({
      clips: [{ assetId: "a", inPoint: 0, outPoint: 5, speed: 1 }],
    });
    await listenVideo(project1, { transcribe });
    await listenVideo(project2, { transcribe });
    expect(transcribe).toHaveBeenCalledTimes(2);
  });

  it("errors are not cached", async () => {
    const transcribe = vi.fn<Transcribe>().mockRejectedValue(new Error("boom"));
    const project = makeProject({
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });
    await expect(listenVideo(project, { transcribe })).rejects.toThrow("boom");
    await expect(listenVideo(project, { transcribe })).rejects.toThrow("boom");
    expect(transcribe).toHaveBeenCalledTimes(2);
  });

  it("clipsKey identifies the exact set of clips", () => {
    const p1 = makeProject({
      clips: [
        { assetId: "a", inPoint: 0, outPoint: 10, speed: 1 },
        { assetId: "b", inPoint: 1, outPoint: 2, speed: 2 },
      ],
    });
    const p2 = makeProject({
      clips: [
        { assetId: "a", inPoint: 0, outPoint: 10, speed: 1 },
        { assetId: "b", inPoint: 1, outPoint: 2, speed: 2 },
      ],
    });
    const p3 = makeProject({
      clips: [
        { assetId: "a", inPoint: 0, outPoint: 10, speed: 1 },
        { assetId: "b", inPoint: 1, outPoint: 3, speed: 2 },
      ],
    });
    expect(clipsKey(p1)).toBe(clipsKey(p2));
    expect(clipsKey(p1)).not.toBe(clipsKey(p3));
  });
});
