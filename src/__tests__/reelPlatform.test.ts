import { describe, expect, it } from "vitest";
import { reelFormatId, reelsFor, reelsHref, reelsTool } from "@/lib/edit/reelPlatform";
import type { ReelInfo } from "@/lib/models/project";

function reel(platform?: "tiktok"): ReelInfo {
  return { index: 0, title: "t", score: 0, start: 0, end: 1, platform };
}

describe("reelsFor", () => {
  const list = [
    { reel: reel() },
    { reel: reel("tiktok") },
    { reel: null },
    { reel: undefined },
    { reel: reel("tiktok") },
  ];

  it("returns ordinary reels for undefined", () => {
    expect(reelsFor(list, undefined)).toEqual([list[0], list[2], list[3]]);
  });

  it("returns tiktok reels for 'tiktok'", () => {
    expect(reelsFor(list, "tiktok")).toEqual([list[1], list[4]]);
  });

  it("preserves order", () => {
    const out = reelsFor(list, "tiktok");
    expect(out[0]).toBe(list[1]);
    expect(out[1]).toBe(list[4]);
  });
});

describe("reelsTool", () => {
  it("returns 'reels' for undefined", () => {
    expect(reelsTool(undefined)).toBe("reels");
  });

  it("returns 'tiktok' for 'tiktok'", () => {
    expect(reelsTool("tiktok")).toBe("tiktok");
  });
});

describe("reelsHref", () => {
  it("builds the reels href", () => {
    expect(reelsHref("prj_1", undefined)).toBe("/editor?id=prj_1&tool=reels");
  });

  it("builds the tiktok href", () => {
    expect(reelsHref("prj_1", "tiktok")).toBe("/editor?id=prj_1&tool=tiktok");
  });
});

describe("reelFormatId", () => {
  it("returns the source format for undefined", () => {
    expect(reelFormatId("vertical", undefined)).toBe("vertical");
  });

  it("returns 'tiktok' for 'tiktok'", () => {
    expect(reelFormatId("vertical", "tiktok")).toBe("tiktok");
  });
});
