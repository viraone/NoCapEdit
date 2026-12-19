import { describe, it, expect } from "vitest";
import { createProject, remapAssetIds, collectAssetIds, unusedAssetIds, normalizeProject, type MusicTrack } from "@/lib/models/project";

const music = (assetId: string, extra: Partial<MusicTrack> = {}): MusicTrack => ({
  assetId,
  name: "Song",
  duration: 10,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  startOffset: 0,
  loop: false,
  ...extra,
});

describe("remapAssetIds", () => {
  it("maps both songs", () => {
    const p = createProject({ name: "t" });
    p.music = music("m1");
    p.music2 = music("m2");
    const r = remapAssetIds(p, (id) => `x-${id}`);
    expect(r.music?.assetId).toBe("x-m1");
    expect(r.music2?.assetId).toBe("x-m2");
  });

  it("does not add a music2 key when absent", () => {
    const p = createProject({ name: "t" });
    p.music = music("m1");
    const r = remapAssetIds(p, (id) => id);
    expect("music2" in r).toBe(false);
  });
});

describe("collectAssetIds", () => {
  it("includes music2's asset", () => {
    const p = createProject({ name: "t" });
    p.music = music("m1");
    p.music2 = music("m2");
    const ids = collectAssetIds(p);
    expect(ids.has("m1")).toBe(true);
    expect(ids.has("m2")).toBe(true);
  });
});

describe("unusedAssetIds", () => {
  it("does not list music2's asset", () => {
    const p = createProject({ name: "t" });
    p.music = music("m1");
    p.music2 = music("m2");
    const unused = unusedAssetIds(["m1", "m2", "other"], p);
    expect(unused).toEqual(["other"]);
  });
});

describe("normalizeProject", () => {
  it("does not add a music2 key when absent", () => {
    const p = createProject({ name: "t" });
    const n = normalizeProject(p);
    expect("music2" in n).toBe(false);
  });

  it("keeps music2 with startAt 5", () => {
    const p = createProject({ name: "t" });
    p.music2 = music("m2", { startAt: 5 });
    const n = normalizeProject(p);
    expect(n.music2?.startAt).toBe(5);
  });

  it("drops startAt -1", () => {
    const p = createProject({ name: "t" });
    p.music2 = music("m2", { startAt: -1 });
    const n = normalizeProject(p);
    expect(n.music2?.startAt).toBeUndefined();
  });

  it("drops startAt NaN", () => {
    const p = createProject({ name: "t" });
    p.music2 = music("m2", { startAt: NaN });
    const n = normalizeProject(p);
    expect(n.music2?.startAt).toBeUndefined();
  });

  it("drops invalid pieces on music2", () => {
    const p = createProject({ name: "t" });
    p.music2 = music("m2", {
      pieces: [
        { from: 0, to: 5 },
        { from: 10, to: 20 },
      ],
    });
    const n = normalizeProject(p);
    expect(n.music2?.pieces).toBeUndefined();
  });
});
