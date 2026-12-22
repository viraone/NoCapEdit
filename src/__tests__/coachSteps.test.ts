import { describe, expect, it } from "vitest";
import {
  coachSteps,
  litStep,
  pressStep,
  startCollapsed,
} from "@/lib/coach/coachSteps";

describe("coachSteps", () => {
  it("has no Learn chip for TikTok", () => {
    expect(coachSteps(true)).toEqual([
      { id: "hook", label: "Hook" },
      { id: "video", label: "Video" },
      { id: "openings", label: "Openings" },
      { id: "publish", label: "Publish" },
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
