import { describe, expect, it } from "vitest";
import {
  coachSteps,
  doneSteps,
  litStep,
  pressStep,
  startCollapsed,
} from "@/lib/coach/coachSteps";

describe("coachSteps", () => {
  it("has a Learn chip for TikTok", () => {
    expect(coachSteps(true)).toEqual([
      { id: "hook", label: "Hook" },
      { id: "video", label: "Video" },
      { id: "openings", label: "Openings" },
      { id: "publish", label: "Publish" },
      { id: "learn", label: "Learn" },
    ]);
  });

  it("has a Learn chip otherwise", () => {
    expect(coachSteps(false)).toEqual([
      { id: "hook", label: "Hook" },
      { id: "video", label: "Video" },
      { id: "openings", label: "Openings" },
      { id: "publish", label: "Publish" },
      { id: "learn", label: "Learn" },
    ]);
  });
});

describe("litStep", () => {
  it("is null while collapsed", () => {
    expect(
      litStep({ collapsed: true, stage: "improve", improveTab: "video" })
    ).toBeNull();
  });

  it("is the improve tab during improve", () => {
    expect(
      litStep({ collapsed: false, stage: "improve", improveTab: "video" })
    ).toBe("video");
  });

  it("is publish during publish", () => {
    expect(
      litStep({ collapsed: false, stage: "publish", improveTab: "hook" })
    ).toBe("publish");
  });

  it("is learn during learn", () => {
    expect(
      litStep({ collapsed: false, stage: "learn", improveTab: "hook" })
    ).toBe("learn");
  });
});

describe("pressStep", () => {
  it("folds when pressing the lit chip", () => {
    expect(pressStep("hook", "hook")).toEqual({ collapsed: true });
  });

  it("opens the improve tab when nothing is lit", () => {
    expect(pressStep(null, "hook")).toEqual({
      collapsed: false,
      stage: "improve",
      improveTab: "hook",
    });
  });

  it("switches improve tabs", () => {
    expect(pressStep("hook", "video")).toEqual({
      collapsed: false,
      stage: "improve",
      improveTab: "video",
    });
  });

  it("opens publish", () => {
    expect(pressStep("video", "publish")).toEqual({
      collapsed: false,
      stage: "publish",
    });
  });

  it("folds when pressing the lit publish chip", () => {
    expect(pressStep("publish", "publish")).toEqual({ collapsed: true });
  });

  it("opens learn", () => {
    expect(pressStep(null, "learn")).toEqual({
      collapsed: false,
      stage: "learn",
    });
  });
});

describe("startCollapsed", () => {
  it("is folded when quiet", () => {
    expect(startCollapsed(true)).toBe(true);
  });

  it("is open when not quiet", () => {
    expect(startCollapsed(false)).toBe(false);
  });
});

describe("doneSteps", () => {
  it("returns empty when nothing is done", () => {
    expect(doneSteps({ reportReady: false, cover: false, words: false, check: false })).toEqual([]);
  });

  it("returns hook, video, openings when report is ready", () => {
    expect(doneSteps({ reportReady: true, cover: false, words: false, check: false })).toEqual(["hook", "video", "openings"]);
  });

  it("returns publish when all preparing steps are done", () => {
    expect(doneSteps({ reportReady: false, cover: true, words: true, check: true })).toEqual(["publish"]);
  });

  it("returns all done steps when everything is done", () => {
    expect(doneSteps({ reportReady: true, cover: true, words: true, check: true })).toEqual(["hook", "video", "openings", "publish"]);
  });

  it("does not return publish if check is false", () => {
    expect(doneSteps({ reportReady: true, cover: true, words: true, check: false })).toEqual(["hook", "video", "openings"]);
  });

  it("returns empty when only some preparing steps are done", () => {
    expect(doneSteps({ reportReady: false, cover: true, words: false, check: true })).toEqual([]);
  });

  it("does not return publish for tiktok when posted is false", () => {
    expect(doneSteps({ reportReady: false, cover: true, words: true, check: true, tiktok: true, posted: false })).not.toContain("publish");
  });

  it("returns publish for tiktok when posted is true", () => {
    expect(doneSteps({ reportReady: false, cover: false, words: false, check: false, tiktok: true, posted: true })).toContain("publish");
  });

  it("returns publish for non-tiktok when all preparing steps are done", () => {
    expect(doneSteps({ reportReady: false, cover: true, words: true, check: true, tiktok: false, posted: false })).toContain("publish");
  });

  it("does not return publish for non-tiktok when cover is false", () => {
    expect(doneSteps({ reportReady: false, cover: false, words: true, check: true, tiktok: false, posted: true })).not.toContain("publish");
  });
});
