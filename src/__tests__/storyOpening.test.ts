import { describe, it, expect } from "vitest";
import { strongOpening, storyRows, storyPlan } from "@/lib/coach/storyPlan";
import type { Scene } from "@/lib/coach/watchVideo";

describe("strongOpening", () => {
  it("returns true for product_in_use", () => {
    expect(strongOpening(["product_in_use"])).toBe(true);
  });

  it("returns true for problem", () => {
    expect(strongOpening(["problem"])).toBe(true);
  });

  it("returns false for product_still without hookOpening", () => {
    expect(strongOpening(["product_still"])).toBe(false);
  });

  it("returns true for product_still with hookOpening", () => {
    expect(strongOpening(["product_still"], true)).toBe(true);
  });

  it("returns false for face with hookOpening", () => {
    expect(strongOpening(["face"], true)).toBe(false);
  });

  it("returns false for cat with hookOpening", () => {
    expect(strongOpening(["cat"], true)).toBe(false);
  });
});

describe("storyRows opening check", () => {
  it("reports weaker picture for product_still without hookOpening", () => {
    const scenes: Scene[] = [
      { time: 1, shows: "A white purifier on a wooden table.", tags: ["product_still"] },
      { time: 20, shows: "The filter.", tags: ["filter"] },
    ];
    const rows = storyRows(scenes);
    const weakerRow = rows.find((r) => r.startsWith("Story: it opens on a weaker picture"));
    expect(weakerRow).toBeDefined();
  });

  it("does not report weaker picture for product_still with hookOpening", () => {
    const scenes: Scene[] = [
      { time: 1, shows: "A white purifier on a wooden table.", tags: ["product_still"] },
      { time: 20, shows: "The filter.", tags: ["filter"] },
    ];
    const rows = storyRows(scenes, undefined, true);
    const weakerRow = rows.find((r) => r.startsWith("Story: it opens on a weaker picture"));
    expect(weakerRow).toBeUndefined();
  });

  it("reports weaker picture for face with hookOpening", () => {
    const scenes: Scene[] = [
      { time: 1, shows: "A person talking.", tags: ["face"] },
      { time: 20, shows: "The filter.", tags: ["filter"] },
    ];
    const rows = storyRows(scenes, undefined, true);
    const weakerRow = rows.find((r) => r.startsWith("Story: it opens on a weaker picture"));
    expect(weakerRow).toBeDefined();
  });
});

describe("storyPlan opening in place", () => {
  it("counts product_still as strong opening when words mention litter box", () => {
    const pieces = [
      { start: 62, end: 72, label: "Opening", words: "Honestly I just propped it on the side of my cat's litter box. I wasn't sure how well it would work." },
      { start: 90, end: 96, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 67, shows: "Purifier propped on the edge of a metal litter box", tags: ["product_still"] },
      { time: 92, shows: "A cat", tags: ["cat"] },
    ];
    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    const opensCheck = plan!.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    expect(opensCheck!.ok).toBe(true);
    expect(opensCheck!.note).toBe("Opens on the product in place on the litter box, named in the opening line.");
  });

  it("does not count product_still as strong opening when words do not mention litter box", () => {
    const pieces = [
      { start: 62, end: 72, label: "Opening", words: "Honestly I just put it on the shelf." },
      { start: 90, end: 96, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 67, shows: "Purifier propped on the edge of a metal litter box", tags: ["product_still"] },
      { time: 92, shows: "A cat", tags: ["cat"] },
    ];
    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    const opensCheck = plan!.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    expect(opensCheck!.ok).toBe(false);
    expect(opensCheck!.note.startsWith("Opens on a weaker picture")).toBe(true);
  });

  it("does not count face tag as strong opening even with litter box words", () => {
    const pieces = [
      { start: 62, end: 72, label: "Opening", words: "Honestly I just propped it on the side of my cat's litter box. I wasn't sure how well it would work." },
      { start: 90, end: 96, label: "Ending" },
    ];
    const scenes: Scene[] = [
      { time: 67, shows: "Purifier propped on the edge of a metal litter box", tags: ["face"] },
      { time: 92, shows: "A cat", tags: ["cat"] },
    ];
    const plan = storyPlan(pieces, scenes);
    expect(plan).not.toBeNull();
    const opensCheck = plan!.checks.find((c) => c.id === "opens");
    expect(opensCheck).toBeDefined();
    expect(opensCheck!.ok).toBe(false);
  });
});
