import { describe, it, expect, vi, beforeEach } from "vitest";
import { savePick, sourceWords } from "@/lib/coach/pickMemory";
import type { SavedPick } from "@/lib/coach/pickMemory";

describe("sourceWords", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });

  const makePick = (snapshot: string): SavedPick => {
    const answer = {
      start: 0,
      end: 5,
      why: "test",
      words: "",
      checks: [],
      pieces: [{ start: 0, end: 5 }],
    } as unknown as SavedPick["answer"];

    return {
      snapshot,
      answer,
      spans: [{ start: 0, end: 5 }],
      lines: [
        { start: 0, end: 1, text: "hello", words: [{ start: 0, end: 1, text: "hello" }] },
        { start: 2, end: 3, text: "world", words: [{ start: 2, end: 3, text: "world" }] },
      ],
      videoSeconds: 10,
    };
  };

  it("returns words for a valid whole-video snapshot", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:0:10:1");
    savePick(projectId, pick);

    const project = { id: projectId, clips: [{ assetId: "asset_1" }] };
    const result = sourceWords(project);

    expect(result).not.toBeNull();
    expect(result?.assetId).toBe("asset_1");
    expect(result?.videoSeconds).toBe(10);
    expect(result?.words).toEqual([
      { text: "hello", start: 0, end: 1 },
      { text: "world", start: 2, end: 3 },
    ]);
  });

  it("returns null if snapshot has pipes (multiple clips)", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:0:5:1|asset_1:5:9:1");
    savePick(projectId, pick);

    const project = { id: projectId, clips: [{ assetId: "asset_1" }] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });

  it("returns null if snapshot start is not 0", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:3:9:1");
    savePick(projectId, pick);

    const project = { id: projectId, clips: [{ assetId: "asset_1" }] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });

  it("returns null if snapshot speed is not 1", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:0:9:2");
    savePick(projectId, pick);

    const project = { id: projectId, clips: [{ assetId: "asset_1" }] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });

  it("returns null if project clip assetId does not match snapshot assetId", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:0:10:1");
    savePick(projectId, pick);

    const project = { id: projectId, clips: [{ assetId: "asset_2" }] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });

  it("returns null if project has no clips", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:0:10:1");
    savePick(projectId, pick);

    const project = { id: projectId, clips: [] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });

  it("returns null if no saved entry exists", () => {
    const projectId = "proj1";
    const project = { id: projectId, clips: [{ assetId: "asset_1" }] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });

  it("returns null if lines have no words", () => {
    const projectId = "proj1";
    const pick = makePick("asset_1:0:10:1");
    // Modify lines to have no words
    pick.lines = [
      { start: 0, end: 1, text: "hello" },
      { start: 2, end: 3, text: "world" },
    ];
    savePick(projectId, pick);

    const project = { id: projectId, clips: [{ assetId: "asset_1" }] };
    const result = sourceWords(project);

    expect(result).toBeNull();
  });
});
