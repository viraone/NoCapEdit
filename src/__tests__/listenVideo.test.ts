import { describe, it, expect, beforeEach, vi } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import {
  listenVideo,
  clearListenCache,
  clipsKey,
  transcriptKey,
  type Transcribe,
  type TranscriptStore,
} from "@/lib/coach/listenVideo";
import type { TranscriptRecord } from "@/lib/storage/db";

type FakeStore = TranscriptStore & { gets: number; puts: number };

function makeFakeStore(): FakeStore {
  const records = new Map<string, TranscriptRecord>();
  const store: FakeStore = {
    gets: 0,
    puts: 0,
    async get(projectId: string) {
      store.gets++;
      return records.get(projectId);
    },
    async put(record: TranscriptRecord) {
      store.puts++;
      records.set(record.projectId, record);
    },
  };
  return store;
}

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

  it("persists to the store and reuses it after clearing the memory cache", async () => {
    const store = makeFakeStore();
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hello" }]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });

    await listenVideo(project, { transcribe, store });
    const saved = await store.get("p1");
    expect(saved).toBeDefined();
    expect(saved!.key).toBe(transcriptKey(project));
    expect(saved!.cues).toEqual([{ start: 0, end: 1, text: "hello" }]);

    clearListenCache();
    const r2 = await listenVideo(project, { transcribe, store });
    expect(r2).toEqual([{ start: 0, end: 1, text: "hello" }]);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("ignores a saved record when the key changed and replaces it", async () => {
    const store = makeFakeStore();
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hello" }]);
    const project1 = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });
    const project2 = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 5, speed: 1 }],
    });

    await listenVideo(project1, { transcribe, store });
    const firstKey = (await store.get("p1"))!.key;

    clearListenCache();
    await listenVideo(project2, { transcribe, store });
    expect(transcribe).toHaveBeenCalledTimes(2);
    const secondKey = (await store.get("p1"))!.key;
    expect(secondKey).toBe(transcriptKey(project2));
    expect(secondKey).not.toBe(firstKey);
  });

  it("does not store an empty transcription result", async () => {
    const store = makeFakeStore();
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });

    const result = await listenVideo(project, { transcribe, store });
    expect(result).toEqual([]);
    expect(store.puts).toBe(0);
  });

  it("transcribes when store.get throws", async () => {
    const store: TranscriptStore = {
      async get() {
        throw new Error("get boom");
      },
      async put() {},
    };
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hello" }]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });

    const result = await listenVideo(project, { transcribe, store });
    expect(result).toEqual([{ start: 0, end: 1, text: "hello" }]);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("returns the result when store.put throws", async () => {
    const store: TranscriptStore = {
      async get() {
        return undefined;
      },
      async put() {
        throw new Error("put boom");
      },
    };
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hello" }]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });

    const result = await listenVideo(project, { transcribe, store });
    expect(result).toEqual([{ start: 0, end: 1, text: "hello" }]);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("returns existing cues without touching the store or transcribe", async () => {
    const store = makeFakeStore();
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hello" }]);
    const project = makeProject({
      id: "p1",
      cues: [{ start: 1, end: 1.5, text: "hello" }],
    });

    const result = await listenVideo(project, { transcribe, store });
    expect(result).toEqual([{ start: 1, end: 1.5, text: "hello" }]);
    expect(store.gets).toBe(0);
    expect(store.puts).toBe(0);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("does not use a record saved under another project id", async () => {
    const store = makeFakeStore();
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "hello" }]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
    });
    await store.put({
      projectId: "other",
      key: transcriptKey(project),
      cues: [{ start: 0, end: 1, text: "other" }],
      savedAt: 0,
    });

    const result = await listenVideo(project, { transcribe, store });
    expect(result).toEqual([{ start: 0, end: 1, text: "hello" }]);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("with ignoreCues, a project with cues calls transcribe instead of returning the cues", async () => {
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "transcribed" }]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
      cues: [{ start: 1, end: 1.5, text: "hello" }],
    });

    const result = await listenVideo(project, { transcribe, ignoreCues: true });
    expect(result).toEqual([{ start: 0, end: 1, text: "transcribed" }]);
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it("with ignoreCues, a matching saved record is returned without transcribing", async () => {
    const store = makeFakeStore();
    const transcribe = vi.fn<Transcribe>().mockResolvedValue([{ start: 0, end: 1, text: "transcribed" }]);
    const project = makeProject({
      id: "p1",
      clips: [{ assetId: "a", inPoint: 0, outPoint: 10, speed: 1 }],
      cues: [{ start: 1, end: 1.5, text: "hello" }],
    });
    await store.put({
      projectId: "p1",
      key: transcriptKey(project),
      cues: [{ start: 0, end: 1, text: "saved" }],
      savedAt: 0,
    });

    const result = await listenVideo(project, { transcribe, store, ignoreCues: true });
    expect(result).toEqual([{ start: 0, end: 1, text: "saved" }]);
    expect(transcribe).not.toHaveBeenCalled();
  });
});
