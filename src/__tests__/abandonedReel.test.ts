import { describe, expect, it } from "vitest";
import { isAbandonedReel } from "@/lib/edit/reelMaker";

type ProjectArg = Parameters<typeof isAbandonedReel>[0];

const asProject = (p: unknown): ProjectArg => p as unknown as ProjectArg;

describe("isAbandonedReel", () => {
  it("is true for a reel marked unfilled with no clips", () => {
    const p = asProject({ reel: { unfilled: true }, clips: [] });
    expect(isAbandonedReel(p)).toBe(true);
  });

  it("is false for a reel without the unfilled mark and no clips (user emptied it)", () => {
    const p = asProject({ reel: {}, clips: [] });
    expect(isAbandonedReel(p)).toBe(false);
  });

  it("is false for a reel marked unfilled but with one clip", () => {
    const p = asProject({ reel: { unfilled: true }, clips: [{ id: "c1" }] });
    expect(isAbandonedReel(p)).toBe(false);
  });

  it("is false for a project without a reel field and no clips", () => {
    const p = asProject({ clips: [] });
    expect(isAbandonedReel(p)).toBe(false);
  });
});
