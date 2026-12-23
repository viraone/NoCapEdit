import { describe, expect, it } from "vitest";
import { createProject, createClip } from "@/lib/models/project";
import { planFinish, applyFinish, type FinishChange } from "@/lib/chat/areas/finishArea";
import { NOT_POSSIBLE } from "@/lib/chat/areas/shared";

const makeProject = () => {
  const p = createProject({ name: "t" });
  p.clips = [{ ...createClip({ assetId: "a", name: "A", duration: 20, width: 1920, height: 1080, hasAudio: true }), id: "A" }];
  return p;
};

describe("planFinish", () => {
  it("returns null for unknown type", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "unknown" });
    expect(r).toBeNull();
  });

  it("trims and cuts the name for save_version", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "save_version", name: "  before trims  " });
    expect(r).toEqual({
      change: {
        type: "save_version",
        summary: 'Save a version called "before trims"',
        name: "before trims",
      },
    });
  });

  it("uses default name when missing for save_version", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "save_version" });
    expect(r).toEqual({
      change: {
        type: "save_version",
        summary: 'Save a version called "Saved from chat"',
        name: "Saved from chat",
      },
    });
  });

  it("plans export_video", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video" });
    expect(r).toEqual({
      change: {
        type: "export_video",
        summary: "Export the video",
      },
    });
  });

  it("refuses export_video when there are no clips", () => {
    const p = makeProject();
    p.clips = [];
    const r = planFinish(p, { type: "export_video" });
    expect(r).toEqual({ refused: "There is no video to export yet." });
  });

  it("maps captions to subtitles for open", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "open", what: "Captions" });
    expect(r).toEqual({
      change: {
        type: "open",
        summary: "Open the Captions tool",
        what: "subtitles",
      },
    });
  });

  it("maps schedule for open", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "open", what: "schedule" });
    expect(r).toEqual({
      change: {
        type: "open",
        summary: "Open the Schedule window",
        what: "schedule",
      },
    });
  });

  it("refuses unknown open target", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "open", what: "fridge" });
    expect(r).toEqual({ refused: NOT_POSSIBLE });
  });

  it("plans export_video with no settings", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video" });
    expect(r).toEqual({
      change: {
        type: "export_video",
        summary: "Export the video",
      },
    });
  });

  it("plans export_video with 4k and 60 fps", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video", resolution: "4k", fps: 60 });
    expect(r).toEqual({
      change: {
        type: "export_video",
        summary: "Export the video in 4K at 60 frames a second",
        resolution: "2160",
        fps: 60,
      },
    });
  });

  it("plans export_video with 1080p alone", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video", resolution: "1080p" });
    expect(r).toEqual({
      change: {
        type: "export_video",
        summary: "Export the video in 1080p",
        resolution: "1080",
      },
    });
  });

  it("plans export_video with fps as string", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video", fps: "24" });
    expect(r).toEqual({
      change: {
        type: "export_video",
        summary: "Export the video at 24 frames a second",
        fps: 24,
      },
    });
  });

  it("refuses export_video with invalid resolution", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video", resolution: 480 });
    expect(r).toEqual({ refused: "I can export at 720p, 1080p, 1440p or 4K, at 24, 30 or 60 frames a second." });
  });

  it("refuses export_video with invalid fps", () => {
    const p = makeProject();
    const r = planFinish(p, { type: "export_video", fps: 25 });
    expect(r).toEqual({ refused: "I can export at 720p, 1080p, 1440p or 4K, at 24, 30 or 60 frames a second." });
  });
});

describe("applyFinish", () => {
  it("always returns false", () => {
    const p = makeProject();
    const change: FinishChange = { type: "export_video", summary: "Export the video" };
    expect(applyFinish(p, change)).toBe(false);
  });
});
