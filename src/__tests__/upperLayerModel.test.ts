import { describe, expect, it } from "vitest";
import { collectAssetIds, createClip, createProject, normalizeProject, unusedAssetIds } from "@/lib/models/project";

const clip = (id: string, duration: number, extra = {}) => ({
  ...createClip({ assetId: id, name: id, duration, width: 1920, height: 1080, hasAudio: true }),
  id,
  ...extra,
});

describe("upper layer model", () => {
  it("collectAssetIds includes the upper clip's asset", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("a1", 10)];
    p.upper = { clip: clip("u1", 5), start: 0 };
    const ids = collectAssetIds(p);
    expect(ids.has("a1")).toBe(true);
    expect(ids.has("u1")).toBe(true);
  });

  it("collectAssetIds includes the upper clip's audio asset", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("a1", 10)];
    p.upper = { clip: clip("u1", 5, { audioAssetId: "u1-audio" }), start: 0 };
    const ids = collectAssetIds(p);
    expect(ids.has("u1-audio")).toBe(true);
  });

  it("unusedAssetIds reports ids not referenced by main or upper clips", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("a1", 10)];
    p.upper = { clip: clip("u1", 5), start: 0 };
    expect(unusedAssetIds(["a1", "u1", "zzz"], p)).toEqual(["zzz"]);
  });

  it("a project without an upper layer still collects only main assets", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("a1", 10)];
    const ids = collectAssetIds(p);
    expect(ids.has("a1")).toBe(true);
    expect(ids.size).toBe(1);
  });

  it("normalizeProject keeps an upper layer and turns a missing one into null", () => {
    const p = createProject({ name: "t" });
    p.clips = [clip("a1", 10)];
    p.upper = { clip: clip("u1", 5), start: 2 };
    const kept = normalizeProject(p);
    expect(kept.upper?.clip.assetId).toBe("u1");
    expect(kept.upper?.start).toBe(2);

    const missing = normalizeProject(createProject({ name: "t" }));
    expect(missing.upper).toBeNull();
  });
});
