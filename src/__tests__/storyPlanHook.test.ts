import { describe, it, expect } from "vitest";
import { storyPlan } from "@/lib/coach/storyPlan";
import type { Scene } from "@/lib/coach/watchVideo";

describe("storyPlan Hook handling", () => {
  it("treats a Hook piece as both opening and proof", () => {
    const pieces = [
      { start: 64, end: 70, label: "Hook" },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.rows[0].part).toBe("opening");
    expect(plan.missing).toEqual([]);
  });

  it("reports missing proof when no Hook is present", () => {
    const pieces = [
      { start: 64, end: 70, label: "Opening" },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    expect(plan.missing).toEqual(["proof"]);
  });

  it("does not hold a talking picture against a Hook opening", () => {
    const pieces = [
      { start: 64, end: 70, label: "Hook" },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    const opensCheck = plan.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    if (!opensCheck) return;

    expect(opensCheck.ok).toBe(true);
    expect(opensCheck.note).toBe("Opens on the result line.");
  });

  it("opens check passes for hook with product and result words", () => {
    const pieces = [
      { start: 64, end: 70, label: "Hook", words: "She got this new filter. Yeah, it works." },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    const opensCheck = plan.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    if (!opensCheck) return;

    expect(opensCheck.ok).toBe(true);
    expect(opensCheck.note).toBe("Opens on the result line.");
  });

  it("opens check fails for hook with product but no result", () => {
    const pieces = [
      { start: 64, end: 70, label: "Hook", words: "The purifier is a powerful yet quiet unit which draws in all air." },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    const opensCheck = plan.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    if (!opensCheck) return;

    expect(opensCheck.ok).toBe(false);
    expect(opensCheck.note).toContain("It does not say the product works.");
    expect(opensCheck.note).toContain("Press Edit on the Opening");
    expect(opensCheck.note).not.toContain("Opens on the result line");
  });

  it("opens check fails for hook with result but no product", () => {
    const pieces = [
      { start: 64, end: 70, label: "Hook", words: "Yeah, it works." },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    const opensCheck = plan.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    if (!opensCheck) return;

    expect(opensCheck.ok).toBe(false);
    expect(opensCheck.note).toContain("It does not name the product.");
  });

  it("opens check passes for hook without words", () => {
    const pieces = [
      { start: 64, end: 70, label: "Hook" },
      { start: 25, end: 34, label: "Why" },
      { start: 91, end: 95, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 66, shows: "A woman talks to the camera.", tags: ["face"] },
      { time: 28, shows: "The filter.", tags: ["filter"] },
      { time: 93, shows: "A cat.", tags: ["cat"] },
    ];

    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    if (!plan) return;

    const opensCheck = plan.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    if (!opensCheck) return;

    expect(opensCheck.ok).toBe(true);
    expect(opensCheck.note).toBe("Opens on the result line.");
  });
});
